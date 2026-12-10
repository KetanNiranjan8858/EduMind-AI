import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize, Minimize, X, ZoomIn, ZoomOut } from 'lucide-react';
import { fetchLibraryPage } from '../../utils/api';

const zoomStep = 25;
const minimumZoom = 50;
const maximumZoom = 300;

export default function LibraryPdfReader({ resource, onClose }) {
  const dialog = useRef(null);
  const reader = useRef(null);
  const pageArea = useRef(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pageCount, setPageCount] = useState(0);
  const [imageUrl, setImageUrl] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [screenMode, setScreenMode] = useState('windowed');
  const fullScreen = screenMode !== 'windowed';

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
    function syncFullscreen() {
      if (reader.current && document.fullscreenElement === reader.current) setScreenMode('native');
      else setScreenMode(mode => mode === 'native' ? 'windowed' : mode);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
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

  async function toggleFullscreen() {
    if (document.fullscreenElement === reader.current) {
      await document.exitFullscreen().catch(() => {});
    } else if (fullScreen) {
      setScreenMode('windowed');
    } else if (document.fullscreenEnabled && reader.current.requestFullscreen) {
      try {
        await reader.current.requestFullscreen();
      } catch {
        setScreenMode('expanded');
      }
    } else {
      setScreenMode('expanded');
    }
  }

  function handleCancel(event) {
    if (screenMode === 'expanded') {
      event.preventDefault();
      setScreenMode('windowed');
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} onCancel={handleCancel} aria-labelledby="library-reader-title"
      className={'fixed inset-0 m-auto overflow-hidden bg-white p-0 text-teal-900 backdrop:bg-black/60 print:hidden ' + (screenMode === 'expanded'
        ? 'h-dvh w-full max-h-none max-w-none border-0'
        : 'h-[92dvh] w-[calc(100%_-_1rem)] max-w-5xl rounded-2xl border border-sand-300 shadow-xl')}>
      <div ref={reader} className="flex h-full flex-col bg-white">
        <div className="shrink-0 space-y-2 border-b border-sand-300 bg-cream-50 px-3 py-2 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="library-reader-title" className="min-w-0 break-words text-base font-bold">{resource.title}</h2>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" className="prep-secondary"
                aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
                title={fullScreen ? 'Exit full screen' : 'Full screen'} onClick={toggleFullscreen}>
                {fullScreen ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
                <span className="hidden sm:inline">{fullScreen ? 'Exit full screen' : 'Full screen'}</span>
              </button>
              <button type="button" className="prep-secondary" aria-label="Close PDF reader" onClick={() => dialog.current.close()}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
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
            <div role="group" aria-label="Page zoom" className="flex flex-wrap items-center gap-2">
              <button type="button" className="prep-secondary disabled:opacity-50" aria-label="Zoom out" title="Zoom out"
                disabled={!imageUrl || zoom <= minimumZoom} onClick={() => setZoom(value => Math.max(minimumZoom, value - zoomStep))}>
                <ZoomOut size={18} aria-hidden="true" />
              </button>
              <output aria-label="Zoom level" className="min-w-10 text-center text-sm tabular-nums">{zoom}%</output>
              <button type="button" className="prep-secondary disabled:opacity-50" aria-label="Zoom in" title="Zoom in"
                disabled={!imageUrl || zoom >= maximumZoom} onClick={() => setZoom(value => Math.min(maximumZoom, value + zoomStep))}>
                <ZoomIn size={18} aria-hidden="true" />
              </button>
              <button type="button" className="prep-secondary disabled:opacity-50" disabled={!imageUrl || zoom === 100} onClick={() => setZoom(100)}>
                Fit width
              </button>
            </div>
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
              className="mx-auto block max-w-none select-none bg-white shadow-sm"
              style={{ width: `calc(min(100%, 70rem) * ${zoom / 100})` }} />
          ) : (
            <p role="status" className="p-4 text-sm">Loading page {page}…</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
