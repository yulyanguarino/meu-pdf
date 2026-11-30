import * as Popover from "@radix-ui/react-popover";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Hand,
  Highlighter,
  ImagePlus,
  Minus,
  MessageSquarePlus,
  MousePointer2,
  Pencil,
  Plus,
  RectangleHorizontal,
  RotateCw,
  Signature,
  Slash,
  Stamp as StampIcon,
  TextCursorInput,
  Trash2,
  Type,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { prepareImage } from "@/lib/imaging";
import { pickFiles } from "@/lib/platform";
import { errorMessage, readFileAsDataUrl, rgbCss } from "@/lib/utils";
import { useAssets } from "@/store/assets";
import { useEditor } from "@/store/editor";
import { useUi } from "@/store/ui";
import type { RGB, Tool } from "@/types";
import { Button } from "../ui/Button";
import { ColorPicker } from "../ui/ColorPicker";
import { Input } from "../ui/Field";
import { IconButton, Tooltip } from "../ui/Tooltip";

interface ToolDef {
  tool: Tool;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
}

const GROUPS: ToolDef[][] = [
  [
    { tool: "select", label: "Selecionar", icon: MousePointer2, shortcut: "V" },
    { tool: "hand", label: "Mover a página", icon: Hand, shortcut: "H" },
  ],
  [
    { tool: "text", label: "Adicionar texto", icon: Type, shortcut: "T" },
    { tool: "edit-text", label: "Editar texto existente", icon: TextCursorInput, shortcut: "E" },
    { tool: "ink", label: "Caneta", icon: Pencil, shortcut: "P" },
    { tool: "highlight", label: "Destacar texto", icon: Highlighter, shortcut: "D" },
  ],
  [
    { tool: "rect", label: "Retângulo", icon: RectangleHorizontal, shortcut: "R" },
    { tool: "ellipse", label: "Círculo / elipse", icon: Circle, shortcut: "O" },
    { tool: "line", label: "Linha", icon: Slash, shortcut: "L" },
    { tool: "arrow", label: "Seta", icon: ArrowUpRight, shortcut: "A" },
  ],
  [{ tool: "note", label: "Comentário", icon: MessageSquarePlus, shortcut: "C" }],
];

export const TOOL_SHORTCUTS: Record<string, Tool> = Object.fromEntries(
  GROUPS.flat()
    .filter((t) => t.shortcut)
    .map((t) => [t.shortcut!.toLowerCase(), t.tool]),
);

export async function chooseImage() {
  const [file] = await pickFiles("image/png,image/jpeg,image/webp,image/gif", false);
  if (!file) return;
  try {
    const dataUrl = await prepareImage(await readFileAsDataUrl(file), { maxSide: 2400 });
    useEditor.getState().setPendingImage(dataUrl);
    toast("Clique na página para inserir a imagem");
  } catch (err) {
    toast.error("Imagem inválida", { description: errorMessage(err) });
  }
}

export function Toolbar() {
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);
  const setSidebarTab = useUi((s) => s.setSidebarTab);

  return (
    <div className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-surface px-2">
      {GROUPS.map((group, gi) => (
        <div key={gi} className="flex items-center gap-0.5">
          {gi > 0 && <div className="mx-1 h-5 w-px bg-border" />}
          {group.map(({ tool: t, label, icon: Icon, shortcut }) => (
            <IconButton
              key={t}
              label={label}
              shortcut={shortcut}
              active={tool === t}
              onClick={() => setTool(t)}
            >
              <Icon />
            </IconButton>
          ))}
        </div>
      ))}
      <div className="mx-1 h-5 w-px bg-border" />
      <IconButton
        label="Inserir imagem"
        shortcut="I"
        active={tool === "image"}
        onClick={chooseImage}
      >
        <ImagePlus />
      </IconButton>
      <StampMenu />
      <IconButton
        label="Assinatura"
        shortcut="S"
        active={tool === "signature"}
        onClick={() => setSidebarTab("signatures")}
      >
        <Signature />
      </IconButton>

      <div className="flex-1" />
      <PageRotate />
      <PageNav />
      <ZoomControls />
    </div>
  );
}

function StampMenu() {
  const tool = useEditor((s) => s.tool);
  const { stamps, loaded, load, addStamp, deleteStamp } = useAssets();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [color, setColor] = useState<RGB>([0.8, 0.1, 0.1]);

  useEffect(() => {
    if (open && !loaded) void load();
  }, [open, loaded, load]);

  async function create() {
    const stamp = await addStamp(text.trim(), color);
    if (stamp) {
      setText("");
      pick(stamp);
    }
  }

  function pick(stamp: (typeof stamps)[number]) {
    useEditor.getState().setPendingStamp(stamp);
    setOpen(false);
    toast("Clique na página para aplicar o carimbo");
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tooltip content="Carimbos" shortcut="K">
        <Popover.Trigger asChild>
          <Button size="icon" aria-label="Carimbos" active={tool === "stamp"} data-stamp-trigger>
            <StampIcon />
          </Button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="z-50 w-72 rounded-xl border border-border bg-surface p-3 shadow-xl"
        >
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Carimbos
          </div>
          <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
            {stamps.map((s) => (
              <div key={s.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => pick(s)}
                  className="flex-1 rounded-lg px-2 py-1.5 text-left hover:bg-surface-3"
                >
                  <span
                    className="inline-block rounded-md border-2 px-2 py-0.5 text-xs font-bold tracking-wide"
                    style={{ color: rgbCss(s.color), borderColor: rgbCss(s.color) }}
                  >
                    {s.text.toUpperCase()}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Excluir ${s.text}`}
                  onClick={() => void deleteStamp(s.id)}
                  className="rounded p-1 text-muted opacity-0 hover:text-danger group-hover:opacity-100"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 border-t border-border pt-3">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
              Novo carimbo
            </div>
            <div className="flex gap-2">
              <Input
                value={text}
                maxLength={40}
                placeholder="Ex.: CONFERIDO"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && text.trim() && void create()}
              />
              <Button
                variant="primary"
                size="icon"
                aria-label="Criar carimbo"
                disabled={!text.trim()}
                onClick={create}
              >
                <Plus />
              </Button>
            </div>
            <div className="mt-2">
              <ColorPicker value={color} onChange={(c) => c && setColor(c)} />
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PageRotate() {
  const page = useEditor((s) => s.pages[s.currentPage]);
  if (!page) return null;
  return (
    <IconButton
      label="Girar página atual"
      onClick={() => useEditor.getState().rotatePages([page.id], 90)}
    >
      <RotateCw />
    </IconButton>
  );
}

function PageNav() {
  const current = useEditor((s) => s.currentPage);
  const total = useEditor((s) => s.pages.length);
  const setCurrentPage = useEditor((s) => s.setCurrentPage);
  const [value, setValue] = useState(String(current + 1));

  useEffect(() => setValue(String(current + 1)), [current]);

  return (
    <div className="flex items-center gap-0.5">
      <IconButton
        size="icon-sm"
        label="Página anterior"
        disabled={current === 0}
        onClick={() => setCurrentPage(current - 1, true)}
      >
        <ChevronLeft />
      </IconButton>
      <input
        aria-label="Página atual"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") setCurrentPage(Number(value) - 1, true);
          e.stopPropagation();
        }}
        onBlur={() => setValue(String(current + 1))}
        className="h-7 w-10 rounded-md border border-border bg-surface text-center text-sm tabular-nums focus:border-primary focus:outline-none"
      />
      <span className="px-1 text-sm text-muted tabular-nums">/ {total}</span>
      <IconButton
        size="icon-sm"
        label="Próxima página"
        disabled={current >= total - 1}
        onClick={() => setCurrentPage(current + 1, true)}
      >
        <ChevronRight />
      </IconButton>
    </div>
  );
}

function ZoomControls() {
  const zoom = useEditor((s) => s.zoom);
  const fit = useEditor((s) => s.fit);
  const { setZoom, setFit } = useEditor.getState();
  return (
    <div className="ml-2 flex items-center gap-0.5">
      <IconButton
        size="icon-sm"
        label="Diminuir zoom"
        shortcut="Ctrl -"
        onClick={() => setZoom(zoom / 1.2)}
      >
        <Minus />
      </IconButton>
      <span className="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
      <IconButton
        size="icon-sm"
        label="Aumentar zoom"
        shortcut="Ctrl +"
        onClick={() => setZoom(zoom * 1.2)}
      >
        <Plus />
      </IconButton>
      <Button
        size="sm"
        variant="ghost"
        active={fit === "width"}
        onClick={() => setFit("width")}
        className="px-2 text-xs"
      >
        Largura
      </Button>
      <Button
        size="sm"
        variant="ghost"
        active={fit === "page"}
        onClick={() => setFit("page")}
        className="px-2 text-xs"
      >
        Página
      </Button>
    </div>
  );
}
