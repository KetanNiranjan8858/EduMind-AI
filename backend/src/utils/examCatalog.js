export const SSC_CHSL_SUBJECTS = [
  { id: 'all', name: 'All SSC CHSL subjects' },
  { id: 'ssc_english', name: 'English Language' },
  { id: 'ssc_reasoning', name: 'General Intelligence and Reasoning' },
  { id: 'ssc_quant', name: 'Quantitative Aptitude' },
  { id: 'ssc_awareness', name: 'General Awareness' }
];

export function examPrepWorkspace(id) {
  if (id === 'ws_gate_prep') return 'gate_cs';
  if (id === 'ws_ssc_prep') return 'ssc_chsl';
  return undefined;
}

export const supportedExam = value => value === 'gate_cs' || value === 'ssc_chsl';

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
