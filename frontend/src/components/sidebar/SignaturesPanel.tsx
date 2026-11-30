import { useEffect, useState } from "react";
import { Plus, Signature as SignatureIcon, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAssets } from "@/store/assets";
import { useEditor } from "@/store/editor";
import { Button } from "../ui/Button";
import { SignatureDialog } from "../dialogs/SignatureDialog";

export function SignaturesPanel() {
  const { signatures, loaded, load, deleteSignature } = useAssets();
  const pending = useEditor((s) => s.pendingSignature);
  const tool = useEditor((s) => s.tool);
  const [dialog, setDialog] = useState(false);

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-2">
        <Button variant="primary" size="sm" className="w-full" onClick={() => setDialog(true)}>
          <Plus /> Nova assinatura
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {signatures.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted">
            <SignatureIcon className="opacity-50" />
            Suas assinaturas salvas aparecem aqui.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {signatures.map((sig) => {
              const active = tool === "signature" && pending === sig.data_url;
              return (
                <div
                  key={sig.id}
                  className={cn(
                    "group relative rounded-xl border border-border bg-white p-2 transition hover:border-primary",
                    active && "border-primary ring-2 ring-primary/30",
                  )}
                >
                  <button
                    type="button"
                    title="Clique e depois clique na página para inserir"
                    className="flex h-16 w-full items-center justify-center"
                    onClick={() => useEditor.getState().setPendingSignature(sig.data_url)}
                  >
                    <img
                      src={sig.data_url}
                      alt={sig.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </button>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="truncate text-xs text-gray-500">{sig.name}</span>
                    <button
                      type="button"
                      aria-label="Excluir assinatura"
                      onClick={() => {
                        if (window.confirm(`Excluir "${sig.name}"?`)) void deleteSignature(sig.id);
                      }}
                      className="rounded p-1 text-gray-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {tool === "signature" && pending && (
          <p className="mt-3 rounded-lg bg-primary-soft p-2.5 text-xs text-primary">
            Clique na página onde a assinatura deve ficar. Depois arraste para ajustar.
          </p>
        )}
      </div>
      <SignatureDialog open={dialog} onOpenChange={setDialog} />
    </div>
  );
}
