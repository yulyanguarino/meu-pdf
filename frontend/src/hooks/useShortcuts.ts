import { useEffect } from "react";
import { toast } from "sonner";
import { openFiles, save, saveAs } from "@/lib/actions";
import { useEditor } from "@/store/editor";
import { useUi } from "@/store/ui";
import { TOOL_SHORTCUTS, chooseImage } from "@/components/layout/Toolbar";
import { translate } from "@/components/viewer/objects";

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}

export function useShortcuts() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const s = useEditor.getState();
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const hasDoc = s.pages.length > 0;

      // Shortcuts that also work while typing.
      if (ctrl && key === "s" && hasDoc) {
        e.preventDefault();
        void (e.shiftKey ? saveAs() : save());
        return;
      }
      if (ctrl && key === "o") {
        e.preventDefault();
        void openFiles();
        return;
      }
      if (isTyping(e.target) || useUi.getState().dialog) return;
      if (!hasDoc) return;

      if (ctrl) {
        if (key === "z" && !e.shiftKey) s.undo();
        else if (key === "y" || (key === "z" && e.shiftKey)) s.redo();
        else if (key === "=" || key === "+") s.setZoom(s.zoom * 1.2);
        else if (key === "-") s.setZoom(s.zoom / 1.2);
        else if (key === "0") s.setFit("width");
        else return;
        e.preventDefault();
        return;
      }
      if (e.altKey) return;

      const selected = s.selection
        ? s.objects[s.selection.pageId]?.find((o) => o.id === s.selection!.objectId)
        : undefined;

      switch (e.key) {
        case "Delete":
        case "Backspace":
          if (selected && s.selection) {
            s.removeObject(s.selection.pageId, selected.id);
          } else if (s.selectedPages.length > 0) {
            if (!s.deletePages(s.selectedPages))
              toast.error("O documento precisa ter pelo menos uma página");
          } else return;
          e.preventDefault();
          return;
        case "Escape":
          if (s.selection) s.select(null);
          else s.setTool("select");
          s.setSelectedPages([]);
          return;
        case "ArrowLeft":
        case "ArrowRight":
        case "ArrowUp":
        case "ArrowDown": {
          if (selected && s.selection) {
            const step = e.shiftKey ? 10 : 1;
            const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
            const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
            const patch = translate(selected, dx, dy);
            if (patch) s.updateObject(s.selection.pageId, selected.id, patch);
            e.preventDefault();
          } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            s.setCurrentPage(s.currentPage + (e.key === "ArrowLeft" ? -1 : 1), true);
            e.preventDefault();
          }
          return;
        }
        case "PageUp":
        case "PageDown":
          s.setCurrentPage(s.currentPage + (e.key === "PageUp" ? -1 : 1), true);
          e.preventDefault();
          return;
        case "?":
          useUi.getState().openDialog("shortcuts");
          return;
      }

      if (key === "i") return void chooseImage();
      if (key === "k")
        return void document.querySelector<HTMLElement>("[data-stamp-trigger]")?.click();
      if (key === "s") return useUi.getState().setSidebarTab("signatures");
      const tool = TOOL_SHORTCUTS[key];
      if (tool) s.setTool(tool);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
