import { useEffect, useState } from "react";
import { toast } from "sonner";
import { desktop, type UpdateStatus } from "@/lib/platform";
import { useEditor } from "@/store/editor";

/** Restarts into the downloaded update, asking first if there are unsaved changes. */
export function installUpdate() {
  const { dirty, pages } = useEditor.getState();
  if (dirty && pages.length > 0) {
    const ok = window.confirm(
      "Há alterações não salvas. Salve o documento antes de atualizar.\n\nAtualizar mesmo assim e perder as alterações?",
    );
    if (!ok) return;
    // Clear the flag so the "unsaved changes" prompt doesn't block the restart.
    useEditor.setState({ dirty: false });
  }
  desktop?.installUpdate();
}

/** Tracks the auto-updater and shows a notice when a new version is ready. */
export function useUpdates() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);

  useEffect(() => {
    if (!desktop) return;
    desktop.getUpdateStatus().then(setStatus);
    let notified: string | null = null;
    return desktop.onUpdateStatus((next) => {
      setStatus(next);
      if (next.state === "ready" && next.version && notified !== next.version) {
        notified = next.version;
        toast.success(`Nova versão ${next.version} pronta`, {
          description:
            "Reinicie para atualizar. Se preferir, ela será instalada quando você fechar o NossoPDF.",
          duration: Infinity,
          action: { label: "Reiniciar agora", onClick: installUpdate },
        });
      }
    });
  }, []);

  return status;
}
