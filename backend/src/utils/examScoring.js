export function getSafeOptions(rawOptions) {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  if (!rawOptions) {
    return letters.slice(0, 4).map(key => ({
      key,
      text: `Option ${key}`,
      fullText: `${key}. Option ${key}`
    }));
  }

  // Case 1: Already an array
  if (Array.isArray(rawOptions)) {
    return rawOptions.map((item, index) => {
      const defaultKey = letters[index] || String(index + 1);

      if (typeof item === 'string') {
        const trimmed = item.trim();
        // Check if string starts with "A.", "A)", "A -", etc.
        const match = trimmed.match(/^([A-D])[\.\)\:\-]\s*(.*)$/i);
        if (match) {
          const key = match[1].toUpperCase();
          const text = match[2].trim();
          return { key, text: text || trimmed, fullText: trimmed };
        }
        return {
          key: defaultKey,
          text: trimmed,
          fullText: `${defaultKey}. ${trimmed}`
        };
      }

      if (typeof item === 'object' && item !== null) {
        const text = String(item.text ?? item.option ?? item.value ?? JSON.stringify(item));
        const key = (item.key || item.label || defaultKey).toString().toUpperCase().replace(/[^A-D]/g, '') || defaultKey;
        return {
          key,
          text,
          fullText: `${key}. ${text}`
        };
      }

      return {
        key: defaultKey,
        text: String(item),
        fullText: `${defaultKey}. ${String(item)}`
      };
    });
  }

  // Case 2: Object key-value map like {"A": "First option", "B": "Second option"}
  if (typeof rawOptions === 'object' && rawOptions !== null) {
    const keys = Object.keys(rawOptions);
    return keys.map((k, index) => {
      const cleanKey = k.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || letters[index] || 'A';
      const text = String(rawOptions[k]);
      return {
        key: cleanKey,
        text,
        fullText: `${cleanKey}. ${text}`
      };
    });
  }

  // Case 3: Raw string with newlines
  if (typeof rawOptions === 'string') {
    const lines = rawOptions.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length > 0) {
      return getSafeOptions(lines);
    }
  }

  // Fallback default
  return letters.slice(0, 4).map(key => ({
    key,
    text: `Option ${key}`,
    fullText: `${key}. Option ${key}`
  }));
}


export function getQuestionRules(question) {
  const expected = String(question.correctAnswer ?? question.answer ?? '').trim();
  const hasOptions = question.options && Object.values(question.options).some(Boolean);
  const inferredType = /^[A-F](?:\s*,\s*[A-F])+$/i.test(expected) ? 'MSQ'
    : !hasOptions && /^[+\-\d.]/.test(expected) ? 'NAT' : 'MCQ';
  const type = String(question.questionType || question.question_type || inferredType).toUpperCase();
  const marks = Number(question.marks ?? 1);
  const negativeMarks = Number(question.negativeMarks ?? question.negative_marks ?? (type === 'MCQ' ? 0.33 : 0));
  return {
    type,
    marks: Number.isFinite(marks) && marks > 0 ? marks : 1,
    negativeMarks: Number.isFinite(negativeMarks) && negativeMarks >= 0 ? negativeMarks : 0
  };
}

export function hasResponse(value) {
  return Array.isArray(value) ? value.length > 0 : value != null && String(value).trim() !== '';
}

function optionKeys(value, options, multiple) {
  if (!hasResponse(value)) return [];
  const values = Array.isArray(value) ? value : [value];
  const keys = values.flatMap(entry => {
    const text = String(entry).trim();
    const letter = text.replace(/[.)]$/, '').toUpperCase();
    if (options.some(option => option.key === letter)) return [letter];
    const fullOption = options.find(option => option.text.toLowerCase() === text.toLowerCase());
    if (fullOption) return [fullOption.key];
    const prefix = text.match(/^([A-Z])[.)]\s+.+/i);
    if (!multiple && prefix) return [prefix[1].toUpperCase()];
    return (multiple ? text.split(/\s*(?:[,;|/&]|\band\b|\s+)\s*/i) : [text])
      .map(token => token.replace(/[.)]$/, '').toUpperCase());
  });
  return [...new Set(keys)].sort();
}

const numericPattern = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?';
const numericValue = new RegExp('^' + numericPattern + '$', 'i');
const numericRange = new RegExp('^(' + numericPattern + ')\\s*(?:to|\\.\\.|[-–—,])\\s*(' + numericPattern + ')$', 'i');

function matchesNumeric(rawAnswer, expected) {
  const response = String(rawAnswer).trim();
  if (!numericValue.test(response)) return false;
  const value = Number(response);
  if (!Number.isFinite(value)) return false;
  const key = String(expected ?? '').trim().replace(/^\[\s*|\s*\]$/g, '');
  const range = key.match(numericRange);
  if (range) {
    const first = Number(range[1]);
    const second = Number(range[2]);
    return Number.isFinite(first) && Number.isFinite(second) && value >= Math.min(first, second) && value <= Math.max(first, second);
  }
  return numericValue.test(key) && value === Number(key);
}

export function gradeAttempt(questions = [], userAnswers = {}, questionTimes = {}) {
  let attemptedCount = 0;
  let correctCount = 0;
  let totalTimeSeconds = 0;
  let earnedMarks = 0;
  let maximumMarks = 0;

  const reviewBreakdown = questions.map((question, index) => {
    const questionId = question.id ?? index + 1;
    const { type, marks, negativeMarks } = getQuestionRules(question);
    const options = type === 'NAT' ? [] : getSafeOptions(question.options);
    const response = userAnswers?.[questionId];
    const expected = question.correctAnswer ?? question.answer;
    const isAttempted = hasResponse(response);
    const selectedKeys = optionKeys(response, options, type === 'MSQ');
    // Some official keys accept several distinct answers, or award the marks to everyone.
    const marksToAll = expected === 'MTA';
    const alternatives = typeof expected === 'string' && (type === 'NAT' || /^[A-F, ]+(?: OR [A-F, ]+)+$/i.test(expected))
      ? expected.split(/\s+OR\s+/i) : [expected];
    const choices = type === 'NAT' || marksToAll ? [] : alternatives
      .map(value => optionKeys(value, options, type === 'MSQ'))
      .filter(keys => keys.length && keys.every(key => options.some(option => option.key === key)));
    const matched = choices.find(keys => keys.join(',') === selectedKeys.join(','));
    const correctKeys = matched || (choices.length === 1 ? choices[0] : []);
    const isCorrect = isAttempted && (marksToAll || (type === 'NAT'
      ? alternatives.some(value => matchesNumeric(response, value)) : Boolean(matched)));
    const marksEarned = marksToAll || isCorrect ? marks : isAttempted ? -negativeMarks : 0;
    const seconds = Number(questionTimes?.[questionId]);
    const timeSpent = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;

    attemptedCount += Number(isAttempted);
    correctCount += Number(isCorrect);
    totalTimeSeconds += timeSpent;
    earnedMarks += marksEarned;
    maximumMarks += marks;

    return {
      questionId, questionNumber: index + 1, questionText: question.question,
      imageUrl: question.imageUrl, options, type, marks, marksEarned,
      userAnswer: isAttempted ? response : null,
      correctAnswer: marksToAll ? 'Marks to all' : type === 'NAT' ? expected : choices.map(keys => keys.join(', ')).join(' OR '),
      specialKey: marksToAll || alternatives.length > 1,
      selectedKeys, correctKeys, isAttempted, isCorrect, timeSpent,
      explanation: question.explanation || 'No detailed explanation provided.'
    };
  });

  const totalQuestions = questions.length;
  return {
    totalQuestions, attemptedCount, correctCount,
    incorrectCount: attemptedCount - correctCount,
    unattemptedCount: totalQuestions - attemptedCount,
    accuracyPercentage: attemptedCount ? Math.round(correctCount / attemptedCount * 100) : 0,
    overallPercentage: maximumMarks ? Math.max(0, Math.min(100, Math.round(earnedMarks / maximumMarks * 100))) : 0,
    earnedMarks: Number(earnedMarks.toFixed(2)),
    maximumMarks: Number(maximumMarks.toFixed(2)),
    totalTimeSeconds,
    averageTimePerQuestion: totalQuestions ? Math.round(totalTimeSeconds / totalQuestions) : 0,
    reviewBreakdown
  };
}
