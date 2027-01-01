import sections from '../../content/cgl/tier1.js';
import { SSC_CGL_SUBJECTS } from './examCatalog.js';

// The public paper directory is separate from this original, editable bank.
// Keep IDs stable so that bookmarks and completed attempts survive restarts.
export const cglImportKey = 'ssc-cgl-original-tier-i-v1';
export const cglBankImportKey = 'ssc-cgl-practice-bank-v2';
export const cglMockId = 'test_cgl_original_v1';
export const cglDiagrams = {
  triangles: '0c1a7f35-53e4-407a-b370-1e439bf5ae21.png',
  clubs: 'fdc48457-c4de-4225-bc47-382b6c605aff.png',
  incircle: '95dc7d74-0497-4b29-b54b-48a8567eab97.png',
  books: 'a87b2447-f632-4dd6-833d-9aa2c14b432a.png'
};

export function cglPractice() {
  const bank = [];
  const questions = [];
  for (const subject of SSC_CGL_SUBJECTS.slice(1)) {
    const items = sections[subject.id];
    if (items?.length !== 25) throw new Error('Incomplete CGL section ' + subject.name);
    for (const [topic, question, choices, correctAnswer, explanation, diagram] of items) {
      const number = bank.length + 1;
      const id = 'cgl-original-v1-' + String(number).padStart(3, '0');
      const name = cglDiagrams[diagram] || null;
      const [A, B, C, D] = choices;
      const difficulty = 'Medium';
      bank.push([id, 'ssc_cgl', subject.id, subject.name, topic, difficulty, 'MCQ', 2, 0.5,
        question, A, B, C, D, correctAnswer, explanation, name]);
      questions.push({
        id: number, dbQuestionId: id, examId: 'ssc_cgl', subjectId: subject.id, subjectName: subject.name,
        topic, difficulty, questionType: 'MCQ', marks: 2, negativeMarks: 0.5, question,
        options: { A, B, C, D }, correctAnswer, explanation,
        imageUrl: name ? '/api/examprep/images/' + name : null
      });
    }
  }
  const mock = {
    id: cglMockId, exam_id: 'ssc_cgl', title: 'SSC CGL Tier I · EduMind original mock',
    subject_ids: 'all', difficulty: 'Mixed', total_questions: questions.length, time_limit_minutes: 60,
    questions_json: JSON.stringify({ ownerId: null, questions })
  };
  return { bank, mock };
}

// The old importer skipped the entire bank if the mock OR any one row existed.
// Only the bundled public mock can seed shared content. Never copy student tests.
export function cglAdditions(existing, existingMock, firstImport) {
  const { bank, mock } = cglPractice();
  const ids = new Set(existing.map(row => row.id));
  const installed = bank.some(([id]) => ids.has(id));
  // An earlier completed install may have had individual questions or the
  // entire mock removed by an admin. Only repair an orphaned mock on upgrade.
  if (!firstImport && (installed || existingMock?.exam_id !== 'ssc_cgl')) {
    return { bank: [], mock: null };
  }
  const key = text => text.trim().replace(/\s+/g, ' ');
  const byText = new Map(existing.filter(row => row.exam_id === 'ssc_cgl')
    .map(row => [key(row.question_text), row.id]));
  const additions = bank.filter(row => !ids.has(row[0]) && !byText.has(key(row[9])));
  if (existingMock) return { bank: additions, mock: null };
  // An administrator may already have imported a question under a different ID.
  const payload = JSON.parse(mock.questions_json);
  for (const q of payload.questions) {
    if (!ids.has(q.dbQuestionId)) q.dbQuestionId = byText.get(key(q.question)) ?? q.dbQuestionId;
  }
  return { bank: additions, mock: { ...mock, questions_json: JSON.stringify(payload) } };
}
