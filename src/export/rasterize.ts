import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FrameContent } from '../canvas/FrameContent';
import type { Page, Project } from '../model/types';
import { assetBlob } from '../storage/blobs';

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

/** Standalone SVG markup of one page's frame (images inlined as data URLs). */
export async function frameSvgMarkup(project: Project, page: Page, refs?: Map<string, number>): Promise<string> {
  const dataUrls = new Map<string, string>();
  const used = new Set(page.elements.map((e) => e.assetId));
  for (const a of project.assets) {
    if (!used.has(a.id)) continue;
    const b = assetBlob(a.id);
    if (b) dataUrls.set(a.id, await blobToDataUrl(b));
  }
  const { width, height } = project.frame;
  const inner = renderToStaticMarkup(
    createElement(FrameContent, {
      frame: project.frame,
      elements: page.elements,
      mode: 'export',
      refs,
      ctx: { assetUrl: (id: string) => dataUrls.get(id), assets: project.assets },
    }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inner}</svg>`;
}

/** Render one page's frame to a PNG at 1x so pixels match spec coordinates. */
export async function renderFramePng(project: Project, page: Page, refs?: Map<string, number>, scale = 1): Promise<Blob> {
  const svg = await frameSvgMarkup(project, page, refs);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not render wireframe image'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(project.frame.width * scale);
    canvas.height = Math.round(project.frame.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
