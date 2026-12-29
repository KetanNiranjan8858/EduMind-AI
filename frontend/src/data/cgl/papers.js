// Exam cycle and sitting date can differ, particularly for Tier II.
// Link to the publishers. No candidate response sheets or answer keys are bundled.
const examGoal = 'https://pdf.questions.examgoal.com/past-years/year-wise/ssc/ssc-cgl-tier-i';
const farha = 'https://sscwithfarha.com/cgl-2026-answer-key';
const padhaku = 'https://padhaku.net/en/exam/ssc-cgl/question-paper-2024-cgl-t2-';
const dates = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function shifts(year, month, days, slots = [1, 2, 3]) {
  return days.flatMap(day => {
    const date = [year, month, day].map(n => String(n).padStart(2, '0')).join('-');
    const ordinal = day + ({ 21: 'st', 22: 'nd', 23: 'rd' }[day] || 'th');
    return slots.map(shift => ({
      year, date, shift, tier: 1, label: 'Shift ' + shift,
      provider: year === 2026 ? 'SSC With Farha' : 'ExamGOAL',
      url: year === 2026 ? farha + '/' + date + '-shift-' + shift
        : examGoal + '/ssc-cgl-tier-i-' + ordinal + '-september-' + year + '-shift-' + shift
    }));
  });
}

export const cglPapers = [
  ...shifts(2026, 9, [30], [2, 3]),
  ...shifts(2026, 10, [1, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 22, 23, 24, 27, 28]),
  ...shifts(2025, 9, [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]),
  { year: 2025, date: '2025-10-14', tier: 1, shift: 2, label: 'Retest', provider: 'EseNotes',
    url: 'https://drive.google.com/file/d/14o5CHlzRIPVZTmu8e1f8bLkGtx7D9kQ_/view?usp=drivesdk' },
  ...shifts(2024, 9, [9, 10, 11, 12, 13, 17, 18, 19, 23, 24, 25, 26]),
  { year: 2025, tier: 2, date: '2026-01-18', label: 'Paper I', provider: 'PYQVault',
    url: 'https://www.pyqvault.com/mock/ssc-cgl-tier-2-2026-01-18/paper' },
  { year: 2024, tier: 2, date: '2025-01-18', label: 'Paper I', provider: 'Padhaku', url: padhaku + 'p1-18jan' },
  { year: 2024, tier: 2, date: '2025-01-19', label: 'Paper II · Statistics', provider: 'Padhaku', url: padhaku + 'p2-statistics-19jan' },
  { year: 2024, tier: 2, date: '2025-01-20', label: 'Paper I', provider: 'Padhaku', url: padhaku + 'p1-20jan' }
].map(paper => ({
  ...paper,
  id: paper.date + '-' + (paper.shift || 'tier2'),
  dateLabel: dates.format(new Date(paper.date))
}));

export const cglYears = [...new Set(cglPapers.map(paper => paper.year))];
export const tierOneCount = cglPapers.filter(paper => paper.tier === 1).length;
export const tierTwoCount = cglPapers.length - tierOneCount;

export function filterPapers({ year, tier, date, shift }) {
  return cglPapers.filter(paper => (!year || paper.year === Number(year)) && paper.tier === tier
    && (!date || paper.date === date) && (!shift || paper.shift === Number(shift)));
}
