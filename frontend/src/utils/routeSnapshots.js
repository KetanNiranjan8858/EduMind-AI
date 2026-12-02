const snapshots = new Map();
const storageKey = accountId => 'edumind_route_snapshots_' + accountId;

function readSnapshots(accountId) {
  if (!snapshots.has(accountId)) {
    try { snapshots.set(accountId, JSON.parse(sessionStorage.getItem(storageKey(accountId))) || {}); }
    catch { snapshots.set(accountId, {}); }
  }
  return snapshots.get(accountId);
}

export function readRouteSnapshot(accountId, id) {
  return id ? readSnapshots(accountId)[id] : undefined;
}

export function saveRouteSnapshot(accountId, id, data) {
  const previous = readSnapshots(accountId);
  const entries = Object.entries(previous).filter(([entryId]) => entryId !== id).slice(-7);
  const saved = Object.fromEntries([...entries, [id, data]]);
  snapshots.set(accountId, saved);
  try { sessionStorage.setItem(storageKey(accountId), JSON.stringify(saved)); } catch {}
}

export function clearRouteSnapshots(accountId) {
  snapshots.delete(accountId);
  try { sessionStorage.removeItem(storageKey(accountId)); } catch {}
}
