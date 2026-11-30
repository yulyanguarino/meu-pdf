import { forwardRef, useEffect, useRef } from "react";
import { getPdfPage, pdfjs } from "@/lib/pdf";
import { cn } from "@/lib/utils";

/** Invisible, selectable text positioned over the page (pdf.js TextLayer). */
export const TextLayer = forwardRef<
  HTMLDivElement,
  { docId: string; index: number; active: boolean; highlight: boolean }
>(({ docId, index, active, highlight }, ref) => {
  const innerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = innerRef.current;
    if (!container) return;
    let layer: InstanceType<typeof pdfjs.TextLayer> | null = null;
    let cancelled = false;
    (async () => {
      const page = await getPdfPage(docId, index);
      if (cancelled) return;
      container.replaceChildren();
      layer = new pdfjs.TextLayer({
        textContentSource: page.streamTextContent(),
        container,
        viewport: page.getViewport({ scale: 1, rotation: 0 }),
      });
      await layer.render().catch(() => undefined);
      if (cancelled) return;
      const end = document.createElement("div");
      end.className = "endOfContent";
      container.append(end);
    })();
    return () => {
      cancelled = true;
      layer?.cancel();
    };
  }, [docId, index]);

  return (
    <div
      ref={(el) => {
        innerRef.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      className={cn("textLayer", highlight && "highlight-mode")}
      style={{ pointerEvents: active ? "auto" : "none" }}
      onPointerDown={(e) => e.currentTarget.classList.add("selecting")}
      onPointerUp={(e) => e.currentTarget.classList.remove("selecting")}
    />
  );
});
TextLayer.displayName = "TextLayer";
