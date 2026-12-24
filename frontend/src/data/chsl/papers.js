// Link to the public shift pages. The two in-app sets are independently worded
// practice questions, separate from full papers published through the admin bank.
const examGoal = 'https://pdf.questions.examgoal.com/past-years/year-wise/ssc/ssc-chsl-tier-i/ssc-chsl-tier-i-';
const airGurukul = 'https://www.airgurukul.com/library/pyp/ssc-chsl-tier-1/ssc-chsl-tier-1-';

export const chslPapers = [
  {
    year: 2025, month: 'November', provider: 'airGurukul',
    days: [12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30],
    shifts: day => day === 12 ? [2, 3] : [1, 2, 3],
    url: (day, shift) => airGurukul + day + '-nov-2025-shift-' + shift,
    load: () => import('./2025.js')
  },
  {
    year: 2024, month: 'July', provider: 'ExamGOAL',
    days: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    shifts: () => [1, 2, 3, 4],
    url: (day, shift) => examGoal + day + (['', 'st', 'nd', 'rd'][day] || 'th') + '-july-2024-shift-' + shift,
    load: () => import('./2024.js')
  }
].map(paper => ({
  ...paper,
  id: 'test_pyq_chsl_' + paper.year + '_mixed_v1',
  set: 'Tier I · Mixed shifts (adapted)',
  questionCount: 100, timeLimitMinutes: 60, marks: 2, negativeMarks: 0.5,
  dates: paper.days.map(day => ({
    day, links: paper.shifts(day).map(shift => ({ shift, url: paper.url(day, shift) }))
  }))
}));

export async function loadChslPractice(paper, subjects) {
  const { default: sections } = await paper.load();
  const { id, year, set, month, timeLimitMinutes, marks, negativeMarks } = paper;
  const title = 'SSC CHSL ' + year + ' · ' + set;
  const questions = [];
  for (const [subjectId, items] of Object.entries(sections)) {
    const subjectName = subjects.find(subject => subject.id === subjectId).name;
    for (const { source, topic, question, options, correctAnswer, explanation } of items) {
      const number = questions.length + 1;
      questions.push({
        id: number, examId: 'ssc_chsl', subjectId, subjectName, topic,
        questionType: 'MCQ', marks, negativeMarks, difficulty: 'Mixed',
        pyqYear: year, pyqPaper: { year, set, number, day: source.day, shift: source.shift },
        question, options: { ...options }, correctAnswer,
        explanation: explanation + '\n\nAdapted from ' + source.day + ' ' + month + ' ' + year + ', shift ' + source.shift + '.'
      });
    }
  }
  return {
    id, track: 'ssc_chsl', examId: 'ssc_chsl', quizTitle: title, title, subject: 'SSC CHSL', subjectIds: 'all',
    difficulty: 'Mixed', totalQuestions: questions.length, timeLimitMinutes, isPrivate: true,
    pyqPaper: { year, set }, questions
  };
}
