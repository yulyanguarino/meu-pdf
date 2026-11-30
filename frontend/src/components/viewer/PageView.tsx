import { memo, useCallback, useEffect, useRef, useState } from "react";
import { clientRectToPage, displaySize, mergeLineRects } from "@/lib/geometry";
import { uid } from "@/lib/utils";
import { totalRotation, useEditor } from "@/store/editor";
import type { PageItem } from "@/types";
import { Overlay } from "./Overlay";
import { PdfCanvas } from "./PdfCanvas";
import { TextLayer } from "./TextLayer";

/** One page: rendered PDF, selectable text and the editing overlay. */
export const PageView = memo(function PageView({
  page,
  index,
  scale,
  scrollRoot,
}: {
  page: PageItem;
  index: number;
  scale: number;
  scrollRoot: HTMLElement | null;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const tool = useEditor((s) => s.tool);
  const rotation = totalRotation(page);
  const size = displaySize(page.width, page.height, rotation, scale);

  // Only render pages near the viewport.
  useEffect(() => {
    const el = frameRef.current;
    if (!el || !scrollRoot) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      root: scrollRoot,
      rootMargin: "1200px 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollRoot]);

  const getFrame = useCallback(() => frameRef.current?.getBoundingClientRect() ?? null, []);

  /** Highlight tool: turns the current text selection into a highlight. */
  function onTextPointerUp() {
    if (tool !== "highlight") return;
    const layer = textLayerRef.current;
    const frame = getFrame();
    const selection = window.getSelection();
    if (!layer || !frame || !selection || selection.isCollapsed) return;
    const layerRect = layer.getBoundingClientRect();
    const rects = [];
    for (let i = 0; i < selection.rangeCount; i++) {
      for (const r of Array.from(selection.getRangeAt(i).getClientRects())) {
        const inside =
          r.width > 0 &&
          r.height > 0 &&
          r.right > layerRect.left &&
          r.left < layerRect.right &&
          r.bottom > layerRect.top &&
          r.top < layerRect.bottom;
        if (inside)
          rects.push(clientRectToPage(r, frame, rotation, scale, page.width, page.height));
      }
    }
    selection.removeAllRanges();
    const merged = mergeLineRects(rects);
    if (merged.length === 0) return;
    const { options, addObject } = useEditor.getState();
    addObject(
      page.id,
      { id: uid(), type: "highlight", rects: merged, color: options.highlightColor, opacity: 0.45 },
      { select: false },
    );
  }

  const textActive = tool === "select" || tool === "highlight";

  return (
    <div
      ref={frameRef}
      data-page-index={index}
      className="relative mx-auto bg-white shadow-page"
      style={{ width: size.width, height: size.height }}
      onPointerDown={() => {
        if (tool === "select") useEditor.getState().select(null);
      }}
    >
      <div
        className="absolute left-1/2 top-1/2 origin-center"
        style={{
          width: page.width * scale,
          height: page.height * scale,
          transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
          // Used by the pdf.js text layer to scale itself.
          ["--total-scale-factor" as string]: scale,
          ["--scale-round-x" as string]: "1px",
          ["--scale-round-y" as string]: "1px",
        }}
      >
        {visible && page.kind === "doc" && page.docId != null && page.index != null && (
          <>
            <PdfCanvas
              docId={page.docId}
              index={page.index}
              width={page.width}
              height={page.height}
              scale={scale}
            />
            <div onPointerUp={onTextPointerUp}>
              <TextLayer
                ref={textLayerRef}
                docId={page.docId}
                index={page.index}
                active={textActive}
                highlight={tool === "highlight"}
              />
            </div>
          </>
        )}
        {visible && <Overlay page={page} scale={scale} rotation={rotation} getFrame={getFrame} />}
      </div>
      {!visible && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-400">
          {index + 1}
        </div>
      )}
    </div>
  );
});
