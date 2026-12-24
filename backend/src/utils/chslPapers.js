import july from '../../content/chsl/2024.js';
import november from '../../content/chsl/2025.js';
import { SSC_CHSL_SUBJECTS } from './examCatalog.js';
import { formatPyq, readPyq } from './pyq.js';

export const chslImportKey = 'ssc-chsl-2024-2025-adapted-v1';
export const chslSet = 'Tier I mixed shifts (adapted)';
const sources = new Map();
const rows = [];
const papers = [
  { year: 2025, month: 'November', sections: november },
  { year: 2024, month: 'July', sections: july }
];

for (const { year, month, sections } of papers) {
  let number = 0;
  for (const subject of SSC_CHSL_SUBJECTS.slice(1)) {
    const items = sections[subject.id];
    if (items?.length !== 25) throw new Error('Incomplete CHSL section ' + subject.id + ' ' + year);
    for (const item of items) {
      const id = 'ssc-chsl-' + year + '-q' + String(++number).padStart(3, '0');
      const { day, shift } = item.source;
      sources.set(id, { year, day, shift });
      const source = formatPyq({
        examId: 'ssc_chsl', subjectName: subject.name, text: item.question, topic: item.topic,
        pyq: { year, set: chslSet, number }
      });
      if (source.error) throw new Error(id + ' ' + source.error);
      const { A, B, C, D } = item.options;
      const explanation = item.explanation + '\n\nAdapted from ' + day + ' ' + month + ' ' + year + ', shift ' + shift + '.';
      rows.push([id, 'ssc_chsl', subject.id, subject.name, source.topic, 'Medium', 'MCQ', 2, 0.5,
        source.text, A, B, C, D, item.correctAnswer, explanation]);
    }
  }
}

export function chslSource(id) {
  return sources.get(id);
}

// Only seed whole papers. Never fill gaps in a set an administrator already owns.
export function missingChslRows(bank, settings) {
  const occupied = new Set();
  for (const row of bank) {
    const source = chslSource(row.id);
    if (source) occupied.add(source.year);
    if (row.exam_id !== 'ssc_chsl') continue;
    const paper = readPyq(row.question_text, row.topic);
    if (paper?.set.toLowerCase() === chslSet.toLowerCase()) occupied.add(paper.year);
  }
  for (const row of settings) {
    if (row.exam_id === 'ssc_chsl' && row.paper_set.toLowerCase() === chslSet.toLowerCase()) {
      occupied.add(Number(row.paper_year));
    }
  }

  return rows.filter(([id]) => !occupied.has(sources.get(id).year));
}
