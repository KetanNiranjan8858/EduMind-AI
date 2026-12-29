import { GATE_SUBJECTS } from './curatedExams.js';

export const examTracks = [
  {
    id: 'gate_cs', name: 'GATE CS / IT', path: '/examprep', tutorWorkspace: 'ws_gate_prep', subjects: GATE_SUBJECTS,
    tutorPrompts: [
      'Explain Paging vs Segmentation with translation lookaside buffer (TLB)',
      'How does Dijkstra algorithm differ from Bellman-Ford in negative cycles?',
      'Derive time complexity of building a Binary Heap bottom-up'
    ]
  },
  {
    id: 'ssc_chsl', name: 'SSC CHSL', path: '/examprep/ssc-chsl', tutorWorkspace: 'ws_ssc_prep',
    tutorPrompts: [
      'Show me a shortcut for percentage and profit-and-loss questions.',
      'How do I spot a pattern in a number series?',
      'Help me solve an English sentence correction question.'
    ],
    schemeUrl: 'https://ssc.gov.in/for-candidates/scheme-of-examination',
    subjects: [
      { id: 'all', name: 'All SSC CHSL subjects' },
      { id: 'ssc_english', name: 'English Language', shortName: 'English' },
      { id: 'ssc_reasoning', name: 'General Intelligence and Reasoning', shortName: 'Reasoning' },
      { id: 'ssc_quant', name: 'Quantitative Aptitude', shortName: 'Quant' },
      { id: 'ssc_awareness', name: 'General Awareness', shortName: 'Awareness' }
    ]
  },
  {
    id: 'ssc_cgl', name: 'SSC CGL', path: '/examprep/ssc-cgl', tutorWorkspace: 'ws_cgl_prep',
    tutorPrompts: [
      'Show me a quick way to solve a time and work question.',
      'How do I test a conclusion in a syllogism?',
      'Give me a short cloze passage with an explanation for each blank.'
    ],
    schemeUrl: 'https://ssc.gov.in/for-candidates/scheme-of-examination',
    subjects: [
      { id: 'all', name: 'All SSC CGL subjects' },
      { id: 'cgl_reasoning', name: 'General Intelligence and Reasoning', shortName: 'Reasoning' },
      { id: 'cgl_awareness', name: 'General Awareness', shortName: 'Awareness' },
      { id: 'cgl_quant', name: 'Quantitative Aptitude', shortName: 'Quant' },
      { id: 'cgl_english', name: 'English Comprehension', shortName: 'English' }
    ]
  }
];

let examVisibility = {};
export const examDashboardStatus = id => examVisibility[id] || 'visible';
export const candidateExamTracks = () => examTracks.filter(track => examDashboardStatus(track.id) !== 'deleted');
export function setExamDashboardStatus(id, status) {
  examVisibility = { ...examVisibility, [id]: status };
}

export function registerExamTrack(exam) {
  const index = examTracks.findIndex(track => track.id === exam.id);
  const track = {
    ...exam, custom: true,
    tutorPrompts: ['Help me understand a difficult topic.', 'Show me a worked example.', 'What should I revise next?']
  };
  if (index === -1) examTracks.push(track);
  else examTracks[index] = track;
}

export async function loadExamTracks(signal) {
  const response = await fetch('/api/examprep/dashboards', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load the exam dashboard list.');
  const { exams, visibility = {} } = await response.json();
  if (!Array.isArray(exams) || !visibility || typeof visibility !== 'object' ||
      exams.some(exam => !exam?.id || !exam.name || !exam.path || !Array.isArray(exam.subjects))) {
    throw new Error('The exam dashboard list is incomplete.');
  }
  if (signal?.aborted) return;
  // Only custom tracks are returned by the API. Retain the built-in definitions.
  for (let i = examTracks.length - 1; i >= 0; i--) {
    if (examTracks[i].custom && !exams.some(exam => exam.id === examTracks[i].id)) examTracks.splice(i, 1);
  }
  exams.forEach(registerExamTrack);
  examVisibility = visibility;
}

export function profileExamTrack(value) {
  const name = String(value || '').trim().toLowerCase();
  const exact = examTracks.find(track => track.name.toLowerCase() === name || track.id === name);
  if (exact) return exact;
  if (/^(?:ssc[\s_-]*)?cgl(?:\s+tier[\s-]*[i12]+)?$/.test(name) || name === 'combined graduate level') return getExamTrack('ssc_cgl');
  if (/ssc[\s-]*chsl/.test(name)) return examTracks[1];
  if (!name || name === 'gate' || (name.includes('gate') && /\b(cs|cse|it|computer science)\b/.test(name))) return examTracks[0];
  return null;
}

export function getExamTrack(id) {
  return examTracks.find(track => track.id === id) || examTracks[0];
}

export function examPrepRoute(path) {
  const pathname = path.replace(/\/$/, '');
  const exam = [...examTracks].reverse().find(track => pathname === track.path || pathname.startsWith(track.path + '/'));
  if (!exam) return null;
  const section = pathname.slice(exam.path.length + 1) || 'overview';
  if (['overview', 'practice', 'pyq', 'library', 'tools', 'progress', 'leaderboard'].includes(section)) return { examId: exam.id, section };
  return null;
}

export function examPrepPath(id, section = 'overview') {
  return getExamTrack(id).path + (section === 'overview' ? '' : '/' + section);
}

export function isExamPrepTrack(id) {
  return examTracks.some(track => track.id === id);
}
