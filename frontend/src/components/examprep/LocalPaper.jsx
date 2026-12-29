import React, { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';

GlobalWorkerOptions.workerSrc = workerUrl;

// Only render a user-selected File. No URL input, remote viewer or upload.
export default function LocalPaper({ file }) {
  const viewport = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState('');
  useEffect(() => {
    let closed = false;
    let task;
    setPdf(null);
    setPage(1);
    setZoom(1);
    setError('');
    file.arrayBuffer().then(async data => {
      if (closed) return;
      task = getDocument({ data, isEvalSupported: false, enableXfa: false, useWasm: false, maxImageSize: 25_000_000 });
      const loaded = await task.promise;
      if (!closed) setPdf(loaded);
    }).catch(() => {
      if (!closed) setError('Could not open this PDF. Try a readable, unlocked copy or use the source tab.');
    });
    return () => { closed = true; task?.destroy(); };
  }, [file]);

  useEffect(() => {
    if (!pdf) return;
    const frame = viewport.current;
    let closed = false;
    let render;
    frame.replaceChildren();
    frame.scrollTo(0, 0);
    pdf.getPage(page).then(async source => {
      if (closed) return;
      const base = source.getViewport({ scale: 1 });
      const scale = Math.min(2200 / base.width, 3300 / base.height, Math.sqrt(6000000 / (base.width * base.height)));
      const view = source.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(view.width);
      canvas.height = Math.ceil(view.height);
      canvas.setAttribute('aria-label', 'PDF page ' + page);
      canvas.setAttribute('role', 'img');
      canvas.style.width = zoom * 100 + '%';
      frame.replaceChildren(canvas);
      render = source.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: view });
      await render.promise;
    }).catch(() => { if (!closed) setError('Unable to display this page. Reopen the paper on the source site.'); });
    return () => { closed = true; render?.cancel(); };
  }, [pdf, page]);

  function resize(value) {
    setZoom(value);
    if (viewport.current?.firstChild) viewport.current.firstChild.style.width = value * 100 + '%';
  }
  if (error) return <p role="alert">{error}</p>;
  if (!pdf) return <p role="status">Reading PDF…</p>;
  return <>
    <div className="cgl-pager">
      <button className="prep-secondary" type="button" aria-label="Previous PDF page" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
      <select className="ui-field" aria-label="PDF page" value={page} onChange={event => setPage(Number(event.target.value))}>
        {Array.from({ length: pdf.numPages }, (_, i) => <option key={i} value={i + 1}>{i + 1} / {pdf.numPages}</option>)}
      </select>
      <button className="prep-secondary" type="button" aria-label="Next PDF page" disabled={page === pdf.numPages} onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
      <button className="prep-secondary" type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => resize(zoom - 0.5)}><ZoomOut size={17} /></button>
      <button className="prep-secondary" type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => resize(zoom + 0.5)}><ZoomIn size={17} /></button>
    </div>
    <div className="cgl-page" ref={viewport} tabIndex={0} aria-label="PDF preview" />
  </>;
}
