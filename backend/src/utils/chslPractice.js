import { readFileSync } from 'node:fs';
import { SSC_CHSL_SUBJECTS } from './examCatalog.js';
import { readPyq } from './pyq.js';

export const practiceImportKey = 'ssc-chsl-practice-400-v1';

// Preserve mathematical signs and case-sensitive data, ignoring formatting differences.
function stem(text) {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function missingChslPractice(bank) {
  const ids = new Set(bank.map(row => row.id.toLowerCase()));
  const seen = new Set(bank.filter(row => row.exam_id === 'ssc_chsl').map(row =>
    stem(readPyq(row.question_text, row.topic)?.body ?? row.question_text)));
  const rows = [];
  for (const subject of SSC_CHSL_SUBJECTS.slice(1)) {
    const name = subject.id.slice('ssc_'.length);
    const file = new URL('../../content/chsl/practice-' + name + '.json', import.meta.url);
    const questions = JSON.parse(readFileSync(file, 'utf8'));
    for (const q of questions) {
      if (q.subjectId !== subject.id) throw new Error('Wrong CHSL practice subject for ' + q.id);
      const key = stem(q.questionText);
      if (ids.has(q.id.toLowerCase()) || seen.has(key)) continue;
      ids.add(q.id.toLowerCase());
      seen.add(key);
      const { A = '', B = '', C = '', D = '' } = q.options;
      rows.push([q.id, 'ssc_chsl', subject.id, subject.name, q.topic, q.difficulty, q.questionType,
        q.marks, q.negativeMarks, q.questionText, A, B, C, D, q.correctAnswer, q.explanation]);
    }
  }
  return rows;
}
