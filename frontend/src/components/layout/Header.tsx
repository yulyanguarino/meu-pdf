import {
  Combine,
  FolderOpen,
  Keyboard,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Scissors,
  Settings,
  Sun,
  SunMoon,
  Undo2,
  X,
} from "lucide-react";
import { closeCurrent, mergeFiles, openFiles, save, saveAs } from "@/lib/actions";
import { cn } from "@/lib/utils";
import { useEditor } from "@/store/editor";
import { useSettings, type ThemePreference } from "@/store/settings";
import { useUi } from "@/store/ui";
import { Logo } from "../Logo";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/Tooltip";

const THEME_NEXT: Record<ThemePreference, ThemePreference> = {
  system: "light",
  light: "dark",
  dark: "system",
};
const THEME_LABEL: Record<ThemePreference, string> = {
  system: "Tema: sistema",
  light: "Tema: claro",
  dark: "Tema: escuro",
};

export function Header() {
  const fileName = useEditor((s) => s.fileName);
  const dirty = useEditor((s) => s.dirty);
  const hasDoc = useEditor((s) => s.pages.length > 0);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const { theme, setTheme, sidebarOpen, propertiesOpen, toggleSidebar, toggleProperties } =
    useSettings();
  const openDialog = useUi((s) => s.openDialog);
  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : SunMoon;

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
      <Logo />
      {hasDoc && (
        <>
          <div className="mx-1 h-5 w-px bg-border" />
          <IconButton
            size="icon-sm"
            label={sidebarOpen ? "Ocultar painel lateral" : "Mostrar painel lateral"}
            onClick={toggleSidebar}
          >
            <PanelLeft />
          </IconButton>
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-medium" title={fileName ?? ""}>
              {fileName}
            </span>
            {dirty && (
              <span
                title="Alterações não salvas"
                className="h-2 w-2 shrink-0 rounded-full bg-accent"
              />
            )}
            <IconButton
              size="icon-sm"
              label="Fechar documento"
              onClick={closeCurrent}
              className="text-muted"
            >
              <X />
            </IconButton>
          </div>
        </>
      )}

      <div className="flex-1" />

      <div className="flex items-center gap-0.5">
        <IconButton label="Abrir PDF" shortcut="Ctrl+O" onClick={openFiles}>
          <FolderOpen />
        </IconButton>
        {hasDoc && (
          <>
            <IconButton label="Mesclar: adicionar PDFs ao final" onClick={mergeFiles}>
              <Combine />
            </IconButton>
            <IconButton label="Dividir PDF" onClick={() => openDialog("split")}>
              <Scissors />
            </IconButton>
            <div className="mx-1 h-5 w-px bg-border" />
            <IconButton
              label="Desfazer"
              shortcut="Ctrl+Z"
              disabled={!canUndo}
              onClick={() => useEditor.getState().undo()}
            >
              <Undo2 />
            </IconButton>
            <IconButton
              label="Refazer"
              shortcut="Ctrl+Y"
              disabled={!canRedo}
              onClick={() => useEditor.getState().redo()}
            >
              <Redo2 />
            </IconButton>
          </>
        )}
        <div className="mx-1 h-5 w-px bg-border" />
        <IconButton label={THEME_LABEL[theme]} onClick={() => setTheme(THEME_NEXT[theme])}>
          <ThemeIcon />
        </IconButton>
        <IconButton label="Atalhos de teclado" shortcut="?" onClick={() => openDialog("shortcuts")}>
          <Keyboard />
        </IconButton>
        <IconButton label="Configurações" onClick={() => openDialog("settings")}>
          <Settings />
        </IconButton>
        {hasDoc && (
          <>
            <IconButton
              label={propertiesOpen ? "Ocultar propriedades" : "Mostrar propriedades"}
              onClick={toggleProperties}
              className={cn(!propertiesOpen && "text-muted")}
            >
              <PanelRight />
            </IconButton>
            <Button variant="outline" size="sm" className="ml-1" onClick={() => void saveAs()}>
              Salvar como
            </Button>
            <Button variant="primary" size="sm" onClick={() => void save()}>
              <Save /> Salvar
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
