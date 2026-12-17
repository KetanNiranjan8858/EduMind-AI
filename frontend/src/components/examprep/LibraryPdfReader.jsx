import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize, Minimize, X, ZoomIn, ZoomOut } from 'lucide-react';
import { fetchLibraryPage } from '../../utils/api';

const zoomStep = 25;
const minimumZoom = 50;
const maximumZoom = 300;
const defaultPageRatio = 210 / 297;

function pageAt(position, pages) {
  let first = 0;
  let last = pages.length - 1;
  while (first < last) {
    const middle = Math.floor((first + last) / 2);
    if (pages[middle].getBoundingClientRect().bottom <= position) first = middle + 1;
    else last = middle;
  }
  return first + 1;
}

const PdfPagePreview = memo(function PdfPagePreview({ page, title, preview, ratio, loading, onMeasure, onRetry }) {
  const [imageUrl, setImageUrl] = useState('');
  const [failedUrl, setFailedUrl] = useState('');
  const image = preview?.image;

  useEffect(() => {
    if (!image) {
      setImageUrl('');
      return;
    }
    const url = URL.createObjectURL(image);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  return (
    <li className="relative bg-white shadow-sm" style={{ aspectRatio: ratio }} aria-label={'Page ' + page}>
      {preview?.error || (imageUrl && failedUrl === imageUrl) ? (
        <div className="absolute inset-0 flex flex-wrap content-start items-center gap-2 overflow-auto p-4 text-sm">
          <p role="alert">{preview?.error || 'This page couldn’t be displayed.'}</p>
          <button type="button" className="prep-secondary" onClick={() => onRetry(page)}>Try again</button>
        </div>
      ) : image && imageUrl ? (
        <img src={imageUrl} alt={'Page ' + page + ' of ' + title} draggable={false}
          onError={() => setFailedUrl(imageUrl)}
          onLoad={event => onMeasure(page, event.currentTarget)} onContextMenu={event => event.preventDefault()}
          className="absolute inset-0 block h-full w-full select-none object-contain" />
      ) : (
        <p className="absolute inset-x-0 top-0 p-4 text-sm">{loading ? 'Loading page ' : 'Page '}{page}</p>
      )}
    </li>
  );
});

export default function LibraryPdfReader({ resource, onClose }) {
  const dialog = useRef(null);
  const reader = useRef(null);
  const pageArea = useRef(null);
  const pageList = useRef(null);
  const pending = useRef(null);
  const resizeAnchor = useRef(null);
  const [visible, setVisible] = useState({ first: 1, last: 1, current: 1 });
  const [pageInput, setPageInput] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [previews, setPreviews] = useState({});
  const [ratios, setRatios] = useState({});
  const [zoom, setZoom] = useState(100);
  const [screenMode, setScreenMode] = useState('windowed');
  const fullScreen = screenMode !== 'windowed';
  const { first, last, current } = visible;
  const loadingStart = Math.max(1, first - 1);
  const loadingEnd = Math.min(pageCount || 1, last + 1);

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
    function syncFullscreen() {
      if (reader.current && document.fullscreenElement === reader.current) setScreenMode('native');
      else setScreenMode(mode => mode === 'native' ? 'windowed' : mode);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const updateVisiblePages = useCallback(() => {
    if (!pageArea.current || !pageList.current) return;
    const area = pageArea.current.getBoundingClientRect();
    const pages = pageList.current.children;
    const first = pageAt(area.top + 1, pages);
    const last = pageAt(area.bottom - 1, pages);
    const current = pageAt(area.top + Math.min(100, area.height / 4), pages);
    setVisible(previous => previous.first === first && previous.last === last && previous.current === current
      ? previous
      : { first, last, current });
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(updateVisiblePages);
    observer.observe(pageArea.current);
    observer.observe(pageList.current);
    return () => observer.disconnect();
  }, [updateVisiblePages]);

  useEffect(() => () => {
    pending.current?.abort();
    pending.current = null;
  }, []);

  useEffect(() => {
    setPreviews(previous => {
      const retained = Object.entries(previous).filter(([page]) => page >= loadingStart - 2 && page <= loadingEnd + 2);
      return retained.length === Object.keys(previous).length ? previous : Object.fromEntries(retained);
    });
  }, [loadingStart, loadingEnd]);

  useEffect(() => {
    if (pending.current) return;
    const nearby = Array.from({ length: loadingEnd - loadingStart + 1 }, (_, index) => loadingStart + index);
    const next = [current, ...nearby].find(page => !previews[page]);
    if (!next) return;

    const controller = new AbortController();
    pending.current = controller;
    function finish(preview) {
      if (controller.signal.aborted) return;
      pending.current = null;
      setPreviews(previous => ({ ...previous, [next]: preview }));
    }
    fetchLibraryPage(resource.id, next, controller.signal).then(({ image, pageCount }) => {
      if (controller.signal.aborted) return;
      setPageCount(pageCount);
      finish({ image });
    }).catch(error => finish({ error: error.message || 'Could not load this page.' }));
  }, [resource.id, current, loadingStart, loadingEnd, previews]);

  useLayoutEffect(() => {
    const anchor = resizeAnchor.current;
    const area = pageArea.current;
    if (anchor) {
      const page = pageList.current.children[anchor.page - 1];
      if (page) {
        const rect = page.getBoundingClientRect();
        area.scrollTop += rect.top - area.getBoundingClientRect().top + rect.height * anchor.fraction - anchor.offset;
      }
      resizeAnchor.current = null;
    }
    updateVisiblePages();
  }, [zoom, screenMode, pageCount, ratios, updateVisiblePages]);

  function rememberPosition() {
    const pageElement = pageList.current.children[current - 1];
    if (!pageElement) return;
    const page = pageElement.getBoundingClientRect();
    const area = pageArea.current.getBoundingClientRect();
    const offset = Math.min(100, area.height / 4);
    resizeAnchor.current = { page: current, offset, fraction: (area.top + offset - page.top) / page.height };
  }

  function changeZoom(next) {
    if (next === zoom) return;
    rememberPosition();
    setZoom(next);
  }

  const measurePage = useCallback((page, image) => {
    const ratio = image.naturalWidth / image.naturalHeight;
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    setRatios(previous => previous[page] === ratio ? previous : { ...previous, [page]: ratio });
  }, []);

  const retryPage = useCallback(page => {
    setPreviews(previous => {
      const next = { ...previous };
      delete next[page];
      return next;
    });
  }, []);

  function goToPage(event) {
    event.preventDefault();
    const number = Number(pageInput ?? current);
    setPageInput(null);
    if (!Number.isSafeInteger(number) || number < 1 || number > pageCount) return;
    const area = pageArea.current;
    const page = pageList.current.children[number - 1];
    area.scrollTop += page.getBoundingClientRect().top - area.getBoundingClientRect().top;
    updateVisiblePages();
  }

  async function toggleFullscreen() {
    rememberPosition();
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
      rememberPosition();
      setScreenMode('windowed');
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} onCancel={handleCancel} aria-labelledby="library-reader-title"
      className={'fixed inset-0 m-auto overflow-hidden bg-white p-0 text-teal-900 backdrop:bg-black/60 print:hidden ' + (screenMode === 'expanded'
        ? 'h-dvh w-full max-h-none max-w-none border-0'
        : 'h-[92dvh] w-[calc(100%_-_1rem)] max-w-5xl rounded-2xl border border-sand-300 shadow-xl')}>
      <div ref={reader} className="flex h-full flex-col bg-white">
        <div className="shrink-0 max-h-[50dvh] overflow-y-auto space-y-2 border-b border-sand-300 bg-cream-50 px-3 py-2 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="library-reader-title" title={resource.title} className="line-clamp-2 min-w-0 break-words text-base font-bold">{resource.title}</h2>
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
          <form className="flex flex-wrap items-center gap-2" onSubmit={goToPage}>
            <label className="inline-flex items-center gap-1.5 text-sm">
              Page
              <input type="number" required min="1" max={pageCount || 1} disabled={!pageCount} value={pageInput ?? current} onChange={event => setPageInput(event.target.value)}
                className="w-[4.25rem] rounded-lg border border-sand-300 bg-white px-2 py-1" />
            </label>
            <span className="text-sm" aria-live="polite">of {pageCount || '…'}</span>
            <button type="submit" className="prep-secondary disabled:opacity-50" disabled={!pageCount}>Go</button>
            <div role="group" aria-label="Page zoom" className="flex flex-wrap items-center gap-2">
              <button type="button" className="prep-secondary disabled:opacity-50" aria-label="Zoom out" title="Zoom out"
                disabled={!pageCount || zoom <= minimumZoom} onClick={() => changeZoom(zoom - zoomStep)}>
                <ZoomOut size={18} aria-hidden="true" />
              </button>
              <output aria-label="Zoom level" className="min-w-10 text-center text-sm tabular-nums">{zoom}%</output>
              <button type="button" className="prep-secondary disabled:opacity-50" aria-label="Zoom in" title="Zoom in"
                disabled={!pageCount || zoom >= maximumZoom} onClick={() => changeZoom(zoom + zoomStep)}>
                <ZoomIn size={18} aria-hidden="true" />
              </button>
              <button type="button" className="prep-secondary disabled:opacity-50" disabled={!pageCount || zoom === 100} onClick={() => changeZoom(100)}>
                Fit width
              </button>
            </div>
          </form>
        </div>
        <div ref={pageArea} role="region" aria-label="PDF pages" tabIndex={0} onScroll={updateVisiblePages}
          className={'min-h-0 flex-1 overflow-y-scroll overscroll-contain bg-[#eeeae2] p-2 [scrollbar-gutter:stable] sm:p-4 ' +
            (zoom > 100 ? 'overflow-x-auto' : 'overflow-x-hidden')}>
          <ol ref={pageList} className="mx-auto grid gap-4" style={{ width: `calc(min(100%, 70rem) * ${zoom / 100})` }}>
            {Array.from({ length: pageCount || 1 }, (_, index) => {
              const page = index + 1;
              return <PdfPagePreview key={page} page={page} title={resource.title} preview={previews[page]}
                ratio={ratios[page] || ratios[1] || defaultPageRatio} loading={page >= first && page <= last}
                onMeasure={measurePage} onRetry={retryPage} />;
            })}
          </ol>
        </div>
      </div>
    </dialog>
  );
}
