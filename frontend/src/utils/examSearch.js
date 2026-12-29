const descriptions = {
  gate_cs: 'Computer Science & Information Technology',
  ssc_chsl: 'Combined Higher Secondary Level',
  ssc_cgl: 'Combined Graduate Level'
};

export function examDescription(exam) {
  return descriptions[exam.id] || exam.subjects.filter(subject => subject.id !== 'all')
    .slice(0, 3).map(subject => subject.shortName || subject.name).join(' · ') || 'Exam preparation';
}

const normalize = text => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

// Only search the catalogue passed by the caller, including new exams created by an admin.
export function searchExams(exams, query) {
  const term = normalize(query);
  if (!term) return { results: exams };
  const results = exams.filter(exam => {
    const names = [exam.name, exam.id, examDescription(exam)];
    if (exam.id === 'gate_cs') names.push('GATE CSE', 'GATE IT');
    return names.some(name => normalize(name).includes(term));
  });
  // Don't open the first exam on Enter if the name is ambiguous.
  const match = results.length === 1 ? results[0] : results.find(exam => normalize(exam.name) === term);
  return { results, match };
}
