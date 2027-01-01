import db, { readExamPrepStore, writeExamPrepStore, withTransaction } from '../config/db.js';
import { dashboardAvailable, supportedExam } from '../utils/examCatalog.js';
import { formatPyq, readPyq } from '../utils/pyq.js';
import { gateArchive } from '../utils/gateArchiveCatalog.js';
import { chslSource } from '../utils/chslPapers.js';
import { questionMetadata } from '../utils/questionMetadata.js';

const paperKey = (year, set) => year + ':' + set.trim().toLowerCase();
const settingsKey = row => paperKey(row.paper_year, row.paper_set);
const within = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

// A paper is an ordered view of the shared bank. Only overrides and empty drafts need storage.
function groupPapers(examId, bank, settings) {
  const papers = new Map();
  function ensure(year, set) {
    const key = paperKey(year, set);
    if (!papers.has(key)) papers.set(key, {
      year, set, questionCount: examId === 'gate_cs' ? 65 : 100,
      timeLimitMinutes: examId === 'gate_cs' ? 180 : 60, published: true, questions: []
    });
    return papers.get(key);
  }
  for (const row of settings) {
    Object.assign(ensure(row.paper_year, row.paper_set), {
      questionCount: row.question_count, timeLimitMinutes: row.time_limit_minutes, published: Boolean(Number(row.published))
    });
  }
  for (const question of bank) {
    const source = readPyq(question.question_text, question.topic);
    if (source?.year && source.set) ensure(source.year, source.set).questions.push({ question, number: source.number });
  }
  for (const paper of papers.values()) {
    paper.questions.sort((a, b) => a.number - b.number);
    const numbers = new Set(paper.questions.map(item => item.number));
    paper.missing = Array.from({ length: paper.questionCount }, (_, i) => i + 1).filter(n => !numbers.has(n));
    paper.availableCount = paper.questions.length;
    paper.complete = !paper.missing.length && paper.availableCount === paper.questionCount;
    const chslAdaptation = examId === 'ssc_chsl' && paper.questions.some(({ question }) => chslSource(question.id));
    if (chslAdaptation || (examId === 'ssc_cgl' && paper.questions.length)) {
      if (chslAdaptation || paper.questions.some(({ question }) => question.id.startsWith('cgl-pyq-'))) paper.adapted = true;
      const rules = paper.questions.map(({ question }) => questionMetadata(question));
      const first = rules[0];
      if (rules.every(q => q.marks === first.marks && q.negativeMarks === first.negativeMarks)) {
        paper.marks = first.marks;
        paper.negativeMarks = first.negativeMarks;
      }
    }
  }
  return papers;
}

export async function getPapers(examId, query = db.query, lock = '') {
  const bank = await query('SELECT * FROM exam_prep_questions WHERE exam_id = ?' + lock, [examId]);
  const settings = await query('SELECT * FROM exam_pyq_settings WHERE exam_id = ?' + lock, [examId]);
  return groupPapers(examId, bank, settings);
}

const listPapers = manage => async (req, res, next) => {
  const { examId = 'gate_cs' } = req.query;
  if (!supportedExam(examId)) return res.status(400).json({ message: 'Choose a valid exam.' });
  if (!dashboardAvailable(req, res, examId)) return;
  try {
    const groups = await getPapers(examId);
    const papers = [...groups.values()].filter(p => manage || (p.complete && p.published))
      .map(({ questions, ...summary }) => summary)
      .sort((a, b) => b.year - a.year || a.set.localeCompare(b.set, 'en', { numeric: true }));
    res.json({ papers, archive: manage && examId === 'gate_cs' ? gateArchive : undefined });
  } catch (error) { next(error); }
};

export const listPublishedPapers = listPapers(false);
export const listManagedPapers = listPapers(true);

export async function savePaper(req, res, next) {
  const { examId, year, questionCount, timeLimitMinutes, published, original } = req.body || {};
  const set = typeof req.body?.set === 'string' ? req.body.set.trim().replace(/[ \t]+/g, ' ') : '';
  const validation = formatPyq({ text: 'Paper', examId, pyq: { year, set } });
  if (!supportedExam(examId) || !within(year, 1900, 2099) || !set || validation.error ||
      !within(questionCount, 1, 100) || !within(timeLimitMinutes, 1, 300) || typeof published !== 'boolean' ||
      (original != null && (!within(original.year, 1900, 2099) || typeof original.set !== 'string'))) {
    return res.status(400).json({ message: validation.error || 'Check the exam, year, set, question count and duration.' });
  }
  const key = paperKey(year, set);
  const previousKey = original ? paperKey(original.year, original.set) : key;
  const settings = { exam_id: examId, paper_year: year, paper_set: set, question_count: questionCount,
    time_limit_minutes: timeLimitMinutes, published: Number(published) };

  function plan(groups) {
    const previous = groups.get(previousKey);
    if (original && !previous) return { error: 'This set has changed. Refresh the page and try again.' };
    if ((!original || previousKey !== key) && groups.has(key)) return { error: 'A paper already exists for this year and set.' };
    const changes = [];
    if (previous && (previous.year !== year || previous.set !== set)) {
      for (const { question, number } of previous.questions) {
        const result = formatPyq({ text: question.question_text, topic: question.topic, examId,
          subjectName: question.subject_name, pyq: { year, set, number } });
        if (result.error) return result;
        changes.push({ question, ...result });
      }
    }
    return { changes, previous };
  }

  try {
    let result;
    if (db.getStorageMode() === 'json') {
      const store = readExamPrepStore();
      const matchesExam = row => row.exam_id === examId;
      store.exam_pyq_settings ||= [];
      result = plan(groupPapers(examId, store.exam_prep_questions.filter(matchesExam), store.exam_pyq_settings.filter(matchesExam)));
      if (!result.error) {
        for (const { question, text, topic } of result.changes) Object.assign(question, { question_text: text, topic });
        store.exam_pyq_settings = store.exam_pyq_settings.filter(row => !matchesExam(row) || settingsKey(row) !== previousKey);
        store.exam_pyq_settings.push(settings);
        writeExamPrepStore(store);
      }
    } else {
      result = await withTransaction(async query => {
        const update = plan(await getPapers(examId, query, ' FOR UPDATE'));
        if (update.error) return update;
        for (const { question, text, topic } of update.changes) {
          await query('UPDATE exam_prep_questions SET question_text = ?, topic = ? WHERE id = ? AND exam_id = ?',
            [text, topic, question.id, examId]);
        }
        if (original) await query('DELETE FROM exam_pyq_settings WHERE exam_id = ? AND paper_year = ? AND paper_set = ?',
          [examId, update.previous.year, update.previous.set]);
        await query('INSERT INTO exam_pyq_settings SET ?', [settings]);
        return update;
      });
    }
    if (result.error) return res.status(409).json({ message: result.error });
    res.json({ success: true, year, set });
  } catch (error) { next(error); }
}
