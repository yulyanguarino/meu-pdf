import { memo, useEffect, useRef, useState } from "react";
import type { RenderTask } from "pdfjs-dist";
import { getPdfPage } from "@/lib/pdf";
import { displaySize } from "@/lib/geometry";
import type { PageItem, Rotation } from "@/types";

const THUMB_WIDTH = 132;

/** Small rendering of a page, rotated as displayed. */
export const Thumbnail = memo(function Thumbnail({
  page,
  rotation,
}: {
  page: PageItem;
  rotation: Rotation;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const base = displaySize(page.width, page.height, rotation, 1);
  const scale = THUMB_WIDTH / base.width;
  const height = Math.min(base.height * scale, THUMB_WIDTH * 1.6);

  useEffect(() => {
    const el = holderRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), {
      rootMargin: "400px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || page.kind !== "doc" || page.docId == null || page.index == null) return;
    let task: RenderTask | null = null;
    let cancelled = false;
    (async () => {
      try {
        const pdfPage = await getPdfPage(page.docId!, page.index!);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = pdfPage.getViewport({ scale: scale * dpr, rotation });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const offscreen = document.createElement("canvas");
        offscreen.width = Math.floor(viewport.width);
        offscreen.height = Math.floor(viewport.height);
        task = pdfPage.render({ canvas: offscreen, viewport });
        await task.promise;
        if (cancelled) return;
        canvas.width = offscreen.width;
        canvas.height = offscreen.height;
        canvas.getContext("2d")?.drawImage(offscreen, 0, 0);
      } catch {
        /* cancelled or failed: keep the placeholder */
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [visible, page.kind, page.docId, page.index, rotation, scale]);

  return (
    <div
      ref={holderRef}
      className="relative overflow-hidden bg-white"
      style={{ width: THUMB_WIDTH, height }}
    >
      {page.kind === "doc" && (
        <canvas ref={canvasRef} style={{ width: THUMB_WIDTH, height: base.height * scale }} />
      )}
    </div>
  );
});
