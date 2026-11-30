import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { displaySize } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import { MAX_ZOOM, MIN_ZOOM, totalRotation, useEditor } from "@/store/editor";
import { PageView } from "./PageView";

const PAGE_GAP = 20;
const PADDING = 32;

/** Continuous vertical list of pages with zoom, fit modes and page tracking. */
export function Viewer() {
  const pages = useEditor((s) => s.pages);
  const zoom = useEditor((s) => s.zoom);
  const fit = useEditor((s) => s.fit);
  const tool = useEditor((s) => s.tool);
  const scrollRequest = useEditor((s) => s.scrollRequest);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  // Track viewport size for the fit modes.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setRoot(el);
    const ro = new ResizeObserver(() =>
      setViewport({ width: el.clientWidth, height: el.clientHeight }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Largest displayed page size (at zoom 1): the fit modes make every page fit.
  let maxWidth = 0;
  let maxHeight = 0;
  for (const p of pages) {
    const size = displaySize(p.width, p.height, totalRotation(p), 1);
    maxWidth = Math.max(maxWidth, size.width);
    maxHeight = Math.max(maxHeight, size.height);
  }

  // Fit width / page adjusts the zoom.
  useEffect(() => {
    if (!fit || viewport.width === 0 || maxWidth === 0) return;
    const byWidth = (viewport.width - PADDING * 2) / maxWidth;
    const byPage = Math.min(byWidth, (viewport.height - PADDING * 2) / maxHeight);
    const next = fit === "width" ? Math.min(byWidth, 2.5) : byPage;
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    if (Math.abs(clamped - useEditor.getState().zoom) > 0.001)
      useEditor.setState({ zoom: clamped });
  }, [fit, viewport, maxWidth, maxHeight]);

  // Scroll to the current page when requested (thumbnail click, navigation).
  useEffect(() => {
    const el = scrollRef.current;
    const target = el?.querySelector<HTMLElement>(
      `[data-page-index="${useEditor.getState().currentPage}"]`,
    );
    if (el && target) el.scrollTo({ top: target.offsetTop - PADDING / 2, behavior: "auto" });
  }, [scrollRequest]);

  // Keep the current page in view while zooming.
  const lastZoom = useRef(zoom);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || lastZoom.current === zoom) return;
    const ratio = zoom / lastZoom.current;
    lastZoom.current = zoom;
    if (el.scrollTop === 0) return; // at the top (e.g. just opened): stay there
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2;
  }, [zoom]);

  // Detect which page is in the middle of the viewport.
  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const middle = el.scrollTop + el.clientHeight / 3;
    const nodes = el.querySelectorAll<HTMLElement>("[data-page-index]");
    let index = 0;
    for (const node of nodes) {
      if (node.offsetTop <= middle) index = Number(node.dataset.pageIndex);
      else break;
    }
    if (index !== useEditor.getState().currentPage) useEditor.getState().setCurrentPage(index);
  }

  // Ctrl + wheel zoom.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const { zoom, setZoom } = useEditor.getState();
      setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className={cn(
        "relative h-full overflow-auto bg-canvas",
        tool === "hand" && "cursor-grab active:cursor-grabbing",
      )}
      onPointerDown={(e) => {
        if (tool !== "hand" || !scrollRef.current) return;
        pan.current = {
          x: e.clientX,
          y: e.clientY,
          left: scrollRef.current.scrollLeft,
          top: scrollRef.current.scrollTop,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!pan.current || !scrollRef.current) return;
        scrollRef.current.scrollLeft = pan.current.left - (e.clientX - pan.current.x);
        scrollRef.current.scrollTop = pan.current.top - (e.clientY - pan.current.y);
      }}
      onPointerUp={() => (pan.current = null)}
    >
      <div
        className={cn(
          "flex min-w-fit flex-col items-center",
          tool === "hand" && "pointer-events-none",
        )}
        style={{ padding: PADDING, gap: PAGE_GAP }}
      >
        {pages.map((page, i) => (
          <PageView key={page.id} page={page} index={i} scale={zoom} scrollRoot={root} />
        ))}
      </div>
    </div>
  );
}
