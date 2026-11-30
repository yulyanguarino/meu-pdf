import { Dialog } from "../ui/Dialog";

const SHORTCUTS: [string, string][] = [
  ["Ctrl + O", "Abrir PDF"],
  ["Ctrl + S", "Salvar"],
  ["Ctrl + Shift + S", "Salvar como"],
  ["Ctrl + Z / Ctrl + Y", "Desfazer / refazer"],
  ["Ctrl + + / Ctrl + -", "Zoom"],
  ["Ctrl + 0", "Ajustar à largura"],
  ["Ctrl + roda do mouse", "Zoom"],
  ["← → / PageUp PageDown", "Página anterior / próxima"],
  ["Delete", "Excluir item selecionado"],
  ["Esc", "Voltar para Selecionar"],
  ["V · H", "Selecionar · Mover a página"],
  ["T · E", "Adicionar texto · Editar texto"],
  ["P · D", "Caneta · Destacar"],
  ["R · O · L · A", "Retângulo · Círculo · Linha · Seta"],
  ["C · I · K · S", "Comentário · Imagem · Carimbo · Assinatura"],
];

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Atalhos de teclado">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={keys} className="contents">
            <dt>
              <kbd className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 font-sans text-xs">
                {keys}
              </kbd>
            </dt>
            <dd className="text-muted">{label}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
