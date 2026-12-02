import { GATE_SUBJECTS } from './curatedExams';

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
  }
];

export function profileExamTrack(value) {
  const name = String(value || '').toLowerCase();
  if (name.includes('ssc') && name.includes('chsl')) return examTracks[1];
  if (!name || name.includes('gate')) return examTracks[0];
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
  if (['overview', 'practice', 'library', 'tools', 'progress'].includes(section)) return { examId: exam.id, section };
  return null;
}

export function examPrepPath(id, section = 'overview') {
  return getExamTrack(id).path + (section === 'overview' ? '' : '/' + section);
}

export function isExamPrepTrack(id) {
  return examTracks.some(track => track.id === id);
}
