import { useMemo, useState } from "react";
import { splitDocument } from "@/lib/actions";
import { isDesktop } from "@/lib/platform";
import { chunks, everyPage, parseRanges } from "@/lib/ranges";
import { useEditor } from "@/store/editor";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input, Label, Segmented } from "../ui/Field";

type Mode = "ranges" | "every" | "chunks";

export function SplitDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const pageCount = useEditor((s) => s.pages.length);
  const [mode, setMode] = useState<Mode>("ranges");
  const [ranges, setRanges] = useState("");
  const [size, setSize] = useState(2);
  const [busy, setBusy] = useState(false);

  const result = useMemo((): { ranges: [number, number][] } | { error: string } => {
    try {
      if (mode === "every") return { ranges: everyPage(pageCount) };
      if (mode === "chunks") return { ranges: chunks(pageCount, size) };
      return { ranges: parseRanges(ranges, pageCount) };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }, [mode, ranges, size, pageCount]);

  async function run() {
    if (!("ranges" in result)) return;
    setBusy(true);
    const ok = await splitDocument(result.ranges);
    setBusy(false);
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Dividir PDF"
      description={`O documento atual tem ${pageCount} página(s). As edições feitas também vão para os arquivos gerados.`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={!("ranges" in result) || busy} onClick={run}>
            {busy ? "Gerando…" : isDesktop ? "Escolher pasta e dividir" : "Dividir e baixar (.zip)"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: "ranges", label: "Intervalos" },
            { value: "every", label: "Cada página" },
            { value: "chunks", label: "A cada N páginas" },
          ]}
        />
        {mode === "ranges" && (
          <div>
            <Label hint="Um arquivo por intervalo">Páginas</Label>
            <Input
              value={ranges}
              placeholder="Ex.: 1-3, 5, 8-10"
              onChange={(e) => setRanges(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && run()}
            />
          </div>
        )}
        {mode === "chunks" && (
          <div>
            <Label>Páginas por arquivo</Label>
            <Input
              type="number"
              min={1}
              max={pageCount}
              value={size}
              onChange={(e) => setSize(Math.max(1, Number(e.target.value) || 1))}
              className="w-28"
            />
          </div>
        )}
        <div className="rounded-xl bg-surface-2 p-3 text-sm">
          {"error" in result ? (
            <span className="text-danger">
              {mode === "ranges" && !ranges.trim() ? "Informe os intervalos." : result.error}
            </span>
          ) : (
            <>
              <span className="font-medium">{result.ranges.length} arquivo(s):</span>{" "}
              <span className="text-muted">
                {result.ranges
                  .slice(0, 12)
                  .map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}–${b + 1}`))
                  .join(", ")}
                {result.ranges.length > 12 && "…"}
              </span>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
