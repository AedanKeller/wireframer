import JSZip from 'jszip';
import type { Project } from '../model/types';
import { assetBlob } from '../storage/blobs';
import { renderFramePng } from './rasterize';
import { buildDesignJson, buildSpec } from './spec';

export async function buildExportZip(project: Project): Promise<{ blob: Blob; warnings: string[] }> {
  const spec = buildSpec(project);
  const zip = new JSZip();
  const [png, annotated] = await Promise.all([renderFramePng(project), renderFramePng(project, spec.refs)]);
  zip.file('wireframe.png', png);
  zip.file('wireframe-annotated.png', annotated);
  zip.file('spec.md', spec.markdown);
  zip.file('design.json', JSON.stringify(buildDesignJson(project, spec), null, 2));
  const warnings = [...spec.warnings];
  for (const [assetId, path] of spec.assetPaths) {
    const b = assetBlob(assetId);
    if (b) zip.file(path, b);
    else warnings.push(`Image file for ${path} is missing and was not included.`);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { blob, warnings };
}

export function slug(name: string) {
  return (
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'wireframe'
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
