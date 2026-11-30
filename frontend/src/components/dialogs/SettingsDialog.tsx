import { useSettings, type ThemePreference } from "@/store/settings";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input, Label, Segmented } from "../ui/Field";

export function SettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const { theme, setTheme, authorName, setAuthorName } = useSettings();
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
      </div>
    </Dialog>
  );
}
