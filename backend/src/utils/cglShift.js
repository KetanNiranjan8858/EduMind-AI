// Match the dated Tier I names used by the admin form and the public archive.
// A year or a shift alone cannot identify a sitting.
export function cglShiftId(year, set) {
  const match = /^(?:tier\s*(?:i|1)\s*[-,]?\s*)?(\d{1,2})\s+(sep(?:tember)?|oct(?:ober)?)\s*[,]?\s*shift\s*([1-3])(?:\s*\(adapted\))?$/i.exec(set.trim());
  if (!match) return null;
  const month = match[2].toLowerCase().startsWith('sep') ? '09' : '10';
  return [year, month, match[1].padStart(2, '0'), match[3]].join('-');
}
