import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pdfRoot = path.dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')));
const assetDirectory = name => path.join(pdfRoot, name) + '/';
const maxPageSize = 1800;

function addWatermark(context, width, height, candidateId) {
  const label = 'EduMind AI · Candidate ' + candidateId;
  context.save();
  context.translate(width / 2, height / 2);
  context.rotate(-Math.PI / 7);
  const fontSize = Math.max(13, Math.min(width, height) * .024);
  context.font = 'bold ' + fontSize + 'px sans-serif';
  context.fillStyle = 'rgba(21, 69, 59, 0.2)';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const offset of [-.3, 0, .3]) {
    context.fillText(label, 0, Math.min(width, height) * offset, width * .85);
  }
  context.restore();
}

export async function renderLibraryPage(file, pageNumber, candidateId) {
  const [{ getDocument }, { createCanvas }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('@napi-rs/canvas')
  ]);
  const task = getDocument({
    data: new Uint8Array(file),
    maxImageSize: 40_000_000,
    standardFontDataUrl: assetDirectory('standard_fonts'),
    cMapUrl: assetDirectory('cmaps'),
    wasmUrl: assetDirectory('wasm'),
    iccUrl: assetDirectory('iccs')
  });

  try {
    const document = await task.promise;
    if (pageNumber > document.numPages) return null;
    const page = await document.getPage(pageNumber);
    const original = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, maxPageSize / Math.max(original.width, original.height)) });
    const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
    const context = canvas.getContext('2d');
    await page.render({ canvas, canvasContext: context, viewport, background: '#ffffff' }).promise;
    addWatermark(context, canvas.width, canvas.height, candidateId);
    return { pageCount: document.numPages, image: await canvas.encode('png') };
  } finally {
    await task.destroy();
  }
}
