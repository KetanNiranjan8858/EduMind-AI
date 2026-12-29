import db from '../config/db.js';
import { userProfile } from '../utils/session.js';
import { examSubjects } from './examPrepController.js';
import { allCustomExams, attemptExamId, supportedExam, targetExamId } from '../utils/examCatalog.js';
import { gradeAttempt } from '../utils/examScoring.js';
import { getPracticeActivity } from './practiceActivityController.js';
import { getStudentCoinTotal } from '../utils/questionProgress.js';

export function getStudentPerformance(req, res) {
  return showStudentProfile(req, res, req.params.userId);
}

export function getOwnStudentProfile(req, res) {
  return showStudentProfile(req, res, req.user.id, true);
}

async function showStudentProfile(req, res, userId, owner = false) {
  try {
    const examId = owner ? undefined : req.query.examId;
    if (examId !== undefined && !supportedExam(examId)) {
      return res.status(400).json({ success: false, message: 'Choose a valid exam.' });
    }
    const users = await db.query('SELECT * FROM users WHERE id = ?', [userId]);
    const student = users && users[0];

    if (!student || (!owner && userProfile(student).role === 'admin') || (examId && targetExamId(student.target_exam) !== examId)) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    // Fetch student's exam attempts
    const [allAttempts, allPractice, coins] = await Promise.all([
      db.query('SELECT * FROM exam_attempts WHERE user_id = ? ORDER BY submitted_at DESC', [userId]),
      getPracticeActivity(userId),
      owner ? null : getStudentCoinTotal(userId, examId ?? targetExamId(student.target_exam))
    ]);
    const studentAttempts = examId ? allAttempts.filter(attempt => attemptExamId(attempt) === examId) : allAttempts;
    const practiceActivity = examId ? allPractice.filter(run => (run.examId || 'gate_cs') === examId) : allPractice;

    // Parse JSON
    const parsedAttempts = studentAttempts.map((a) => {
      const quizObj = typeof a.quiz_json === 'string' ? JSON.parse(a.quiz_json) : (a.quiz_json || {});
      const answersObj = typeof a.user_answers_json === 'string' ? JSON.parse(a.user_answers_json) : (a.user_answers_json || {});
      const timesObj = typeof a.question_times_json === 'string' ? JSON.parse(a.question_times_json) : (a.question_times_json || {});

      return {
        id: a.id,
        quizTitle: a.quiz_title,
        difficulty: a.difficulty,
        category: a.category || (supportedExam(quizObj.track) || a.workspace_id === 'ws_gate_prep' ? 'examprep' : 'studio'),
        totalQuestions: Number(a.total_questions) || 0,
        attemptedCount: Number(a.attempted_count) || 0,
        correctCount: Number(a.correct_count) || 0,
        incorrectCount: Number(a.incorrect_count) || 0,
        accuracyPercentage: Number(a.accuracy_percentage) || 0,
        overallPercentage: Number(a.overall_percentage) || 0,
        timeTakenSeconds: Number(a.time_taken_seconds) || 0,
        submittedAt: a.submitted_at,
        quiz: quizObj,
        userAnswers: answersObj,
        questionTimes: timesObj
      };
    });

    const subjectCatalogs = examId ? [examSubjects(examId)] :
      ['gate_cs', 'ssc_chsl', 'ssc_cgl', ...allCustomExams().map(exam => exam.id)].map(examSubjects);
    const targetSubjects = examSubjects(examId || targetExamId(student.target_exam));
    const subjects = new Map(subjectCatalogs.flat().filter(subject => subject.id !== 'all').map(subject => [
      subject.id, { subjectId: subject.id, subjectName: subject.name, attempts: 0, attemptedQuestions: 0, correctQuestions: 0, totalTime: 0 }
    ]));

    for (const attempt of parsedAttempts) {
      if (attempt.category !== 'examprep') continue;
      const questions = Array.isArray(attempt.quiz.questions) ? attempt.quiz.questions : [];
      const quizSubject = subjects.get(attempt.quiz.subjectId);
      const { reviewBreakdown } = gradeAttempt(questions, attempt.userAnswers, attempt.questionTimes);
      const grouped = new Map();
      reviewBreakdown.forEach((answer, index) => {
        const subject = subjects.get(questions[index].subjectId) || quizSubject;
        if (!subject) return;
        const stats = grouped.get(subject) || { attempted: 0, correct: 0, time: 0 };
        stats.attempted += Number(answer.isAttempted);
        stats.correct += Number(answer.isCorrect);
        stats.time += answer.timeSpent;
        grouped.set(subject, stats);
      });

      if (!grouped.size) {
        const title = attempt.quizTitle?.toLowerCase() || '';
        const matches = [...subjects.values()].filter(subject => title.includes(subject.subjectName.toLowerCase()));
        const subject = quizSubject || (matches.length === 1 ? matches[0] : null);
        if (subject) grouped.set(subject, {
          attempted: attempt.attemptedCount, correct: attempt.correctCount, time: attempt.timeTakenSeconds
        });
      }

      for (const [subject, stats] of grouped) {
        subject.attempts++;
        subject.attemptedQuestions += stats.attempted;
        subject.correctQuestions += stats.correct;
        subject.totalTime += stats.time || (grouped.size === 1 ? attempt.timeTakenSeconds : 0);
      }
    }

    const currentSubjectIds = new Set(targetSubjects.map(subject => subject.id));
    const subjectBreakdown = [...subjects.values()]
      .filter(subject => currentSubjectIds.has(subject.subjectId) || subject.attempts > 0)
      .sort((a, b) => Number(currentSubjectIds.has(b.subjectId)) - Number(currentSubjectIds.has(a.subjectId)))
      .map(subject => ({
        ...subject,
        accuracy: subject.attemptedQuestions ? Math.round(subject.correctQuestions / subject.attemptedQuestions * 100) : 0
      }));

    return res.json({
      success: true,
      student: userProfile(student),
      practiceActivity,
      summary: {
        ...(coins === null ? {} : { coins }),
        totalTests: parsedAttempts.length,
        totalAttempted: parsedAttempts.reduce((s, a) => s + a.attemptedCount, 0),
        totalCorrect: parsedAttempts.reduce((s, a) => s + a.correctCount, 0),
        avgAccuracy:
          parsedAttempts.length > 0
            ? Math.round(
              parsedAttempts.reduce((s, a) => s + a.accuracyPercentage, 0) / parsedAttempts.length
            )
            : 0,
        totalTimeSpent: parsedAttempts.reduce((s, a) => s + a.timeTakenSeconds, 0)
      },
      subjectBreakdown,
      attempts: parsedAttempts
    });
  } catch (err) {
    console.error('[Admin API] Error getting student performance:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to retrieve performance' });
  }
}
