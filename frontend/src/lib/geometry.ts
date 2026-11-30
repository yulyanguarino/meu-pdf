import type { PointTuple, RectTuple, Rotation } from "@/types";

/** Displayed size of a page (after rotation) at a given zoom. */
export function displaySize(width: number, height: number, rotation: Rotation, scale: number) {
  const sideways = rotation === 90 || rotation === 270;
  return {
    width: (sideways ? height : width) * scale,
    height: (sideways ? width : height) * scale,
  };
}

/**
 * Converts a screen point to unrotated page coordinates.
 * `frame` is the (unrotated) element that wraps the rotated page.
 */
export function clientToPage(
  clientX: number,
  clientY: number,
  frame: DOMRect,
  rotation: Rotation,
  scale: number,
  pageWidth: number,
  pageHeight: number,
): PointTuple {
  const dx = clientX - (frame.left + frame.width / 2);
  const dy = clientY - (frame.top + frame.height / 2);
  const rad = (-rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const x = dx * cos - dy * sin;
  const y = dx * sin + dy * cos;
  return [x / scale + pageWidth / 2, y / scale + pageHeight / 2];
}

export function clientRectToPage(
  rect: DOMRect,
  frame: DOMRect,
  rotation: Rotation,
  scale: number,
  pageWidth: number,
  pageHeight: number,
): RectTuple {
  const corners = [
    [rect.left, rect.top],
    [rect.right, rect.top],
    [rect.left, rect.bottom],
    [rect.right, rect.bottom],
  ].map(([x, y]) => clientToPage(x, y, frame, rotation, scale, pageWidth, pageHeight));
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function rectSize([x0, y0, x1, y1]: RectTuple) {
  return { width: x1 - x0, height: y1 - y0 };
}

/** Merges highlight rects that are on the same text line. */
export function mergeLineRects(rects: RectTuple[]): RectTuple[] {
  const sorted = [...rects].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const out: RectTuple[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    const sameLine =
      last && Math.abs(last[1] - r[1]) < 2 && Math.abs(last[3] - r[3]) < 2 && r[0] <= last[2] + 2;
    if (sameLine) {
      last[2] = Math.max(last[2], r[2]);
    } else if (r[2] - r[0] > 0.5 && r[3] - r[1] > 0.5) {
      out.push([...r]);
    }
  }
  return out;
}

export function pointsBounds(points: PointTuple[]): RectTuple {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
