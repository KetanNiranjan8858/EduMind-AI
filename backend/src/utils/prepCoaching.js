export function isPrepCoachingContext(value) {
  if (!value || typeof value !== 'object') return false;
  const { weakTopics, subjects, papers } = value;
  const record = entry => entry && typeof entry === 'object' && !Array.isArray(entry);
  return Array.isArray(weakTopics) && weakTopics.every(record)
    && Array.isArray(subjects) && subjects.every(record)
    && Array.isArray(papers) && papers.length <= 2 && papers.every(record)
    && Buffer.byteLength(JSON.stringify(value), 'utf8') <= 220_000;
}

export function savedResultsCoaching({ weakTopics, subjects, papers }) {
  const number = value => typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const label = (value, fallback) => typeof value === 'string' && value.trim() ? value.replace(/\s+/g, ' ').slice(0, 150) : fallback;
  const lines = [];
  if (weakTopics.length) {
    lines.push('### Your weak topics');
    for (const entry of weakTopics.slice(0, 3)) {
      const topic = label(entry.topic, 'Topic');
      const subject = label(entry.subject, '');
      lines.push('- ' + topic + (subject ? ' (' + subject + ')' : '') + ' — ' + number(entry.wrong) + ' wrong, ' + number(entry.skipped) + ' skipped, ' + number(entry.correct) + ' correct.');
    }
    const first = weakTopics[0];
    lines.push('', 'Start with ' + label(first.topic, 'the first topic') + '. Retry the questions you got wrong and explain your reasoning before checking the solutions. Then do a short timed set for the questions you tended to skip.');
  } else {
    const weakest = subjects.filter(subject => number(subject.attempted) >= 3)
      .sort((a, b) => number(a.correct) / a.attempted - number(b.correct) / b.attempted)[0];
    if (weakest && number(weakest.correct) < weakest.attempted) {
      lines.push('Start with ' + label(weakest.subject, 'your lowest-scoring subject') + '. You answered ' + number(weakest.correct) + ' of ' + weakest.attempted + ' questions correctly. There is too little topic-level evidence to identify a specific weak topic.');
    } else {
      lines.push('Your saved work does not show a clear weak topic yet. Complete a topic-tagged practice set or mock paper so there is more evidence to review.');
    }
  }

  if (papers.length > 0) {
    lines.push('', '### Recent mock papers');
    papers.forEach((paper, index) => {
      const wrongMinutes = Math.round(number(paper.wrongTime) / 6) / 10;
      lines.push('- ' + (index === 0 ? 'Latest' : 'Previous') + ' — ' + label(paper.title, 'Mock paper') + '. ' + number(paper.earnedMarks) + '/' + number(paper.maximumMarks)
        + ' marks, ' + number(paper.incorrectCount) + ' wrong, ' + number(paper.unattemptedCount) + ' skipped, ' + wrongMinutes + ' min on wrong answers.');
    });
  }
  return { reply: lines.join('\n'), isMock: true };
}
