import { useEffect, useState } from 'react';
import { fetchPyqPapers } from '../../utils/api';

export function usePyqPapers(examId, manage = false, revision = 0) {
  const [papers, setPapers] = useState(null);
  const [archive, setArchive] = useState([]);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetchPyqPapers(examId, manage, controller.signal).then(data => {
      if (!Array.isArray(data.papers)) throw new Error('Paper list unavailable.');
      if (!controller.signal.aborted) {
        setPapers(data.papers);
        setArchive(data.archive || []);
      }
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [examId, manage, revision, retry]);
  return { papers, archive, error, reload: () => setRetry(value => value + 1) };
}
