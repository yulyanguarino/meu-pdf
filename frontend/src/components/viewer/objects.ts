import type { EditObject, FontFamily, PointTuple, RectTuple, Rotation } from "@/types";
import { pointsBounds } from "@/lib/geometry";

export const CSS_FONT: Record<FontFamily, string> = {
  sans: "Helvetica, Arial, sans-serif",
  serif: "'Times New Roman', Times, serif",
  mono: "'Courier New', Courier, monospace",
};

export const NOTE_SIZE = 18;

/** Objects whose geometry is a rectangle that can be resized from its corners. */
export function hasRect(obj: EditObject): obj is Extract<EditObject, { rect: RectTuple }> {
  return "rect" in obj;
}

export function objectBounds(obj: EditObject): RectTuple {
  switch (obj.type) {
    case "ink":
      return pointsBounds(obj.paths.flat());
    case "line":
    case "arrow":
      return pointsBounds([obj.start, obj.end]);
    case "highlight":
      return pointsBounds(
        obj.rects.flatMap((r) => [[r[0], r[1]] as PointTuple, [r[2], r[3]] as PointTuple]),
      );
    case "note":
      return [obj.point[0], obj.point[1], obj.point[0] + NOTE_SIZE, obj.point[1] + NOTE_SIZE];
    case "text_edit":
      return obj.bbox;
    default:
      return obj.rect;
  }
}

/** Returns the patch that moves an object by (dx, dy). */
export function translate(obj: EditObject, dx: number, dy: number): Partial<EditObject> | null {
  const mv = ([x, y]: PointTuple): PointTuple => [x + dx, y + dy];
  const mr = ([x0, y0, x1, y1]: RectTuple): RectTuple => [x0 + dx, y0 + dy, x1 + dx, y1 + dy];
  switch (obj.type) {
    case "ink":
      return { paths: obj.paths.map((p) => p.map(mv)) };
    case "line":
    case "arrow":
      return { start: mv(obj.start), end: mv(obj.end) };
    case "highlight":
      return { rects: obj.rects.map(mr) };
    case "note":
      return { point: mv(obj.point) };
    case "text_edit":
      return null;
    default:
      return { rect: mr(obj.rect) };
  }
}

/** Size of a box as the reader sees it (swapped when the content is turned sideways). */
export function contentSize(rect: RectTuple, rotate: Rotation) {
  const w = rect[2] - rect[0];
  const h = rect[3] - rect[1];
  return rotate === 90 || rotate === 270 ? { w: h, h: w } : { w, h };
}

/** Builds a rect around (cx, cy) for content of reader-size w×h with a given rotation. */
export function rectForContent(
  cx: number,
  cy: number,
  w: number,
  h: number,
  rotate: Rotation,
): RectTuple {
  const sideways = rotate === 90 || rotate === 270;
  const rw = sideways ? h : w;
  const rh = sideways ? w : h;
  return [cx - rw / 2, cy - rh / 2, cx + rw / 2, cy + rh / 2];
}

/** Rotation that makes new content upright for a page displayed with `pageRotation`. */
export function uprightRotation(pageRotation: Rotation): Rotation {
  return ((360 - pageRotation) % 360) as Rotation;
}

export function smoothPath(points: PointTuple[]): string {
  if (points.length === 0) return "";
  if (points.length < 3) return `M${points.map((p) => p.join(" ")).join(" L")}`;
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += ` Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  const last = points[points.length - 1];
  return `${d} L${last[0]} ${last[1]}`;
}
