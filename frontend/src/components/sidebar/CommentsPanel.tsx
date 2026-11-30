import { MessageSquareText, Highlighter } from "lucide-react";
import { useEditor } from "@/store/editor";
import type { HighlightObj, NoteObj } from "@/types";
import { rgbCss } from "@/lib/utils";

/** Lists comments and highlights in the document. */
export function CommentsPanel() {
  const pages = useEditor((s) => s.pages);
  const objects = useEditor((s) => s.objects);

  const items = pages.flatMap((page, index) =>
    (objects[page.id] ?? [])
      .filter((o): o is NoteObj | HighlightObj => o.type === "note" || o.type === "highlight")
      .map((obj) => ({ obj, page, index })),
  );

  if (items.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm text-muted">
        <MessageSquareText className="opacity-50" />
        Nenhum comentário ainda. Use as ferramentas Comentário ou Destacar na barra superior.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-2">
      {items.map(({ obj, page, index }) => (
        <button
          key={obj.id}
          type="button"
          onClick={() => {
            const s = useEditor.getState();
            s.setTool("select");
            s.setCurrentPage(index, true);
            s.select({ pageId: page.id, objectId: obj.id });
            if (obj.type === "note") s.setEditing(obj.id);
          }}
          className="mb-1 flex w-full gap-2.5 rounded-lg p-2.5 text-left hover:bg-surface-3"
        >
          <span
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
            style={{ background: rgbCss(obj.color, 0.85) }}
          >
            {obj.type === "note" ? <MessageSquareText size={13} /> : <Highlighter size={13} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex justify-between text-xs text-muted">
              <span className="font-medium text-fg">
                {obj.type === "note" ? obj.author || "Comentário" : "Destaque"}
              </span>
              <span>pág. {index + 1}</span>
            </span>
            {obj.type === "note" && (
              <span className="mt-0.5 line-clamp-3 block text-[13px]">{obj.text}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
