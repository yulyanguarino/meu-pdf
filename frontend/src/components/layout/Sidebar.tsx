import { useState } from "react";
import { Files, MessageSquareText, Signature } from "lucide-react";
import { cn } from "@/lib/utils";
import { CommentsPanel } from "../sidebar/CommentsPanel";
import { PagesPanel } from "../sidebar/PagesPanel";
import { SignaturesPanel } from "../sidebar/SignaturesPanel";

type Tab = "pages" | "comments" | "signatures";

const TABS: { id: Tab; label: string; icon: typeof Files }[] = [
  { id: "pages", label: "Páginas", icon: Files },
  { id: "comments", label: "Comentários", icon: MessageSquareText },
  { id: "signatures", label: "Assinaturas", icon: Signature },
];

export function Sidebar({ tab, onTab }: { tab?: Tab; onTab?: (tab: Tab) => void }) {
  const [internal, setInternal] = useState<Tab>("pages");
  const active = tab ?? internal;
  const setActive = onTab ?? setInternal;

  return (
    <aside className="flex h-full w-[200px] shrink-0 flex-col border-r border-border bg-surface">
      <nav className="flex gap-0.5 border-b border-border p-1.5">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            onClick={() => setActive(id)}
            className={cn(
              "flex flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-[11px] font-medium text-muted transition",
              active === id ? "bg-primary-soft text-primary" : "hover:bg-surface-3 hover:text-fg",
            )}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </nav>
      <div className="min-h-0 flex-1">
        {active === "pages" && <PagesPanel />}
        {active === "comments" && <CommentsPanel />}
        {active === "signatures" && <SignaturesPanel />}
      </div>
    </aside>
  );
}

export type { Tab as SidebarTab };
