export const size = 100;
export const choices = ['A', 'B', 'C', 'D'];

export function sheetKey(accountId, paperId) {
  return 'edumind_cgl_sheet_v1_' + encodeURIComponent(accountId) + '_' + paperId;
}

// Never infer an answer key from a different copy. Option orders can vary by source.
export function parseKey(text) {
  const key = text.toUpperCase().replace(/[\s,]+/g, '').replace(/[1-4]/g, digit => choices[Number(digit) - 1]);
  return key.length === size && /^[ABCD]+$/.test(key) ? key : null;
}

export function sheetStats(answers, key) {
  let attempted = 0;
  let correct = 0;
  for (let i = 0; i < size; i++) {
    if (!choices.includes(answers[i])) continue;
    attempted++;
    if (key && key[i] === answers[i]) correct++;
  }
  const counts = { attempted, skipped: size - attempted };
  if (!key) return counts;
  const wrong = attempted - correct;
  return { ...counts, correct, wrong, score: 2 * correct - 0.5 * wrong };
}
