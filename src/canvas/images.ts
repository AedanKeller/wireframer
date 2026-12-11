import { newId } from '../model/defaults';
import type { Asset, WElement } from '../model/types';
import { ACCEPTED_IMAGE_TYPES, sanitizeFilename, uniqueFilename } from '../export/assets';
import { storeAssetBlob } from '../storage/blobs';
import { addAssetWithElement, flowPosition, maxZ } from '../store/actions';
import { getState } from '../store/store';

export function imageSize(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 300;
      const height = img.naturalHeight || 150;
      URL.revokeObjectURL(url);
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 300, height: 150 });
    };
    img.src = url;
  });
}

export function isAcceptedImage(file: File) {
  return ACCEPTED_IMAGE_TYPES.includes(file.type);
}

/** Store an image file as a project asset and place it on the canvas. */
export async function importImageFile(file: File, at?: { x: number; y: number }) {
  if (!isAcceptedImage(file)) {
    alert(`Unsupported image type: ${file.type || file.name}. Use PNG, JPG, SVG or WebP.`);
    return;
  }
  const { width, height } = await imageSize(file);
  const p = getState().project;
  const filename = uniqueFilename(
    sanitizeFilename(file.name || 'image', file.type),
    p.assets.map((a) => a.filename),
  );
  const asset: Asset = { id: newId('a'), filename, mimeType: file.type, width, height, role: 'use-as-is' };
  await storeAssetBlob(asset.id, file);

  const fw = p.frame.width;
  let w = Math.min(width, fw);
  let h = Math.round((w * height) / width);
  if (h > p.frame.height) {
    h = p.frame.height;
    w = Math.round((h * width) / height);
  }
  if (w >= fw * 0.9) {
    // near-full-width images snap to full width
    w = fw;
    h = Math.round((w * height) / width);
  }
  // Dropped: centered on the drop point. Uploaded: stacked below the last element.
  const pos = at ? { x: at.x - w / 2, y: at.y - h / 2 } : flowPosition(w, h, { x: fw / 2, y: p.frame.height / 2 });
  let x = w === fw ? 0 : pos.x;
  let y = pos.y;
  if (getState().gridSnap) {
    x = Math.round(x / 8) * 8;
    y = Math.round(y / 8) * 8;
  }
  const el: WElement = {
    id: newId(),
    type: 'image',
    x: Math.round(x),
    y: Math.round(y),
    w: Math.round(w),
    h,
    rotation: 0,
    zIndex: maxZ(p) + 1,
    label: '',
    note: '',
    behaviors: [],
    assetId: asset.id,
    lockAspect: true,
  };
  addAssetWithElement(asset, el);
}
