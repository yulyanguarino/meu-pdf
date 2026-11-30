/** Canvas helpers for signatures and images. */
import { loadImage } from "./utils";

/** Crops transparent borders from a canvas. Returns null if it is empty. */
export function trimCanvas(source: HTMLCanvasElement, padding = 6): HTMLCanvasElement | null {
  const ctx = source.getContext("2d");
  if (!ctx) return null;
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(width - 1, maxX + padding);
  maxY = Math.min(height - 1, maxY + padding);
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out
    .getContext("2d")
    ?.drawImage(source, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * Loads an image (scaled down to `maxSide`), optionally making light pixels transparent
 * (useful for photos/scans of signatures on white paper).
 */
export async function prepareImage(
  dataUrl: string,
  { removeWhite = false, maxSide = 1600, threshold = 200 } = {},
): Promise<string> {
  const img = await loadImage(dataUrl);
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (!removeWhite) return canvas.toDataURL("image/png");

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    if (lum >= threshold) {
      px[i + 3] = 0;
    } else {
      // Soft edge: darker pixels stay more opaque.
      px[i + 3] = Math.min(px[i + 3], Math.round(255 * (1 - lum / threshold) ** 0.6));
    }
  }
  ctx.putImageData(image, 0, 0);
  return (trimCanvas(canvas) ?? canvas).toDataURL("image/png");
}
