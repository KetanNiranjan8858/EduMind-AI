export const SSC_CHSL_SUBJECTS = [
  { id: 'all', name: 'All SSC CHSL subjects' },
  { id: 'ssc_english', name: 'English Language' },
  { id: 'ssc_reasoning', name: 'General Intelligence and Reasoning' },
  { id: 'ssc_quant', name: 'Quantitative Aptitude' },
  { id: 'ssc_awareness', name: 'General Awareness' }
];

export const SSC_CGL_SUBJECTS = [
  { id: 'all', name: 'All SSC CGL subjects' },
  { id: 'cgl_reasoning', name: 'General Intelligence and Reasoning', shortName: 'Reasoning' },
  { id: 'cgl_awareness', name: 'General Awareness', shortName: 'Awareness' },
  { id: 'cgl_quant', name: 'Quantitative Aptitude', shortName: 'Quant' },
  { id: 'cgl_english', name: 'English Comprehension', shortName: 'English' }
];

export const defaultCglDashboard = {
  heading: 'SSC CGL preparation',
  summary: 'Practise the four Tier I subjects, take a timed mock or work through a previous paper by shift.',
  announcement: ''
};

export const isSscExam = id => id === 'ssc_chsl' || id === 'ssc_cgl';

export function examPrepWorkspace(id) {
  if (id === 'ws_gate_prep') return 'gate_cs';
  if (id === 'ws_cgl_prep') return 'ssc_cgl';
  if (id === 'ws_ssc_prep') return 'ssc_chsl';
  if (typeof id === 'string' && id.startsWith('ws_exam_')) {
    const examId = id.slice(3);
    if (customExams.has(examId)) return examId;
  }
  return undefined;
}

const examNames = { gate_cs: 'GATE CS / IT', ssc_chsl: 'SSC CHSL', ssc_cgl: 'SSC CGL' };
const customExams = new Map();
const visibility = new Map();

export const dashboardVisibility = examId => visibility.get(examId) || 'visible';
export const setDashboardVisibility = (examId, status) => visibility.set(examId, status);
export const dashboardVisibilityEntries = () => Object.fromEntries(visibility);
export function dashboardAvailable(req, res, examId) {
  if (req.user?.role === 'admin' || dashboardVisibility(examId) === 'visible') return true;
  res.status(404).json({ success: false, message: dashboardVisibility(examId) === 'coming-soon' ? 'This exam dashboard is coming soon.' : 'Exam dashboard unavailable.' });
  return false;
}

export const supportedExam = value => value === 'gate_cs' || isSscExam(value) || customExams.has(value);
export const customExam = id => customExams.get(id);
export const allCustomExams = () => [...customExams.values()];
export const examName = id => customExams.get(id)?.name || examNames[id];

export function registerCustomExam({ exam_id, name, summary, subjects_json, initial_visibility }) {
  const subjects = typeof subjects_json === 'string' ? JSON.parse(subjects_json) : subjects_json;
  const exam = {
    id: exam_id, name, summary, path: '/examprep/' + exam_id,
    tutorWorkspace: 'ws_' + exam_id,
    subjects: [{ id: 'all', name: 'All subjects', shortName: 'Full syllabus' }, ...subjects]
  };
  customExams.set(exam_id, exam);
  if (initial_visibility === 'coming-soon' && !visibility.has(exam_id)) setDashboardVisibility(exam_id, initial_visibility);
  return exam;
}

export function targetExamId(value) {
  const key = String(value || '').trim().toLowerCase();
  if (/^(?:ssc[\s_-]*)?cgl(?:\s+tier[\s-]*[i12]+)?$/.test(key) || key === 'combined graduate level') return 'ssc_cgl';
  for (const exam of customExams.values()) if (exam.name.toLowerCase() === key || exam.id === key) return exam.id;
  if (/ssc[\s-]*chsl/.test(key) || key === 'ssc_chsl') return 'ssc_chsl';
  if (!key || key === 'gate_cs' || key === 'gate' || (key.includes('gate') && /\b(cs|cse|it|computer science)\b/.test(key))) return 'gate_cs';
  return undefined;
}

export function attemptExamId(attempt, quiz) {
  if (quiz === undefined) {
    try { quiz = typeof attempt.quiz_json === 'string' ? JSON.parse(attempt.quiz_json) : attempt.quiz_json; }
    catch { quiz = null; }
  }
  if (supportedExam(quiz?.track)) return quiz.track;
  return examPrepWorkspace(attempt.workspace_id) || (attempt.category === 'examprep' ? 'gate_cs' : undefined);
}

export const defaultSscDashboard = {
  heading: 'SSC CHSL Exam Prep',
  summary: 'Prepare for the Combined Higher Secondary Level (10+2) examination. Practise Tier I English, reasoning, quantitative aptitude, and general awareness.',
  announcement: ''
};

const examples = [
  ['ssc_english', 'Subject–verb agreement', 'Choose the correct verb: Each of the books ___ a cover.', ['have', 'has', 'having', 'are having'], 'B', 'Each is singular, so it takes has.'],
  ['ssc_english', 'Vocabulary', 'Which word is closest in meaning to concise?', ['Brief', 'Unclear', 'Careless', 'Ordinary'], 'A', 'Concise means brief while still expressing the necessary information.'],
  ['ssc_reasoning', 'Number series', 'Find the next number: 4, 9, 19, 39, 79, ___.', ['119', '139', '159', '169'], 'C', 'Double each number and add one. The next term is 79 × 2 + 1 = 159.'],
  ['ssc_reasoning', 'Coding and decoding', 'If CAT is written as DBU by advancing each letter one place, how is DOG written?', ['EOG', 'EPH', 'FPI', 'CNG'], 'B', 'D becomes E, O becomes P, and G becomes H.'],
  ['ssc_quant', 'Percentages', 'What is 15% of 240?', ['24', '30', '36', '42'], 'C', '15% of 240 is 0.15 × 240 = 36.'],
  ['ssc_quant', 'Averages', 'The average of five numbers is 18. Removing 10 leaves four numbers with what average?', ['18', '19', '20', '22'], 'C', 'The sum is 90. Removing 10 leaves 80, so 80 ÷ 4 = 20.'],
  ['ssc_awareness', 'Indian polity', 'Which part of the Constitution of India contains Fundamental Rights?', ['Part I', 'Part II', 'Part III', 'Part IV'], 'C', 'Fundamental Rights are in Part III. The Directive Principles are in Part IV.'],
  ['ssc_awareness', 'General science', 'What is the SI unit of electric current?', ['Volt', 'Ampere', 'Ohm', 'Watt'], 'B', 'Current is measured in amperes. Voltage, resistance, and power use the other units.']
];

export const sscStarterRows = examples.map(([subject, topic, text, options, answer, explanation], index) => [
  'ssc-starter-' + (index + 1), 'ssc_chsl', subject, SSC_CHSL_SUBJECTS.find(item => item.id === subject).name,
  topic, 'Easy', 'MCQ', 2, 0.5, text, ...options, answer, explanation
]);
