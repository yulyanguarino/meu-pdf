import { useEffect, useState } from "react";
import {
  Clock,
  Combine,
  FileText,
  FolderOpen,
  Scissors,
  Signature,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { openFiles, openFromPaths } from "@/lib/actions";
import { isDesktop } from "@/lib/platform";
import { useUi } from "@/store/ui";
import type { RecentFile } from "@/types";
import { LogoMark } from "../Logo";
import { Button } from "../ui/Button";

const ACTIONS: {
  icon: LucideIcon;
  title: string;
  text: string;
  color: string;
  run(): Promise<unknown>;
}[] = [
  {
    icon: FolderOpen,
    title: "Abrir e editar",
    text: "Texto, desenhos, formas, comentários",
    color: "#4f46e5",
    run: openFiles,
  },
  {
    icon: Combine,
    title: "Mesclar PDFs",
    text: "Selecione vários arquivos de uma vez",
    color: "#0891b2",
    run: openFiles,
  },
  {
    icon: Scissors,
    title: "Dividir PDF",
    text: "Por páginas ou intervalos",
    color: "#f97316",
    run: async () => (await openFiles()) && useUi.getState().openDialog("split"),
  },
  {
    icon: Signature,
    title: "Assinar",
    text: "Desenhe ou envie sua assinatura",
    color: "#16a34a",
    run: async () => (await openFiles()) && useUi.getState().setSidebarTab("signatures"),
  },
];

function formatDate(iso: string) {
  const date = new Date(iso);
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function HomeScreen() {
  const [recents, setRecents] = useState<RecentFile[]>([]);

  useEffect(() => {
    api
      .recents()
      .then(setRecents)
      .catch(() => setRecents([]));
  }, []);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-10 px-8 py-14">
        <section className="flex flex-col items-center gap-5 text-center">
          <LogoMark size={56} />
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              O que vamos fazer hoje?
            </h1>
            <p className="mt-2 text-muted">Edite, organize e assine PDFs sem sair do computador.</p>
          </div>
          <button
            type="button"
            onClick={openFiles}
            className="group mt-2 flex w-full max-w-xl flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-surface px-8 py-10 transition hover:border-primary hover:bg-primary-soft/40"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary transition group-hover:scale-105">
              <Upload size={22} />
            </span>
            <span className="text-[15px] font-medium">
              Arraste um PDF para cá ou clique para escolher
            </span>
            <span className="text-xs text-muted">
              Vários arquivos de uma vez são mesclados em um só documento
            </span>
          </button>
        </section>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {ACTIONS.map(({ icon: Icon, title, text, color, run }) => (
            <button
              key={title}
              type="button"
              onClick={() => void run()}
              className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <span
                className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                style={{ background: color }}
              >
                <Icon size={20} />
              </span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="mt-0.5 block text-xs text-muted">{text}</span>
              </span>
            </button>
          ))}
        </section>

        {isDesktop && recents.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted">
              <Clock size={15} /> Recentes
            </h2>
            <div className="overflow-hidden rounded-2xl border border-border bg-surface">
              {recents.map((r) => (
                <div
                  key={r.path}
                  className="group flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0 hover:bg-surface-2"
                >
                  <FileText size={18} className="shrink-0 text-danger" />
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => void openFromPaths([r.path])}
                  >
                    <span className="block truncate text-sm font-medium">{r.name}</span>
                    <span className="block truncate text-xs text-muted">{r.path}</span>
                  </button>
                  <span className="shrink-0 text-xs text-muted">{formatDate(r.opened_at)}</span>
                  <Button
                    size="icon-sm"
                    aria-label="Remover dos recentes"
                    className="opacity-0 group-hover:opacity-100"
                    onClick={async () => {
                      await api.removeRecent(r.path).catch(() => undefined);
                      setRecents((list) => list.filter((x) => x.path !== r.path));
                    }}
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
