import { useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2, RefreshCw } from "lucide-react";
import { installUpdate } from "@/hooks/useUpdates";
import { desktop, type UpdateStatus } from "@/lib/platform";
import { useSettings, type ThemePreference } from "@/store/settings";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input, Label, Segmented } from "../ui/Field";

export function SettingsDialog({
  open,
  onOpenChange,
  updateStatus,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  updateStatus: UpdateStatus | null;
}) {
  const { theme, setTheme, authorName, setAuthorName } = useSettings();
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    if (open) desktop?.getVersion().then(setVersion);
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Configurações"
      footer={
        <Button variant="primary" onClick={() => onOpenChange(false)}>
          Concluir
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <Label hint="Aparece nos comentários">Seu nome</Label>
          <Input
            value={authorName}
            maxLength={60}
            placeholder="Ex.: Maria Souza"
            onChange={(e) => setAuthorName(e.target.value)}
          />
        </div>
        <div>
          <Label>Tema</Label>
          <Segmented<ThemePreference>
            value={theme}
            onChange={setTheme}
            options={[
              { value: "light", label: "Claro" },
              { value: "dark", label: "Escuro" },
              { value: "system", label: "Sistema" },
            ]}
          />
        </div>
        {desktop && (
          <div>
            <Label hint={version ? `Versão instalada: ${version}` : undefined}>Atualizações</Label>
            <UpdateRow status={updateStatus} />
          </div>
        )}
      </div>
    </Dialog>
  );
}

function UpdateRow({ status }: { status: UpdateStatus | null }) {
  const state = status?.state ?? "idle";
  const check = () => void desktop?.checkForUpdates();

  let text: React.ReactNode = "As atualizações são verificadas automaticamente.";
  let icon: React.ReactNode = null;
  let action: React.ReactNode = (
    <Button size="sm" variant="outline" onClick={check}>
      <RefreshCw /> Verificar
    </Button>
  );

  if (state === "checking") {
    icon = <Loader2 size={16} className="animate-spin" />;
    text = "Verificando…";
    action = null;
  } else if (state === "up-to-date") {
    icon = <CheckCircle2 size={16} className="text-success" />;
    text = "Você está na versão mais recente.";
  } else if (state === "downloading") {
    icon = <Download size={16} className="text-primary" />;
    text = `Baixando a versão ${status?.version ?? ""}… ${status?.percent ?? 0}%`;
    action = null;
  } else if (state === "ready") {
    icon = <CheckCircle2 size={16} className="text-success" />;
    text = `Versão ${status?.version} pronta para instalar.`;
    action = (
      <Button size="sm" variant="primary" onClick={installUpdate}>
        Reiniciar e atualizar
      </Button>
    );
  } else if (state === "error") {
    text = "Não foi possível verificar agora (sem internet?). Tentaremos de novo mais tarde.";
  } else if (state === "disabled") {
    text = "Atualizações automáticas só funcionam na versão instalada.";
    action = null;
  }

  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3 text-sm">
      {icon}
      <span className="flex-1">{text}</span>
      {action}
    </div>
  );
}
