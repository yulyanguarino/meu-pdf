import { useEffect, useState } from "react";
import { openDroppedFiles, openFromPaths } from "@/lib/actions";
import { desktop } from "@/lib/platform";
import { useEditor } from "@/store/editor";

/**
 * Drag and drop of PDF files onto the window. On the home screen the files are
 * opened; with a document open they are appended (merge).
 */
export function useFileDrop() {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = Array.from(e.dataTransfer?.files ?? []);
      const append = useEditor.getState().pages.length > 0;
      const paths = desktop ? files.map((f) => desktop!.getPathForFile(f)).filter(Boolean) : [];
      if (desktop && paths.length === files.length) {
        const pdfs = paths.filter((p) => /\.pdf$/i.test(p));
        void openFromPaths(pdfs, append);
      } else {
        void openDroppedFiles(files, append);
      }
    };

    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  return dragging;
}
