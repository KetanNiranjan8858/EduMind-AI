import { pickPracticeQuestions, questionTopicKey, studyQuestionKey } from './studyProgress.js';

// Group by subject as well as topic so that, for example, two subjects
// with a "Graphs" unit never borrow each other's retry questions.
export function practicePlan(questions, weakTopics, runs = []) {
  const mastered = new Set();
  const seen = new Set();
  for (const run of runs) {
    for (const outcome of run.outcomes) {
      if (seen.has(outcome.key)) continue;
      seen.add(outcome.key);
      if (outcome.result === 'correct') mastered.add(outcome.key);
    }
  }
  const byTopic = new Map();
  const fresh = [];
  for (const question of questions) {
    const key = questionTopicKey(question.subjectId, question.topic);
    if (key) {
      if (!byTopic.has(key)) byTopic.set(key, { key, topic: question.topic.trim(), pool: [] });
      byTopic.get(key).pool.push(question);
    }
    if (!mastered.has(studyQuestionKey(question))) fresh.push(question);
  }
  for (const topic of weakTopics) {
    const group = byTopic.get(topic.key);
    if (group) group.missedKeys = topic.missedKeys;
  }
  const focus = weakTopics.map(topic => byTopic.get(topic.key)).find(Boolean);
  const remaining = fresh.length ? fresh : questions;
  const next = remaining[0];
  const group = next && byTopic.get(questionTopicKey(next.subjectId, next.topic));
  const suggested = focus || (group
    ? { ...group, pool: fresh.length ? group.pool.filter(q => !mastered.has(studyQuestionKey(q))) : group.pool }
    : { pool: remaining });
  return { byTopic, suggested };
}

export function practiceSet({ pool, missedKeys = [] }, size = 5) {
  const missed = new Set(missedKeys);
  const retry = pool.filter(q => missed.has(studyQuestionKey(q))).slice(0, size);
  const rest = pool.filter(q => !missed.has(studyQuestionKey(q)));
  return { questions: [...retry, ...pickPracticeQuestions(rest, size - retry.length)], retryKeys: retry.map(studyQuestionKey) };
}
