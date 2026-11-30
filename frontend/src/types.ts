/**
 * Shared types. Edit objects use snake_case so they can be sent to the backend as-is.
 * Coordinates are PDF points in the unrotated page space (origin: top-left of the crop box).
 */

export type Rotation = 0 | 90 | 180 | 270;
export type RGB = [number, number, number];
export type RectTuple = [number, number, number, number];
export type PointTuple = [number, number];
export type FontFamily = "sans" | "serif" | "mono";

export interface PageInfo {
  width: number;
  height: number;
  rotation: number;
}

export interface SourceDoc {
  id: string;
  name: string;
  page_count: number;
  pages: PageInfo[];
  path?: string | null;
}

export interface PageItem {
  id: string;
  kind: "doc" | "blank";
  docId?: string;
  index?: number;
  /** Rotation from the source file (/Rotate). */
  baseRotation: Rotation;
  /** Rotation added by the user. */
  rotation: Rotation;
  width: number;
  height: number;
}

interface Base {
  id: string;
}

export interface TextObj extends Base {
  type: "text";
  rect: RectTuple;
  text: string;
  font_size: number;
  font_family: FontFamily;
  bold: boolean;
  italic: boolean;
  color: RGB;
  align: "left" | "center" | "right";
  rotate: Rotation;
}

export interface ImageObj extends Base {
  type: "image" | "signature";
  rect: RectTuple;
  data_url: string;
  rotate: Rotation;
  opacity: number;
}

export interface StampObj extends Base {
  type: "stamp";
  rect: RectTuple;
  text: string;
  color: RGB;
  rotate: Rotation;
}

export interface InkObj extends Base {
  type: "ink";
  paths: PointTuple[][];
  color: RGB;
  width: number;
  opacity: number;
}

export interface ShapeObj extends Base {
  type: "rect" | "ellipse";
  rect: RectTuple;
  stroke: RGB;
  fill: RGB | null;
  width: number;
  opacity: number;
}

export interface LineObj extends Base {
  type: "line" | "arrow";
  start: PointTuple;
  end: PointTuple;
  stroke: RGB;
  width: number;
  opacity: number;
}

export interface HighlightObj extends Base {
  type: "highlight";
  rects: RectTuple[];
  color: RGB;
  opacity: number;
}

export interface NoteObj extends Base {
  type: "note";
  point: PointTuple;
  text: string;
  author: string;
  color: RGB;
}

export interface TextEditObj extends Base {
  type: "text_edit";
  bbox: RectTuple;
  origin: PointTuple;
  text: string;
  original: string;
  font_size: number;
  font_family: FontFamily;
  bold: boolean;
  italic: boolean;
  color: RGB;
}

export type EditObject =
  | TextObj
  | ImageObj
  | StampObj
  | InkObj
  | ShapeObj
  | LineObj
  | HighlightObj
  | NoteObj
  | TextEditObj;

export type BoxObject = TextObj | ImageObj | StampObj | ShapeObj;

export interface TextSpan {
  text: string;
  bbox: RectTuple;
  origin: PointTuple;
  font: string;
  font_family: FontFamily;
  font_size: number;
  bold: boolean;
  italic: boolean;
  color: RGB;
}

export interface Signature {
  id: number;
  name: string;
  data_url: string;
  created_at: string;
}

export interface Stamp {
  id: number;
  text: string;
  color: RGB;
}

export interface RecentFile {
  path: string;
  name: string;
  opened_at: string;
}

export type Tool =
  | "select"
  | "hand"
  | "text"
  | "edit-text"
  | "image"
  | "ink"
  | "highlight"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "note"
  | "stamp"
  | "signature";
