// Only the public shift links live here. Timed papers come from the published question bank.
const examGoal = 'https://pdf.questions.examgoal.com/past-years/year-wise/ssc/ssc-chsl-tier-i/ssc-chsl-tier-i-';
const airGurukul = 'https://www.airgurukul.com/library/pyp/ssc-chsl-tier-1/ssc-chsl-tier-1-';

export const chslPapers = [
  {
    year: 2025, month: 'November', provider: 'airGurukul',
    days: [12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30],
    shifts: day => day === 12 ? [2, 3] : [1, 2, 3],
    url: (day, shift) => airGurukul + day + '-nov-2025-shift-' + shift
  },
  {
    year: 2024, month: 'July', provider: 'ExamGOAL',
    days: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    shifts: () => [1, 2, 3, 4],
    url: (day, shift) => examGoal + day + (['', 'st', 'nd', 'rd'][day] || 'th') + '-july-2024-shift-' + shift
  }
].map(paper => ({
  ...paper,
  legacyId: 'test_pyq_chsl_' + paper.year + '_mixed_v1',
  dates: paper.days.map(day => ({
    day, links: paper.shifts(day).map(shift => ({ shift, url: paper.url(day, shift) }))
  }))
}));
