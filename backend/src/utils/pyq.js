// Keep the printed source line compatible with existing GATE papers and attempts.
const header = /^\s*\(PYQ\)\s*(GATE|SSC CHSL|SSC CGL|Exam)[ \t]+((?:19|20)\d{2})(?:[ \t]+(?![·–-])([^\r\n·–]+?))?(?:[ \t]*[·–-][ \t]*Q(\d{1,3}))?[ \t]*(?:\r?\n+|$)/i;
const paperTopic = /^(?:GATE|SSC CHSL|SSC CGL|Exam) (?:19|20)\d{2}(?: .+)? PYQ$/i;
const examLabel = examId => examId === 'gate_cs' ? 'GATE' : examId === 'ssc_chsl' ? 'SSC CHSL' : examId === 'ssc_cgl' ? 'SSC CGL' : 'Exam';

export function readPyq(text = '', topic = '') {
  const match = header.exec(text);
  if (match) {
    const [, , year, set = '', number] = match;
    return { year: Number(year), set: set.trim(), number: number ? Number(number) : null, body: text.slice(match[0].length) };
  }
  const year = /^\s*\(PYQ\)[^\r\n]*?\b((?:19|20)\d{2})\b/i.exec(text)?.[1] ||
    /\b((?:19|20)\d{2})\b[^\r\n]*\bPYQ\b/i.exec(topic)?.[1];
  if (!year && !/^\s*\(PYQ\)/i.test(text) && !/\bPYQ\b/i.test(topic)) return null;
  const set = /\b(?:19|20)\d{2}\s+(.+?)\s+PYQ$/i.exec(topic)?.[1] || '';
  return { year: year ? Number(year) : null, set, number: null, body: text.replace(/^\s*\(PYQ\)\s*/i, '') };
}

export function formatPyq({ text, topic, pyq, examId, subjectName }) {
  if (pyq === undefined) return { text, topic };
  const body = readPyq(text)?.body.trim() ?? text;
  if (!body) return { error: 'Enter the question below its PYQ label.' };
  const automaticTopic = paperTopic.test(topic);
  if (pyq === null) return { text: body, topic: automaticTopic ? subjectName : topic };
  const year = String(pyq?.year ?? '');
  const number = String(pyq?.number ?? '');
  const set = typeof pyq?.set === 'string' ? pyq.set.trim().replace(/[ \t]+/g, ' ') : '';
  if (!/^(?:19|20)\d{2}$/.test(year) || (number && (!/^\d{1,3}$/.test(number) || Number(number) < 1))) {
    return { error: 'Enter a four-digit PYQ year and a question number from 1 to 999 if provided.' };
  }
  if ((pyq.set != null && typeof pyq.set !== 'string') || set.length > 50 || /[\r\n·–]|^[-]|-\s*Q\d+$/i.test(set)) {
    return { error: 'Enter a valid paper or shift name of up to 50 characters.' };
  }
  const label = [examLabel(examId), year, set].filter(Boolean).join(' ');
  const prefix = '(PYQ) ' + label + (number ? ' · Q' + String(Number(number)).padStart(2, '0') : '');
  return {
    text: prefix + '\n\n' + body,
    topic: automaticTopic || !topic || topic === subjectName ? label + ' PYQ' : topic
  };
}

export function paperSlot(text) {
  const source = readPyq(text);
  return source?.number && source.set
    ? [source.year, source.set.toLowerCase(), source.number].join('/') : null;
}
