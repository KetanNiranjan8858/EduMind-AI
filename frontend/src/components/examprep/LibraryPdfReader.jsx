import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { fetchLibraryPage } from '../../utils/api';

export default function LibraryPdfReader({ resource, onClose }) {
  const dialog = useRef(null);
  const pageArea = useRef(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pageCount, setPageCount] = useState(0);
  const [imageUrl, setImageUrl] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let url;
    fetchLibraryPage(resource.id, page, controller.signal).then(({ image, pageCount }) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(image);
      setImageUrl(url);
      setPageCount(pageCount);
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.message || 'Could not load this page.');
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [resource.id, page, retry]);

  function goToPage(number) {
    if (!Number.isSafeInteger(number) || number < 1 || number > pageCount) {
      setPageInput(String(page));
      return;
    }
    setPageInput(String(number));
    if (page === number) return;
    setError('');
    setImageUrl('');
    pageArea.current.scrollTo(0, 0);
    setPage(number);
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="library-reader-title"
      className="fixed inset-0 m-auto h-[92dvh] w-[calc(100%_-_1rem)] max-w-5xl overflow-hidden rounded-2xl border border-sand-300 bg-white p-0 text-teal-900 shadow-xl backdrop:bg-black/60 print:hidden">
      <div className="flex h-full flex-col">
        <div className="shrink-0 space-y-2 border-b border-sand-300 bg-cream-50 px-3 py-2 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="library-reader-title" className="min-w-0 break-words text-base font-bold">{resource.title}</h2>
            <button type="button" className="prep-secondary" aria-label="Close PDF reader" onClick={() => dialog.current.close()}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <form className="flex flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); goToPage(Number(pageInput)); }}>
            <button type="button" className="prep-secondary disabled:opacity-50" aria-label="Previous page" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <label className="inline-flex items-center gap-1.5 text-sm">
              Page
              <input type="number" min="1" max={pageCount || 1} disabled={!pageCount} value={pageInput} onChange={event => setPageInput(event.target.value)}
                className="w-[4.25rem] rounded-lg border border-sand-300 bg-white px-2 py-1" />
            </label>
            <span className="text-sm" aria-live="polite">of {pageCount || '…'}</span>
            <button type="button" className="prep-secondary disabled:opacity-50" aria-label="Next page" disabled={page >= pageCount} onClick={() => goToPage(page + 1)}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button type="submit" className="prep-secondary disabled:opacity-50" disabled={!pageCount}>Go</button>
            <button type="button" className="prep-secondary disabled:opacity-50" disabled={!imageUrl} aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>
              {zoomed ? 'Fit page' : 'Zoom in'}
            </button>
          </form>
        </div>
        <div ref={pageArea} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[#eeeae2] p-2 sm:p-4">
          {error ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-4 text-sm">
              <p role="alert">{error}</p>
              <button type="button" className="prep-secondary" onClick={() => { setError(''); setRetry(value => value + 1); }}>Try again</button>
            </div>
          ) : imageUrl ? (
            <img src={imageUrl} alt={'Page ' + page + ' of ' + resource.title} draggable={false}
              onContextMenu={event => event.preventDefault()}
              className={'mx-auto block select-none bg-white shadow-sm ' + (zoomed ? 'max-w-none' : 'max-w-full')} />
          ) : (
            <p role="status" className="p-4 text-sm">Loading page {page}…</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
