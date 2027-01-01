import { useEffect, useRef, useState } from 'react';
import { syncBookmarks } from './api';
import { bookmarkRequest, mergeBookmarks, reconnectBookmarks } from './bookmarks';

export default function useBookmarkSync(accountId, examId, questions, progressRef, changes, save) {
  const [status, setStatus] = useState('loading');
  const queue = useRef(Promise.resolve());
  const synced = useRef(null);
  useEffect(() => {
    if (!accountId || !questions) {
      synced.current = null;
      return;
    }
    let active = true;
    async function sync() {
      if (!active) return;
      const initial = synced.current !== questions;
      const progress = initial ? reconnectBookmarks(progressRef.current, questions, examId) : progressRef.current;
      if (progress !== progressRef.current) save(progress);
      const { importIds: legacyIds, changes: edits } = bookmarkRequest(progress, questions, examId);
      const importIds = initial ? legacyIds : [];
      try {
        let result;
        // Serialize changes and allow full banks larger than one request.
        for (let offset = 0; offset < Math.max(1, importIds.length, edits.length); offset += 5000) {
          result = await syncBookmarks({ accountId, examId,
            importIds: importIds.slice(offset, offset + 5000), changes: edits.slice(offset, offset + 5000) });
          if (!active) return;
        }
        const next = mergeBookmarks(progressRef.current, questions, examId, result.bookmarks, progress.bookmarkChanges);
        synced.current = questions;
        if (next !== progressRef.current) save(next);
        setStatus('ready');
      } catch {
        if (active) setStatus('offline');
      }
    }
    function refresh() {
      queue.current = queue.current.then(sync, sync);
    }
    // Clearing a successful pending edit should not issue another sync.
    if (synced.current !== questions || changes) {
      setStatus('loading');
      refresh();
    }
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [accountId, examId, questions, progressRef, changes, save]);
  return status;
}
