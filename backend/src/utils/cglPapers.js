import sections from '../../content/cgl/2026-09-30-s2.js';
import { SSC_CGL_SUBJECTS } from './examCatalog.js';
import { formatPyq, readPyq } from './pyq.js';
import { cglShiftId } from './cglShift.js';

export const cglPaperImportKey = 'ssc-cgl-2026-09-30-s2-adapted-v1';
const year = 2026;
const set = '30 September, Shift 2 (adapted)';
const shift = cglShiftId(year, set);
const prefix = 'cgl-pyq-' + shift + '-q';

export function missingCglPaperRows(bank, settings) {
  // A draft, hidden set, partial import or renamed question belongs to the admin.
  // Never mix different keys or add a second copy of that sitting.
  for (const row of bank) {
    if (row.id.startsWith(prefix)) return [];
    if (row.exam_id !== 'ssc_cgl') continue;
    const paper = readPyq(row.question_text, row.topic);
    if (paper && cglShiftId(paper.year, paper.set) === shift) return [];
  }
  if (settings.some(row => row.exam_id === 'ssc_cgl' && cglShiftId(row.paper_year, row.paper_set) === shift)) return [];

  const rows = [];
  for (const subject of SSC_CGL_SUBJECTS.slice(1)) {
    const items = sections[subject.id];
    if (items?.length !== 25) throw new Error('Incomplete CGL section ' + subject.id);
    for (const [topic, difficulty, text, options, answer, explanation] of items) {
      const number = rows.length + 1;
      const id = prefix + String(number).padStart(3, '0');
      const source = formatPyq({ examId: 'ssc_cgl', subjectName: subject.name, topic, text, pyq: { year, set, number } });
      if (source.error || options.length !== 4 || new Set(options).size !== 4 || !/^[A-D]$/.test(answer)) {
        throw new Error('Invalid CGL question ' + id);
      }
      rows.push([id, 'ssc_cgl', subject.id, subject.name, source.topic, difficulty, 'MCQ', 2, 0.5,
        source.text, ...options, answer, explanation]);
    }
  }
  return rows;
}
