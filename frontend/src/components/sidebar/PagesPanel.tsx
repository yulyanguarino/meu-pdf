import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Copy, FilePlus2, PenLine, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { memo } from "react";
import { cn } from "@/lib/utils";
import { totalRotation, useEditor } from "@/store/editor";
import type { PageItem } from "@/types";
import { IconButton } from "../ui/Tooltip";
import { Thumbnail } from "./Thumbnail";

export function PagesPanel() {
  const pages = useEditor((s) => s.pages);
  const currentPage = useEditor((s) => s.currentPage);
  const selectedPages = useEditor((s) => s.selectedPages);
  const objects = useEditor((s) => s.objects);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const targets =
    selectedPages.length > 0 ? selectedPages : pages[currentPage] ? [pages[currentPage].id] : [];

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = pages.findIndex((p) => p.id === active.id);
    const to = pages.findIndex((p) => p.id === over.id);
    const s = useEditor.getState();
    s.movePage(from, to);
    s.setCurrentPage(to);
  }

  function onSelect(e: React.MouseEvent, index: number, id: string) {
    const s = useEditor.getState();
    if (e.ctrlKey || e.metaKey) {
      const set = new Set(selectedPages.length ? selectedPages : [pages[currentPage]?.id]);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      s.setSelectedPages([...set].filter(Boolean));
    } else if (e.shiftKey) {
      const [a, b] = [Math.min(currentPage, index), Math.max(currentPage, index)];
      s.setSelectedPages(pages.slice(a, b + 1).map((p) => p.id));
      return;
    } else {
      s.setSelectedPages([]);
    }
    s.setCurrentPage(index, true);
  }

  function remove() {
    if (!useEditor.getState().deletePages(targets))
      toast.error("O documento precisa ter pelo menos uma página");
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-2 pb-1.5 pt-1">
        <div className="flex justify-between">
          <IconButton
            size="icon-sm"
            label="Girar à esquerda"
            onClick={() => useEditor.getState().rotatePages(targets, -90)}
          >
            <RotateCcw />
          </IconButton>
          <IconButton
            size="icon-sm"
            label="Girar à direita"
            onClick={() => useEditor.getState().rotatePages(targets, 90)}
          >
            <RotateCw />
          </IconButton>
          <IconButton
            size="icon-sm"
            label="Duplicar"
            onClick={() => useEditor.getState().duplicatePages(targets)}
          >
            <Copy />
          </IconButton>
          <IconButton
            size="icon-sm"
            label="Página em branco depois desta"
            onClick={() => useEditor.getState().insertBlankPage(currentPage + 1)}
          >
            <FilePlus2 />
          </IconButton>
          <IconButton
            size="icon-sm"
            label="Excluir"
            shortcut="Del"
            onClick={remove}
            className="hover:text-danger"
          >
            <Trash2 />
          </IconButton>
        </div>
        <div className="mt-0.5 text-center text-[11px] text-muted">
          {targets.length > 1
            ? `${targets.length} selecionadas · Ctrl/Shift + clique`
            : `${pages.length} página(s) · arraste para reordenar`}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={pages.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col items-center gap-3">
              {pages.map((page, i) => (
                <SortableThumb
                  key={page.id}
                  page={page}
                  index={i}
                  current={i === currentPage}
                  selected={selectedPages.includes(page.id)}
                  edits={objects[page.id]?.length ?? 0}
                  onSelect={onSelect}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>
    </div>
  );
}

const SortableThumb = memo(function SortableThumb({
  page,
  index,
  current,
  selected,
  edits,
  onSelect,
}: {
  page: PageItem;
  index: number;
  current: boolean;
  selected: boolean;
  edits: number;
  onSelect(e: React.MouseEvent, index: number, id: string): void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: page.id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex flex-col items-center gap-1", isDragging && "z-10 opacity-80")}
      {...attributes}
      {...listeners}
      onClick={(e) => onSelect(e, index, page.id)}
    >
      <div
        className={cn(
          "relative rounded-md p-1 ring-2 ring-transparent transition",
          current && "ring-primary",
          selected && "bg-primary-soft ring-primary/60",
          !current && !selected && "hover:ring-border",
          isDragging && "shadow-xl",
        )}
      >
        <div className="overflow-hidden rounded-sm shadow-sm ring-1 ring-black/10">
          <Thumbnail page={page} rotation={totalRotation(page)} />
        </div>
        {edits > 0 && (
          <span
            title={`${edits} edição(ões)`}
            className="absolute right-2 top-2 flex h-5 items-center gap-0.5 rounded-full bg-accent px-1.5 text-[10px] font-semibold text-white shadow"
          >
            <PenLine size={10} />
            {edits}
          </span>
        )}
      </div>
      <span
        className={cn(
          "text-xs tabular-nums",
          current ? "font-semibold text-primary" : "text-muted",
        )}
      >
        {index + 1}
      </span>
    </div>
  );
});
