// A quota failure must not replace an in-progress paper with an older disk copy.
// Fallbacks live in this tab only and use the same per-account keys as stored drafts.
const pending = new Map();

export function readDraft(key) {
  if (pending.has(key)) return pending.get(key);
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

export function saveDraft(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    pending.delete(key);
    return true;
  } catch {
    pending.set(key, value);
    return false;
  }
}

export function discardDraft(key) {
  pending.delete(key);
  try { localStorage.removeItem(key); } catch {}
}

export function clearPendingDrafts() {
  pending.clear();
}
