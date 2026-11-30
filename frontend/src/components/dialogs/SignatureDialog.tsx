import { useEffect, useRef, useState } from "react";
import { Eraser, ImageUp, PenLine } from "lucide-react";
import { toast } from "sonner";
import { prepareImage, trimCanvas } from "@/lib/imaging";
import { pickFiles } from "@/lib/platform";
import { cn, errorMessage, readFileAsDataUrl } from "@/lib/utils";
import { useAssets } from "@/store/assets";
import { useEditor } from "@/store/editor";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input, Label, Segmented } from "../ui/Field";

const INKS = [
  { color: "#111827", label: "Preto" },
  { color: "#1d4ed8", label: "Azul" },
];

type Mode = "draw" | "image";

export function SignatureDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const [mode, setMode] = useState<Mode>("draw");
  const [ink, setInk] = useState(INKS[0].color);
  const [hasDrawing, setHasDrawing] = useState(false);
  const [imageRaw, setImageRaw] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [removeWhite, setRemoveWhite] = useState(true);
  const [save, setSave] = useState(true);
  const [name, setName] = useState("Minha assinatura");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<{ points: [number, number][]; color: string }[]>([]);
  const drawing = useRef(false);

  useEffect(() => {
    if (!open) return;
    strokes.current = [];
    setHasDrawing(false);
    setImageRaw(null);
    setImagePreview(null);
    requestAnimationFrame(redraw);
  }, [open]);

  useEffect(() => {
    if (!imageRaw) return;
    prepareImage(imageRaw, { removeWhite })
      .then(setImagePreview)
      .catch((err) => toast.error("Imagem inválida", { description: errorMessage(err) }));
  }, [imageRaw, removeWhite]);

  function redraw() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 5;
    for (const { points, color } of strokes.current) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length - 1; i++) {
        const [x, y] = points[i];
        const [nx, ny] = points[i + 1];
        ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last[0], last[1]);
      ctx.stroke();
    }
  }

  function point(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.currentTarget.width / rect.width;
    return [(e.clientX - rect.left) * sx, (e.clientY - rect.top) * sx];
  }

  async function chooseImage() {
    const [file] = await pickFiles("image/png,image/jpeg,image/webp", false);
    if (file) setImageRaw(await readFileAsDataUrl(file));
  }

  async function confirm() {
    let dataUrl: string;
    if (mode === "draw") {
      const canvas = canvasRef.current;
      const trimmed = canvas ? trimCanvas(canvas) : null;
      if (!trimmed) return toast.error("Desenhe a assinatura primeiro");
      dataUrl = trimmed.toDataURL("image/png");
    } else {
      if (!imagePreview) return toast.error("Escolha uma imagem primeiro");
      dataUrl = imagePreview;
    }
    if (save) await useAssets.getState().addSignature(name.trim() || "Assinatura", dataUrl);
    useEditor.getState().setPendingSignature(dataUrl);
    onOpenChange(false);
    toast("Clique na página para posicionar a assinatura");
  }

  const ready = mode === "draw" ? hasDrawing : Boolean(imagePreview);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Nova assinatura"
      description="Desenhe com o mouse ou envie uma foto da sua assinatura."
      className="w-[min(640px,94vw)]"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={!ready} onClick={confirm}>
            Usar assinatura
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            {
              value: "draw",
              label: (
                <span className="flex items-center gap-1.5">
                  <PenLine size={14} /> Desenhar
                </span>
              ),
            },
            {
              value: "image",
              label: (
                <span className="flex items-center gap-1.5">
                  <ImageUp size={14} /> Imagem
                </span>
              ),
            },
          ]}
        />

        {mode === "draw" ? (
          <div>
            <div className="relative overflow-hidden rounded-xl border border-border bg-white">
              <canvas
                ref={canvasRef}
                width={1200}
                height={400}
                className="block h-[200px] w-full cursor-crosshair touch-none"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drawing.current = true;
                  strokes.current.push({ points: [point(e)], color: ink });
                  setHasDrawing(true);
                }}
                onPointerMove={(e) => {
                  if (!drawing.current) return;
                  strokes.current[strokes.current.length - 1].points.push(point(e));
                  redraw();
                }}
                onPointerUp={() => {
                  drawing.current = false;
                  redraw();
                }}
              />
              <div className="pointer-events-none absolute inset-x-10 bottom-12 border-b border-dashed border-gray-300" />
              {!hasDrawing && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-gray-400">
                  Assine aqui
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {INKS.map((i) => (
                  <button
                    key={i.color}
                    type="button"
                    title={i.label}
                    onClick={() => setInk(i.color)}
                    className={cn(
                      "h-6 w-6 rounded-full",
                      ink === i.color && "ring-2 ring-primary ring-offset-2 ring-offset-surface",
                    )}
                    style={{ background: i.color }}
                  />
                ))}
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  strokes.current = [];
                  setHasDrawing(false);
                  redraw();
                }}
              >
                <Eraser /> Limpar
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={chooseImage}
              className="checker flex h-[200px] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-border"
            >
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Pré-visualização"
                  className="max-h-[180px] max-w-[90%] object-contain"
                />
              ) : (
                <span className="flex flex-col items-center gap-2 text-sm text-muted">
                  <ImageUp />
                  Clique para escolher PNG ou JPG
                </span>
              )}
            </button>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={removeWhite}
                onChange={(e) => setRemoveWhite(e.target.checked)}
              />
              Remover fundo branco
            </label>
          </div>
        )}

        <div className="rounded-xl bg-surface-2 p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
            Salvar nas minhas assinaturas
          </label>
          {save && (
            <div className="mt-2">
              <Label>Nome</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
