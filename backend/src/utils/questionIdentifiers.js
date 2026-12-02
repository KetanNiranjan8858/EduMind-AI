export const subjectCodes = Object.freeze({
  math: '01', dl: '02', coa: '03', ds: '04', algo: '05', toc: '06', cd: '07', os: '08', dbms: '09', cn: '10',
  ssc_english: '11', ssc_reasoning: '12', ssc_quant: '13', ssc_awareness: '14'
});

export function questionIdentifiers(question, codes) {
  const subjectCode = codes.get(question.subject_id) || '00';
  const questionCode = `${subjectCode}-${question.id}`;
  return { subjectCode, questionCode };
}
