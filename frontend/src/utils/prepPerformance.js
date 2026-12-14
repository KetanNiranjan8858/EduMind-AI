import { calculateScore } from './helpers.js';
import { questionTopicKey, studyQuestionKey, summarizeTopicMistakes } from './studyProgress.js';

export function summarizePaper(data, id, completedAt) {
  const { quiz, userAnswers, questionTimes } = data ?? {};
  if (quiz?.practice || !quiz?.questions?.length) return null;
  const { reviewBreakdown, ...stats } = calculateScore(quiz.questions, userAnswers, questionTimes);

  const questions = reviewBreakdown.map((item, index) => {
    const question = quiz.questions[index];
    return {
      number: item.questionNumber,
      key: studyQuestionKey(question),
      subjectId: question.subjectId || quiz.subjectId,
      subject: question.subjectName || question.subjectId,
      topic: question.topic,
      result: item.isCorrect ? 'correct' : item.isAttempted ? 'wrong' : 'skipped',
      time: item.timeSpent,
      earned: item.marksEarned,
      possible: item.marks,
      answer: typeof item.userAnswer === 'string' ? item.userAnswer.slice(0, 160) : item.userAnswer,
      expected: item.correctAnswer,
      ...(item.isCorrect ? {} : {
        text: item.questionText.slice(0, 320),
        ...(item.options.length > 0 ? {
          options: Object.fromEntries(item.options.map(option => [option.key, option.text.slice(0, 140)]))
        } : {})
      })
    };
  });

  return {
    id, completedAt,
    title: quiz.quizTitle || quiz.title || 'Mock paper',
    timedOut: Boolean(data.timedOut ?? quiz.timedOut),
    duration: Number(data.timeTakenSeconds ?? data.time_taken_seconds) || stats.totalTimeSeconds,
    ...stats, questions
  };
}

function withTopicDetails(paper, bank) {
  const questions = paper.questions.map(question => {
    const current = bank.get(question.key);
    return current ? {
      ...question, subjectId: current.subjectId || question.subjectId,
      subject: current.subjectName || question.subject,
      topic: current.topic || question.topic
    } : question;
  });
  const topics = new Map();
  let wrongTime = 0;
  let penalty = 0;
  for (const question of questions) {
    if (question.result === 'wrong') wrongTime += question.time;
    if (question.earned < 0) penalty -= question.earned;
    const key = questionTopicKey(question.subjectId, question.topic);
    if (!key) continue;
    const topic = topics.get(key) ?? { key, topic: question.topic, subject: question.subject, correct: 0, wrong: 0, skipped: 0, time: 0 };
    topic[question.result]++;
    topic.time += question.time;
    topics.set(key, topic);
  }
  return {
    ...paper, questions, wrongTime, penalty: Number(penalty.toFixed(2)),
    topics: [...topics.values()].sort((a, b) => b.wrong - a.wrong || b.skipped - a.skipped || a.topic.localeCompare(b.topic))
  };
}

export function buildPrepPerformance(attempts, progress, latestResult, questions) {
  const bank = new Map(questions.map(question => [studyQuestionKey(question), question]));
  const papers = new Map();
  for (const attempt of attempts) {
    if (papers.size >= 2) break;
    const id = attempt.quiz?.sessionId || attempt.id;
    const paper = summarizePaper(attempt, id, Date.parse(attempt.submitted_at) || 0);
    if (paper) papers.set(id, paper);
  }
  for (const paper of progress.papers ?? []) {
    if (!papers.has(paper.id)) papers.set(paper.id, paper);
  }
  const latestId = latestResult?.quiz?.sessionId || latestResult?.topicRunId || (!attempts.length && 'legacy-latest');
  if (latestResult && latestId && !papers.has(latestId)) {
    const paper = summarizePaper(latestResult, latestId, latestResult?.topicCompletedAt || 0);
    if (paper) papers.set(latestId, paper);
  }

  return {
    papers: [...papers.values()].sort((a, b) => b.completedAt - a.completedAt).slice(0, 2).map(paper => withTopicDetails(paper, bank)),
    weakTopics: summarizeTopicMistakes(attempts, progress.topicRuns, latestResult, questions)
  };
}

export function isPerformanceQuestion(message) {
  const text = message.toLowerCase();
  const personal = /\b(?:my|me|i|mine)\b/.test(text);
  return /\b(?:weak(?:ness(?:es)?|er|est)?|struggl\w*|stuck|focus|mistakes?|performance|blind spots?|lost marks|going wrong|needs? work)\b/.test(text)
    && (personal || /\b(?:topics?|points?|areas?|mock|papers?|scores?)\b/.test(text));
}

export function prepCoachingContext(analysis, subjects) {
  const context = {
    weakTopics: analysis.weakTopics.map(({ topic, subjectId, subjectName, wrong, skipped, correct }) => ({
      topic, subject: subjectName || subjectId, wrong, skipped, correct
    })),
    subjects: subjects.map(({ name, attempted, correct }) => ({ subject: name, attempted, correct })),
    papers: analysis.papers.map(({ id, questions, ...paper }) => ({
      ...paper,
      questions: questions.map(({ key, subjectId, ...item }) => item)
    }))
  };
  const bytes = new TextEncoder().encode(JSON.stringify(context)).length;
  if (bytes > 200_000) {
    for (const paper of context.papers) {
      paper.questions = paper.questions.map(({ options, text, ...question }) => question);
    }
  }
  return context;
}
