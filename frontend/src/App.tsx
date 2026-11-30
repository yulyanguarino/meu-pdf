import { useEffect } from "react";
import { FileDown } from "lucide-react";
import { Toaster } from "sonner";
import { Header } from "./components/layout/Header";
import { PropertiesPanel } from "./components/layout/PropertiesPanel";
import { Sidebar } from "./components/layout/Sidebar";
import { Toolbar } from "./components/layout/Toolbar";
import { HomeScreen } from "./components/home/HomeScreen";
import { Viewer } from "./components/viewer/Viewer";
import { SettingsDialog } from "./components/dialogs/SettingsDialog";
import { ShortcutsDialog } from "./components/dialogs/ShortcutsDialog";
import { SplitDialog } from "./components/dialogs/SplitDialog";
import { TooltipProvider } from "./components/ui/Tooltip";
import { useFileDrop } from "./hooks/useFileDrop";
import { useShortcuts } from "./hooks/useShortcuts";
import { useTheme } from "./hooks/useTheme";
import { useUpdates } from "./hooks/useUpdates";
import { openFromPaths } from "./lib/actions";
import { desktop } from "./lib/platform";
import { useEditor } from "./store/editor";
import { useSettings } from "./store/settings";
import { useUi } from "./store/ui";

export default function App() {
  useTheme();
  useShortcuts();
  const dragging = useFileDrop();
  const updateStatus = useUpdates();
  const hasDoc = useEditor((s) => s.pages.length > 0);
  const fileName = useEditor((s) => s.fileName);
  const dirty = useEditor((s) => s.dirty);
  const { sidebarOpen, propertiesOpen, theme } = useSettings();
  const { dialog, openDialog, sidebarTab, setSidebarTab } = useUi();

  // Files passed by the OS ("Open with NossoPDF") or a second app instance.
  useEffect(() => {
    if (!desktop) return;
    desktop.takePendingFiles().then((paths) => openFromPaths(paths));
    return desktop.onOpenFiles((paths) => openFromPaths(paths));
  }, []);

  // Window title + leave warning.
  useEffect(() => {
    const title = fileName ? `${dirty ? "• " : ""}${fileName} — NossoPDF` : "NossoPDF";
    document.title = title;
    desktop?.setTitle(title);
  }, [fileName, dirty]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useEditor.getState().dirty && useEditor.getState().pages.length > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const close = (open: boolean) => !open && openDialog(null);

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <Header />
        {hasDoc ? (
          <>
            <Toolbar />
            <div className="flex min-h-0 flex-1">
              {sidebarOpen && <Sidebar tab={sidebarTab} onTab={setSidebarTab} />}
              <main className="min-w-0 flex-1">
                <Viewer />
              </main>
              {propertiesOpen && (
                <div className="hidden lg:block">
                  <PropertiesPanel />
                </div>
              )}
            </div>
          </>
        ) : (
          <main className="min-h-0 flex-1">
            <HomeScreen />
          </main>
        )}
      </div>

      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-3xl border-4 border-dashed border-primary bg-primary-soft/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 text-primary">
            <FileDown size={40} />
            <span className="text-lg font-semibold">
              {hasDoc ? "Solte para adicionar ao documento (mesclar)" : "Solte para abrir"}
            </span>
          </div>
        </div>
      )}

      <SplitDialog open={dialog === "split"} onOpenChange={close} />
      <SettingsDialog
        open={dialog === "settings"}
        onOpenChange={close}
        updateStatus={updateStatus}
      />
      <ShortcutsDialog open={dialog === "shortcuts"} onOpenChange={close} />
      <Toaster position="bottom-right" richColors closeButton theme={theme} />
    </TooltipProvider>
  );
}
