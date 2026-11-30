import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { clientToPage } from "@/lib/geometry";
import { api } from "@/lib/api";
import { cn, loadImage, normalizeRect, rgbCss, uid } from "@/lib/utils";
import { useEditor } from "@/store/editor";
import { useSettings } from "@/store/settings";
import type {
  EditObject,
  NoteObj,
  PageItem,
  PointTuple,
  RectTuple,
  Rotation,
  TextEditObj,
  TextObj,
  TextSpan,
} from "@/types";
import { ObjectView } from "./ObjectView";
import {
  CSS_FONT,
  NOTE_SIZE,
  contentSize,
  hasRect,
  objectBounds,
  rectForContent,
  smoothPath,
  translate,
  uprightRotation,
} from "./objects";

type Drag =
  | { kind: "ink"; points: PointTuple[] }
  | {
      kind: "shape";
      tool: "rect" | "ellipse" | "line" | "arrow";
      start: PointTuple;
      current: PointTuple;
    }
  | { kind: "move"; id: string; start: PointTuple; origin: EditObject; moved: boolean }
  | {
      kind: "resize";
      id: string;
      corner: number;
      origin: EditObject & { rect: RectTuple };
      moved: boolean;
    }
  | { kind: "endpoint"; id: string; which: "start" | "end"; moved: boolean };

type Draft =
  | { kind: "text"; obj: TextObj; isNew: boolean }
  | { kind: "text_edit"; obj: TextEditObj; isNew: boolean }
  | { kind: "note"; obj: NoteObj; isNew: boolean };

const spanCache = new Map<string, Promise<TextSpan[]>>();

function getSpans(docId: string, index: number) {
  const key = `${docId}:${index}`;
  let spans = spanCache.get(key);
  if (!spans) {
    spans = api.pageText(docId, index);
    spans.catch(() => spanCache.delete(key));
    spanCache.set(key, spans);
  }
  return spans;
}

const DRAW_TOOLS = new Set([
  "text",
  "ink",
  "rect",
  "ellipse",
  "line",
  "arrow",
  "note",
  "stamp",
  "image",
  "signature",
]);

export function Overlay({
  page,
  scale,
  rotation,
  getFrame,
}: {
  page: PageItem;
  scale: number;
  rotation: Rotation;
  getFrame: () => DOMRect | null;
}) {
  const objects = useEditor((s) => s.objects[page.id]) ?? EMPTY;
  const tool = useEditor((s) => s.tool);
  const selection = useEditor((s) => s.selection);
  const editingId = useEditor((s) => s.editingId);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [spans, setSpans] = useState<TextSpan[]>([]);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  const selectedId = selection?.pageId === page.id ? selection.objectId : null;
  const handle = 7 / scale;

  // Existing text spans for the "edit text" tool.
  useEffect(() => {
    if (tool !== "edit-text" || page.kind !== "doc" || page.docId == null || page.index == null) {
      setSpans([]);
      return;
    }
    let cancelled = false;
    getSpans(page.docId, page.index)
      .then((s) => !cancelled && setSpans(s))
      .catch(() => toast.error("Não foi possível ler o texto da página"));
    return () => {
      cancelled = true;
    };
  }, [tool, page.kind, page.docId, page.index]);

  // Open the in-place editor when the store asks to edit an existing object.
  useEffect(() => {
    if (!editingId) return;
    const obj = objects.find((o) => o.id === editingId);
    if (obj?.type === "text") setDraft({ kind: "text", obj, isNew: false });
    else if (obj?.type === "text_edit") setDraft({ kind: "text_edit", obj, isNew: false });
    else if (obj?.type === "note") setDraft({ kind: "note", obj, isNew: false });
  }, [editingId, objects]);

  // Close the editor if the selection moves elsewhere.
  useEffect(() => {
    if (draft && !draft.isNew && editingId !== draft.obj.id) setDraft(null);
  }, [editingId, draft]);

  function toPage(e: { clientX: number; clientY: number }): PointTuple {
    const frame = getFrame();
    if (!frame) return [0, 0];
    const [x, y] = clientToPage(
      e.clientX,
      e.clientY,
      frame,
      rotation,
      scale,
      page.width,
      page.height,
    );
    return [Math.max(0, Math.min(page.width, x)), Math.max(0, Math.min(page.height, y))];
  }

  const store = () => useEditor.getState();

  // ---- creation ---------------------------------------------------------------

  async function placeImageLike(point: PointTuple, kind: "image" | "signature" | "stamp") {
    const s = store();
    const rotate = uprightRotation(rotation);
    if (kind === "stamp") {
      const stamp = s.pendingStamp;
      if (!stamp) return;
      const w = Math.max(110, stamp.text.length * 15 + 30);
      s.setTool("select");
      s.addObject(page.id, {
        id: uid(),
        type: "stamp",
        rect: rectForContent(point[0], point[1], w, 44, rotate),
        text: stamp.text,
        color: stamp.color,
        rotate,
      });
      return;
    }
    const dataUrl = kind === "image" ? s.pendingImage : s.pendingSignature;
    if (!dataUrl) return;
    const img = await loadImage(dataUrl).catch(() => null);
    if (!img) return;
    const target = kind === "signature" ? 170 : Math.min(260, page.width * 0.6);
    const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
    const w = Math.min(target, img.naturalWidth);
    s.setTool("select");
    if (kind === "image") s.setPendingImage(null);
    s.addObject(page.id, {
      id: uid(),
      type: kind,
      rect: rectForContent(point[0], point[1], w, w * ratio, rotate),
      data_url: dataUrl,
      rotate,
      opacity: 1,
    });
  }

  function onBackgroundPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !DRAW_TOOLS.has(tool)) return;
    e.stopPropagation();
    e.preventDefault();
    const p = toPage(e);
    const s = store();
    switch (tool) {
      case "ink":
      case "rect":
      case "ellipse":
      case "line":
      case "arrow":
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(
          tool === "ink"
            ? { kind: "ink", points: [p] }
            : { kind: "shape", tool, start: p, current: p },
        );
        s.select(null);
        return;
      case "text": {
        const rotate = uprightRotation(rotation);
        const { fontSize, fontFamily, color } = s.options;
        const w = 220;
        const h = fontSize * 1.2 + 4;
        // The click marks the top-left corner of the text as the reader sees it.
        const cx =
          p[0] + (rotate === 0 ? w / 2 : rotate === 180 ? -w / 2 : rotate === 90 ? -h / 2 : h / 2);
        const cy =
          p[1] + (rotate === 0 ? h / 2 : rotate === 180 ? -h / 2 : rotate === 90 ? w / 2 : -w / 2);
        s.setTool("select");
        setDraft({
          kind: "text",
          isNew: true,
          obj: {
            id: uid(),
            type: "text",
            rect: rectForContent(cx, cy, w, h, rotate),
            text: "",
            font_size: fontSize,
            font_family: fontFamily,
            bold: false,
            italic: false,
            color,
            align: "left",
            rotate,
          },
        });
        return;
      }
      case "note":
        s.setTool("select");
        setDraft({
          kind: "note",
          isNew: true,
          obj: {
            id: uid(),
            type: "note",
            point: [p[0] - NOTE_SIZE / 2, p[1] - NOTE_SIZE / 2],
            text: "",
            author: useSettings.getState().authorName,
            color: [1, 0.8, 0.2],
          },
        });
        return;
      case "stamp":
      case "image":
      case "signature":
        void placeImageLike(p, tool);
        return;
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const p = toPage(e);
    const s = store();
    switch (d.kind) {
      case "ink": {
        const last = d.points[d.points.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) * scale < 1.5) return;
        setDrag({ ...d, points: [...d.points, p] });
        return;
      }
      case "shape":
        setDrag({ ...d, current: p });
        return;
      case "move": {
        const patch = translate(d.origin, p[0] - d.start[0], p[1] - d.start[1]);
        if (!patch) return;
        s.updateObject(page.id, d.id, patch, false);
        d.moved = true;
        return;
      }
      case "resize": {
        const [x0, y0, x1, y1] = d.origin.rect;
        // Opposite corner stays fixed. Corners: 0 TL, 1 TR, 2 BR, 3 BL.
        const fixed: PointTuple = [
          [x1, y1],
          [x0, y1],
          [x0, y0],
          [x1, y0],
        ][d.corner] as PointTuple;
        let w = Math.abs(p[0] - fixed[0]);
        let h = Math.abs(p[1] - fixed[1]);
        const keepRatio = d.origin.type === "image" || d.origin.type === "signature" || e.shiftKey;
        if (keepRatio) {
          const ratio = (y1 - y0) / Math.max(1, x1 - x0);
          if (w * ratio > h) h = w * ratio;
          else w = h / ratio;
        }
        w = Math.max(w, 8);
        h = Math.max(h, 8);
        const nx = p[0] < fixed[0] ? fixed[0] - w : fixed[0];
        const ny = p[1] < fixed[1] ? fixed[1] - h : fixed[1];
        s.updateObject(page.id, d.id, { rect: [nx, ny, nx + w, ny + h] }, false);
        d.moved = true;
        return;
      }
      case "endpoint":
        s.updateObject(page.id, d.id, { [d.which]: p }, false);
        d.moved = true;
        return;
    }
  }

  function onPointerUp() {
    const d = dragRef.current;
    if (!d) return;
    setDrag(null);
    const s = store();
    const { color, strokeWidth, opacity, fill } = s.options;
    switch (d.kind) {
      case "ink":
        if (d.points.length > 1) {
          s.addObject(
            page.id,
            { id: uid(), type: "ink", paths: [d.points], color, width: strokeWidth, opacity },
            { select: false },
          );
        }
        return;
      case "shape": {
        const [sx, sy] = d.start;
        let [ex, ey] = d.current;
        const tiny = Math.hypot(ex - sx, ey - sy) < 4;
        if (d.tool === "line" || d.tool === "arrow") {
          if (tiny) [ex, ey] = [sx + 120, sy];
          s.addObject(page.id, {
            id: uid(),
            type: d.tool,
            start: [sx, sy],
            end: [ex, ey],
            stroke: color,
            width: strokeWidth,
            opacity,
          });
        } else {
          const rect: RectTuple = tiny
            ? [sx - 60, sy - 40, sx + 60, sy + 40]
            : normalizeRect([sx, sy, ex, ey]);
          s.addObject(page.id, {
            id: uid(),
            type: d.tool,
            rect,
            stroke: color,
            fill,
            width: strokeWidth,
            opacity,
          });
        }
        return;
      }
      default:
        if (!d.moved) s.dropCheckpoint();
    }
  }

  // ---- existing objects -------------------------------------------------------

  function onObjectPointerDown(e: React.PointerEvent, obj: EditObject) {
    if (e.button !== 0) return;
    const s = store();
    if (tool === "edit-text" && obj.type === "text_edit") {
      e.stopPropagation();
      s.select({ pageId: page.id, objectId: obj.id });
      s.setEditing(obj.id);
      return;
    }
    if (tool !== "select") return;
    e.stopPropagation();
    const alreadySelected = selectedId === obj.id;
    s.select({ pageId: page.id, objectId: obj.id });
    if (alreadySelected && (obj.type === "text" || obj.type === "note") && e.detail >= 2) {
      s.setEditing(obj.id);
      return;
    }
    if (obj.type === "note") s.setEditing(obj.id);
    if (obj.type === "text_edit") return;
    s.checkpoint();
    (e.currentTarget as Element).closest("svg")?.setPointerCapture(e.pointerId);
    setDrag({ kind: "move", id: obj.id, start: toPage(e), origin: obj, moved: false });
  }

  function startResize(
    e: React.PointerEvent,
    obj: EditObject & { rect: RectTuple },
    corner: number,
  ) {
    e.stopPropagation();
    store().checkpoint();
    (e.currentTarget as Element).closest("svg")?.setPointerCapture(e.pointerId);
    setDrag({ kind: "resize", id: obj.id, corner, origin: obj, moved: false });
  }

  function startEndpoint(e: React.PointerEvent, id: string, which: "start" | "end") {
    e.stopPropagation();
    store().checkpoint();
    (e.currentTarget as Element).closest("svg")?.setPointerCapture(e.pointerId);
    setDrag({ kind: "endpoint", id, which, moved: false });
  }

  function onSpanClick(e: React.PointerEvent, span: TextSpan) {
    e.stopPropagation();
    const existing = objects.find(
      (o): o is TextEditObj =>
        o.type === "text_edit" && o.bbox.every((v, i) => Math.abs(v - span.bbox[i]) < 0.5),
    );
    const s = store();
    if (existing) {
      s.select({ pageId: page.id, objectId: existing.id });
      s.setEditing(existing.id);
      return;
    }
    s.select(null);
    setDraft({
      kind: "text_edit",
      isNew: true,
      obj: {
        id: uid(),
        type: "text_edit",
        bbox: span.bbox,
        origin: span.origin,
        text: span.text,
        original: span.text,
        font_size: span.font_size,
        font_family: span.font_family,
        bold: span.bold,
        italic: span.italic,
        color: span.color,
      },
    });
  }

  // ---- drafts (in-place editors) ----------------------------------------------

  function commitDraft(next: Draft | null) {
    const current = next ?? draft;
    setDraft(null);
    if (!current) return;
    const s = store();
    const { obj, isNew } = current;
    s.setEditing(null);
    if (obj.type === "text_edit") {
      if (isNew) {
        if (obj.text !== obj.original) s.addObject(page.id, obj, { select: false });
      } else if (obj.text === obj.original) {
        s.removeObject(page.id, obj.id);
      } else {
        s.updateObject(page.id, obj.id, { text: obj.text });
      }
      return;
    }
    const empty = !obj.text.trim();
    if (isNew) {
      if (!empty) s.addObject(page.id, obj);
      return;
    }
    if (empty && obj.type === "text") {
      s.removeObject(page.id, obj.id);
      return;
    }
    const original = s.objects[page.id]?.find((o) => o.id === obj.id);
    if (original && JSON.stringify(original) !== JSON.stringify(obj))
      s.updateObject(page.id, obj.id, obj);
  }

  const interactive = tool === "select" || tool === "edit-text";
  const drawing = DRAW_TOOLS.has(tool);

  return (
    <svg
      className={cn("absolute inset-0 overflow-visible", drawing && "cursor-crosshair")}
      width={page.width * scale}
      height={page.height * scale}
      viewBox={`0 0 ${page.width} ${page.height}`}
      style={{ pointerEvents: drawing ? "all" : "none", touchAction: "none" }}
      onPointerDown={onBackgroundPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {objects.map((obj) => {
        const editingThis = draft?.obj.id === obj.id;
        return (
          <g
            key={obj.id}
            style={{
              pointerEvents: interactive ? "all" : "none",
              cursor:
                tool === "select" ? (obj.type === "text_edit" ? "default" : "move") : "pointer",
            }}
            onPointerDown={(e) => onObjectPointerDown(e, obj)}
          >
            <ObjectView obj={obj} hidden={editingThis} />
            {/* Invisible hit area for thin shapes. */}
            <HitArea obj={obj} pad={4 / scale} />
          </g>
        );
      })}

      {/* Clickable existing text runs (edit-text tool). */}
      {tool === "edit-text" &&
        spans.map((span, i) => {
          const [x0, y0, x1, y1] = span.bbox;
          return (
            <rect
              key={i}
              x={x0 - 1}
              y={y0 - 1}
              width={x1 - x0 + 2}
              height={y1 - y0 + 2}
              className="cursor-text fill-transparent stroke-[var(--primary)] opacity-40 hover:fill-[color-mix(in_srgb,var(--primary)_12%,transparent)] hover:opacity-100"
              strokeWidth={0.75 / scale}
              strokeDasharray={`${3 / scale} ${2 / scale}`}
              style={{ pointerEvents: "all" }}
              onPointerDown={(e) => onSpanClick(e, span)}
            />
          );
        })}

      {/* Live previews while drawing. */}
      {drag?.kind === "ink" && <InkPreview points={drag.points} />}
      {drag?.kind === "shape" && <ShapePreview drag={drag} />}

      {/* Selection chrome. */}
      {selectedId &&
        !draft &&
        (() => {
          const obj = objects.find((o) => o.id === selectedId);
          if (!obj) return null;
          return (
            <SelectionChrome
              obj={obj}
              handle={handle}
              onResize={startResize}
              onEndpoint={startEndpoint}
              showHandles={tool === "select"}
            />
          );
        })()}

      {/* In-place editors. */}
      {draft?.kind === "text" && (
        <TextEditor
          draft={draft.obj}
          onChange={(obj) => setDraft({ ...draft, obj })}
          onCommit={(obj) => commitDraft({ ...draft, obj })}
        />
      )}
      {draft?.kind === "text_edit" && (
        <ExistingTextEditor draft={draft.obj} onCommit={(obj) => commitDraft({ ...draft, obj })} />
      )}
      {draft?.kind === "note" && (
        <NoteEditor
          draft={draft.obj}
          pageRotation={rotation}
          onCommit={(obj) => commitDraft({ ...draft, obj })}
          onDelete={() => {
            setDraft(null);
            store().setEditing(null);
            if (!draft.isNew) store().removeObject(page.id, draft.obj.id);
          }}
        />
      )}
    </svg>
  );
}

const EMPTY: EditObject[] = [];

function HitArea({ obj, pad }: { obj: EditObject; pad: number }) {
  if (obj.type === "line" || obj.type === "arrow") {
    return (
      <line
        x1={obj.start[0]}
        y1={obj.start[1]}
        x2={obj.end[0]}
        y2={obj.end[1]}
        stroke="transparent"
        strokeWidth={obj.width + pad * 3}
      />
    );
  }
  if (obj.type === "ink") {
    return (
      <g fill="none" stroke="transparent" strokeWidth={obj.width + pad * 3}>
        {obj.paths.map((p, i) => (
          <path key={i} d={smoothPath(p)} />
        ))}
      </g>
    );
  }
  const [x0, y0, x1, y1] = objectBounds(obj);
  return <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="transparent" />;
}

function InkPreview({ points }: { points: PointTuple[] }) {
  const { color, strokeWidth, opacity } = useEditor.getState().options;
  return (
    <path
      d={smoothPath(points)}
      fill="none"
      stroke={rgbCss(color)}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
    />
  );
}

function ShapePreview({ drag }: { drag: Extract<Drag, { kind: "shape" }> }) {
  const { color, strokeWidth, fill, opacity } = useEditor.getState().options;
  const preview: EditObject =
    drag.tool === "line" || drag.tool === "arrow"
      ? {
          id: "preview",
          type: drag.tool,
          start: drag.start,
          end: drag.current,
          stroke: color,
          width: strokeWidth,
          opacity,
        }
      : {
          id: "preview",
          type: drag.tool,
          rect: normalizeRect([...drag.start, ...drag.current]),
          stroke: color,
          fill,
          width: strokeWidth,
          opacity,
        };
  return <ObjectView obj={preview} />;
}

function SelectionChrome({
  obj,
  handle,
  showHandles,
  onResize,
  onEndpoint,
}: {
  obj: EditObject;
  handle: number;
  showHandles: boolean;
  onResize(e: React.PointerEvent, obj: EditObject & { rect: RectTuple }, corner: number): void;
  onEndpoint(e: React.PointerEvent, id: string, which: "start" | "end"): void;
}) {
  const [x0, y0, x1, y1] = objectBounds(obj);
  const pad = handle * 0.6;
  const knob = (
    x: number,
    y: number,
    key: string,
    onDown: (e: React.PointerEvent) => void,
    cursor: string,
  ) => (
    <rect
      key={key}
      x={x - handle / 2}
      y={y - handle / 2}
      width={handle}
      height={handle}
      rx={handle / 4}
      fill="#fff"
      stroke="var(--primary)"
      strokeWidth={handle / 5}
      style={{ pointerEvents: "all", cursor }}
      onPointerDown={onDown}
    />
  );

  if (obj.type === "line" || obj.type === "arrow") {
    return (
      <g>
        {showHandles &&
          knob(obj.start[0], obj.start[1], "s", (e) => onEndpoint(e, obj.id, "start"), "crosshair")}
        {showHandles &&
          knob(obj.end[0], obj.end[1], "e", (e) => onEndpoint(e, obj.id, "end"), "crosshair")}
      </g>
    );
  }

  const resizable = hasRect(obj) && showHandles;
  return (
    <g style={{ pointerEvents: "none" }}>
      <rect
        x={x0 - pad}
        y={y0 - pad}
        width={x1 - x0 + pad * 2}
        height={y1 - y0 + pad * 2}
        fill="none"
        stroke="var(--primary)"
        strokeWidth={handle / 5}
        strokeDasharray={`${handle / 1.5} ${handle / 2.5}`}
      />
      {resizable &&
        (
          [
            [x0, y0, "nwse-resize"],
            [x1, y0, "nesw-resize"],
            [x1, y1, "nwse-resize"],
            [x0, y1, "nesw-resize"],
          ] as const
        ).map(([x, y, cursor], i) =>
          knob(
            x,
            y,
            String(i),
            (e) => onResize(e, obj as EditObject & { rect: RectTuple }, i),
            cursor,
          ),
        )}
    </g>
  );
}

/** Multi-line editor for free text boxes, drawn upright inside the (possibly rotated) box. */
function TextEditor({
  draft,
  onChange,
  onCommit,
}: {
  draft: TextObj;
  onChange(obj: TextObj): void;
  onCommit(obj: TextObj): void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const cx = (draft.rect[0] + draft.rect[2]) / 2;
  const cy = (draft.rect[1] + draft.rect[3]) / 2;
  const { w, h } = contentSize(draft.rect, draft.rotate);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Focus after the pointer event that created the box has finished.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, []);

  /** Grows the box so all lines fit, keeping the reader's top-left corner fixed. */
  function fitted(obj: TextObj, text: string): TextObj {
    const el = ref.current;
    const needed = el ? Math.max(el.scrollHeight, obj.font_size * 1.2) + 2 : h;
    const size = contentSize(obj.rect, obj.rotate);
    if (Math.abs(needed - size.h) < 0.5) return { ...obj, text };
    const grow = needed - size.h;
    const [x0, y0, x1, y1] = obj.rect;
    const rect: RectTuple =
      obj.rotate === 0
        ? [x0, y0, x1, y1 + grow]
        : obj.rotate === 180
          ? [x0, y0 - grow, x1, y1]
          : obj.rotate === 90
            ? [x0 - grow, y0, x1, y1]
            : [x0, y0, x1 + grow, y1];
    return { ...obj, text, rect };
  }

  return (
    <g transform={draft.rotate ? `rotate(${draft.rotate} ${cx} ${cy})` : undefined}>
      <foreignObject
        x={cx - w / 2 - 2}
        y={cy - h / 2 - 2}
        width={w + 4}
        height={h + 4}
        style={{ overflow: "visible", pointerEvents: "all" }}
      >
        <textarea
          ref={ref}
          value={draft.text}
          placeholder="Digite o texto…"
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => onChange(fitted(draft, e.target.value))}
          onBlur={() => onCommit(fitted(draft, draft.text))}
          onKeyDown={(e) => {
            if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
              e.preventDefault();
              ref.current?.blur();
            }
            e.stopPropagation();
          }}
          style={{
            width: w + 4,
            height: h + 4,
            padding: 2,
            margin: 0,
            border: "1px dashed var(--primary)",
            borderRadius: 2,
            outline: "none",
            resize: "none",
            overflow: "hidden",
            background: "rgba(255,255,255,0.6)",
            fontFamily: CSS_FONT[draft.font_family],
            fontSize: draft.font_size,
            lineHeight: 1.2,
            color: rgbCss(draft.color),
            fontWeight: draft.bold ? 700 : 400,
            fontStyle: draft.italic ? "italic" : "normal",
            textAlign: draft.align,
          }}
        />
      </foreignObject>
    </g>
  );
}

/** Single-line editor over an existing run of text. */
function ExistingTextEditor({
  draft,
  onCommit,
}: {
  draft: TextEditObj;
  onCommit(obj: TextEditObj): void;
}) {
  const [value, setValue] = useState(draft.text);
  const ref = useRef<HTMLInputElement>(null);
  const [x0, y0, x1, y1] = draft.bbox;
  const height = y1 - y0;

  useEffect(() => {
    requestAnimationFrame(() => ref.current?.select());
  }, []);

  return (
    <foreignObject
      x={x0 - 2}
      y={y0 - 2}
      width={Math.max(x1 - x0 + 60, 120)}
      height={height + 4}
      style={{ overflow: "visible", pointerEvents: "all" }}
    >
      <input
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => onCommit({ ...draft, text: value })}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") ref.current?.blur();
          if (e.key === "Escape") {
            setValue(draft.text);
            requestAnimationFrame(() => ref.current?.blur());
          }
        }}
        style={{
          width: `${Math.max(value.length + 2, 4)}ch`,
          minWidth: x1 - x0 + 4,
          height: height + 4,
          padding: "0 2px",
          margin: 0,
          border: "1px solid var(--primary)",
          borderRadius: 2,
          outline: "none",
          background: "#fff",
          fontFamily: CSS_FONT[draft.font_family],
          fontSize: draft.font_size,
          fontWeight: draft.bold ? 700 : 400,
          fontStyle: draft.italic ? "italic" : "normal",
          color: rgbCss(draft.color),
        }}
      />
    </foreignObject>
  );
}

/** Comment popover, kept upright on rotated pages. */
function NoteEditor({
  draft,
  pageRotation,
  onCommit,
  onDelete,
}: {
  draft: NoteObj;
  pageRotation: Rotation;
  onCommit(obj: NoteObj): void;
  onDelete(): void;
}) {
  const [text, setText] = useState(draft.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const [x, y] = draft.point;
  const upright = uprightRotation(pageRotation);

  useEffect(() => {
    requestAnimationFrame(() => ref.current?.focus());
  }, []);

  const finish = () => onCommit({ ...draft, text });

  return (
    <g transform={upright ? `rotate(${upright} ${x} ${y})` : undefined}>
      <ObjectView obj={draft} />
      <foreignObject
        x={x + NOTE_SIZE + 4}
        y={y}
        width={220}
        height={150}
        style={{ overflow: "visible", pointerEvents: "all" }}
      >
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={(e) => {
            // Clicking anywhere outside the popover saves the comment.
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) finish();
          }}
          className="flex flex-col gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-gray-800 shadow-lg"
          style={{ width: 210 }}
        >
          <div className="flex items-center justify-between font-semibold text-amber-900">
            <span>{draft.author || "Comentário"}</span>
          </div>
          <textarea
            ref={ref}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) finish();
            }}
            rows={4}
            placeholder="Escreva um comentário…"
            className="w-full resize-none rounded border border-amber-200 bg-white p-1.5 text-[11px] outline-none focus:border-amber-400"
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={onDelete}
              className="rounded px-2 py-0.5 text-red-700 hover:bg-red-100"
            >
              Excluir
            </button>
            <button
              type="button"
              onClick={finish}
              className="rounded bg-amber-500 px-2 py-0.5 font-semibold text-white hover:bg-amber-600"
            >
              Salvar
            </button>
          </div>
        </div>
      </foreignObject>
    </g>
  );
}
