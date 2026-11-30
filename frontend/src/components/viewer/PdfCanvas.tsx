import { useEffect, useRef, useState } from "react";
import type { RenderTask } from "pdfjs-dist";
import { getPdfPage } from "@/lib/pdf";

/**
 * Renders a PDF page (rotation 0) to a canvas. While a new resolution renders,
 * the previous bitmap stays visible and is stretched by CSS.
 */
export function PdfCanvas({
  docId,
  index,
  width,
  height,
  scale,
  className,
}: {
  docId: string;
  index: number;
  width: number;
  height: number;
  scale: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let task: RenderTask | null = null;
    let cancelled = false;
    // Debounce zoom changes so typing/scrolling the zoom doesn't queue renders.
    const timer = window.setTimeout(async () => {
      try {
        const page = await getPdfPage(docId, index);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * dpr, rotation: 0 });
        const offscreen = document.createElement("canvas");
        offscreen.width = Math.floor(viewport.width);
        offscreen.height = Math.floor(viewport.height);
        task = page.render({ canvas: offscreen, viewport });
        await task.promise;
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        canvas.width = offscreen.width;
        canvas.height = offscreen.height;
        canvas.getContext("2d")?.drawImage(offscreen, 0, 0);
        setFailed(false);
      } catch (err) {
        if ((err as Error)?.name !== "RenderingCancelledException" && !cancelled) setFailed(true);
      }
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      task?.cancel();
    };
  }, [docId, index, scale]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={className}
        style={{ width: width * scale, height: height * scale, display: "block" }}
      />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-red-600">
          Falha ao renderizar a página
        </div>
      )}
    </>
  );
}
