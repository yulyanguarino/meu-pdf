import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Italic,
  RotateCw,
  Trash2,
  Undo,
} from "lucide-react";
import type { ReactNode } from "react";
import { addRotation, uid } from "@/lib/utils";
import { useEditor, type ToolOptions } from "@/store/editor";
import type { EditObject, FontFamily, RGB, Tool } from "@/types";
import { Button } from "../ui/Button";
import { ColorPicker } from "../ui/ColorPicker";
import { Input, Label, Segmented } from "../ui/Field";
import { translate } from "../viewer/objects";

const TOOL_TITLES: Partial<Record<Tool, string>> = {
  select: "Selecionar",
  hand: "Mover a página",
  text: "Texto",
  "edit-text": "Editar texto",
  ink: "Caneta",
  highlight: "Destaque",
  rect: "Retângulo",
  ellipse: "Círculo",
  line: "Linha",
  arrow: "Seta",
  note: "Comentário",
  stamp: "Carimbo",
  image: "Imagem",
  signature: "Assinatura",
};

const OBJECT_TITLES: Record<EditObject["type"], string> = {
  text: "Texto",
  image: "Imagem",
  signature: "Assinatura",
  stamp: "Carimbo",
  ink: "Desenho",
  rect: "Retângulo",
  ellipse: "Círculo",
  line: "Linha",
  arrow: "Seta",
  highlight: "Destaque",
  note: "Comentário",
  text_edit: "Texto editado",
};

const HINTS: Partial<Record<Tool, string>> = {
  select:
    "Clique em um item para selecioná-lo. Arraste para mover e use os cantos para redimensionar. Clique duas vezes em um texto para editá-lo.",
  hand: "Arraste para navegar pelo documento.",
  text: "Clique na página para criar uma caixa de texto.",
  "edit-text":
    "Os trechos de texto do PDF ficam marcados. Clique em um deles para alterá-lo. Funciona melhor em PDFs gerados digitalmente; em documentos escaneados use OCR (em breve).",
  ink: "Desenhe livremente sobre a página.",
  highlight: "Selecione um trecho de texto com o mouse para destacá-lo.",
  rect: "Arraste para desenhar. Clique para criar no tamanho padrão.",
  ellipse: "Arraste para desenhar. Segure Shift ao redimensionar para manter a proporção.",
  line: "Arraste para desenhar a linha.",
  arrow: "Arraste para desenhar a seta.",
  note: "Clique na página para deixar um comentário.",
  stamp: "Clique na página para aplicar o carimbo.",
  image: "Clique na página para posicionar a imagem.",
  signature: "Clique na página para posicionar a assinatura.",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-border px-4 py-3.5">
      <Label>{title}</Label>
      {children}
    </div>
  );
}

function Slider({
  value,
  min,
  max,
  step,
  onStart,
  onChange,
  format,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onStart?(): void;
  onChange(v: number): void;
  format(v: number): string;
}) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onStart}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 accent-[var(--primary)]"
      />
      <span className="w-12 text-right text-xs tabular-nums text-muted">{format(value)}</span>
    </div>
  );
}

function FontControls({
  family,
  size,
  bold,
  italic,
  onChange,
  onStart,
}: {
  family: FontFamily;
  size: number;
  bold: boolean;
  italic: boolean;
  onChange(patch: {
    font_family?: FontFamily;
    font_size?: number;
    bold?: boolean;
    italic?: boolean;
  }): void;
  onStart?(): void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Segmented<FontFamily>
        value={family}
        onChange={(font_family) => onChange({ font_family })}
        options={[
          { value: "sans", label: <span style={{ fontFamily: "Arial" }}>Sans</span> },
          { value: "serif", label: <span style={{ fontFamily: "Times New Roman" }}>Serif</span> },
          { value: "mono", label: <span style={{ fontFamily: "Courier New" }}>Mono</span> },
        ]}
      />
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={4}
          max={144}
          value={Math.round(size * 10) / 10}
          onFocus={onStart}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (v >= 4 && v <= 144) onChange({ font_size: v });
          }}
          className="h-8 w-20"
        />
        <span className="text-xs text-muted">pt</span>
        <div className="flex-1" />
        <Button
          size="icon-sm"
          active={bold}
          aria-label="Negrito"
          onClick={() => onChange({ bold: !bold })}
        >
          <Bold />
        </Button>
        <Button
          size="icon-sm"
          active={italic}
          aria-label="Itálico"
          onClick={() => onChange({ italic: !italic })}
        >
          <Italic />
        </Button>
      </div>
    </div>
  );
}

/** Style controls shared by tool defaults and selected objects. */
function StrokeControls({
  color,
  width,
  opacity,
  fill,
  showFill,
  onChange,
  onStart,
}: {
  color: RGB;
  width: number;
  opacity: number;
  fill?: RGB | null;
  showFill?: boolean;
  onChange(
    patch: { color?: RGB; width?: number; opacity?: number; fill?: RGB | null },
    record?: boolean,
  ): void;
  onStart(): void;
}) {
  return (
    <>
      <Section title="Cor">
        <ColorPicker value={color} onChange={(c) => c && onChange({ color: c })} />
      </Section>
      {showFill && (
        <Section title="Preenchimento">
          <ColorPicker allowNone value={fill ?? null} onChange={(fill) => onChange({ fill })} />
        </Section>
      )}
      <Section title="Espessura">
        <Slider
          value={width}
          min={0.5}
          max={20}
          step={0.5}
          onStart={onStart}
          onChange={(w) => onChange({ width: w }, false)}
          format={(v) => `${v} pt`}
        />
      </Section>
      <Section title="Opacidade">
        <Slider
          value={opacity}
          min={0.1}
          max={1}
          step={0.05}
          onStart={onStart}
          onChange={(o) => onChange({ opacity: o }, false)}
          format={(v) => `${Math.round(v * 100)}%`}
        />
      </Section>
    </>
  );
}

export function PropertiesPanel() {
  const tool = useEditor((s) => s.tool);
  const selection = useEditor((s) => s.selection);
  const obj = useEditor((s) =>
    s.selection
      ? s.objects[s.selection.pageId]?.find((o) => o.id === s.selection!.objectId)
      : undefined,
  );
  const options = useEditor((s) => s.options);

  return (
    <aside className="flex h-full w-[248px] shrink-0 flex-col overflow-y-auto border-l border-border bg-surface">
      <div className="border-b border-border px-4 py-3">
        <h2 className="font-display text-sm font-semibold">
          {obj ? OBJECT_TITLES[obj.type] : (TOOL_TITLES[tool] ?? "Propriedades")}
        </h2>
        {!obj && HINTS[tool] && (
          <p className="mt-1 text-xs leading-relaxed text-muted">{HINTS[tool]}</p>
        )}
      </div>
      {obj && selection ? (
        <ObjectProperties obj={obj} pageId={selection.pageId} />
      ) : (
        <ToolProperties tool={tool} options={options} />
      )}
    </aside>
  );
}

function ToolProperties({ tool, options }: { tool: Tool; options: ToolOptions }) {
  const setOptions = useEditor((s) => s.setOptions);
  const noop = () => undefined;
  switch (tool) {
    case "text":
      return (
        <>
          <Section title="Fonte">
            <FontControls
              family={options.fontFamily}
              size={options.fontSize}
              bold={false}
              italic={false}
              onChange={(p) =>
                setOptions({
                  ...(p.font_family && { fontFamily: p.font_family }),
                  ...(p.font_size && { fontSize: p.font_size }),
                })
              }
            />
          </Section>
          <Section title="Cor">
            <ColorPicker value={options.color} onChange={(c) => c && setOptions({ color: c })} />
          </Section>
        </>
      );
    case "highlight":
      return (
        <Section title="Cor do destaque">
          <ColorPicker
            value={options.highlightColor}
            onChange={(c) => c && setOptions({ highlightColor: c })}
          />
        </Section>
      );
    case "ink":
    case "rect":
    case "ellipse":
    case "line":
    case "arrow":
      return (
        <StrokeControls
          color={options.color}
          width={options.strokeWidth}
          opacity={options.opacity}
          fill={options.fill}
          showFill={tool === "rect" || tool === "ellipse"}
          onStart={noop}
          onChange={(p) =>
            setOptions({
              ...(p.color && { color: p.color }),
              ...(p.width !== undefined && { strokeWidth: p.width }),
              ...(p.opacity !== undefined && { opacity: p.opacity }),
              ...(p.fill !== undefined && { fill: p.fill }),
            })
          }
        />
      );
    default:
      return null;
  }
}

function ObjectProperties({ obj, pageId }: { obj: EditObject; pageId: string }) {
  const s = useEditor.getState;
  const patch = (p: Partial<EditObject>, record = true) =>
    s().updateObject(pageId, obj.id, p, record);
  const checkpoint = () => s().checkpoint();

  const actions = (
    <div className="mt-auto flex gap-2 p-4">
      {obj.type !== "text_edit" && obj.type !== "highlight" && (
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => {
            const moved = translate(obj, 12, 12);
            s().addObject(pageId, { ...structuredClone(obj), ...moved, id: uid() } as EditObject);
          }}
        >
          <Copy /> Duplicar
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        className="flex-1 text-danger hover:bg-danger-soft"
        onClick={() => s().removeObject(pageId, obj.id)}
      >
        {obj.type === "text_edit" ? <Undo /> : <Trash2 />}
        {obj.type === "text_edit" ? "Restaurar" : "Excluir"}
      </Button>
    </div>
  );

  let body: ReactNode = null;
  switch (obj.type) {
    case "text":
      body = (
        <>
          <Section title="Fonte">
            <FontControls
              family={obj.font_family}
              size={obj.font_size}
              bold={obj.bold}
              italic={obj.italic}
              onChange={(p) => {
                patch(p);
                if (p.font_family) s().setOptions({ fontFamily: p.font_family });
                if (p.font_size) s().setOptions({ fontSize: p.font_size });
              }}
            />
          </Section>
          <Section title="Alinhamento">
            <Segmented
              value={obj.align}
              onChange={(align) => patch({ align })}
              options={[
                { value: "left", label: <AlignLeft size={15} />, title: "Esquerda" },
                { value: "center", label: <AlignCenter size={15} />, title: "Centro" },
                { value: "right", label: <AlignRight size={15} />, title: "Direita" },
              ]}
            />
          </Section>
          <Section title="Cor">
            <ColorPicker
              value={obj.color}
              onChange={(c) => c && (patch({ color: c }), s().setOptions({ color: c }))}
            />
          </Section>
          <div className="px-4 pt-3">
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => s().setEditing(obj.id)}
            >
              Editar texto
            </Button>
          </div>
        </>
      );
      break;
    case "text_edit":
      body = (
        <>
          <Section title="Texto original">
            <p className="rounded-md bg-surface-2 p-2 text-xs text-muted line-through">
              {obj.original}
            </p>
          </Section>
          <Section title="Fonte">
            <FontControls
              family={obj.font_family}
              size={obj.font_size}
              bold={obj.bold}
              italic={obj.italic}
              onChange={(p) => patch(p)}
            />
          </Section>
          <Section title="Cor">
            <ColorPicker value={obj.color} onChange={(c) => c && patch({ color: c })} />
          </Section>
        </>
      );
      break;
    case "rect":
    case "ellipse":
    case "line":
    case "arrow":
    case "ink":
      body = (
        <>
          {(obj.type === "line" || obj.type === "arrow") && (
            <Section title="Tipo">
              <Segmented
                value={obj.type}
                onChange={(type) => patch({ type } as Partial<EditObject>)}
                options={[
                  { value: "line", label: "Linha" },
                  { value: "arrow", label: "Seta" },
                ]}
              />
            </Section>
          )}
          <StrokeControls
            color={obj.type === "ink" ? obj.color : obj.stroke}
            width={obj.width}
            opacity={obj.opacity}
            fill={obj.type === "rect" || obj.type === "ellipse" ? obj.fill : undefined}
            showFill={obj.type === "rect" || obj.type === "ellipse"}
            onStart={checkpoint}
            onChange={(p, record = true) => {
              const next: Record<string, unknown> = {};
              if (p.color) next[obj.type === "ink" ? "color" : "stroke"] = p.color;
              if (p.width !== undefined) next.width = p.width;
              if (p.opacity !== undefined) next.opacity = p.opacity;
              if (p.fill !== undefined) next.fill = p.fill;
              patch(next as Partial<EditObject>, record);
            }}
          />
        </>
      );
      break;
    case "highlight":
      body = (
        <Section title="Cor">
          <ColorPicker value={obj.color} onChange={(c) => c && patch({ color: c })} />
        </Section>
      );
      break;
    case "note":
      body = (
        <>
          <Section title="Comentário">
            <p className="whitespace-pre-wrap text-sm">{obj.text || "—"}</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              onClick={() => s().setEditing(obj.id)}
            >
              Editar comentário
            </Button>
          </Section>
          <Section title="Cor">
            <ColorPicker value={obj.color} onChange={(c) => c && patch({ color: c })} />
          </Section>
        </>
      );
      break;
    case "stamp":
      body = (
        <>
          <Section title="Texto">
            <Input
              value={obj.text}
              maxLength={40}
              onFocus={checkpoint}
              onChange={(e) => patch({ text: e.target.value }, false)}
            />
          </Section>
          <Section title="Cor">
            <ColorPicker value={obj.color} onChange={(c) => c && patch({ color: c })} />
          </Section>
          <RotateSection
            onRotate={() =>
              patch({ rotate: addRotation(obj.rotate, 90), rect: swapRect(obj.rect) })
            }
          />
        </>
      );
      break;
    case "image":
    case "signature":
      body = (
        <>
          <Section title="Opacidade">
            <Slider
              value={obj.opacity}
              min={0.1}
              max={1}
              step={0.05}
              onStart={checkpoint}
              onChange={(o) => patch({ opacity: o }, false)}
              format={(v) => `${Math.round(v * 100)}%`}
            />
          </Section>
          <RotateSection
            onRotate={() =>
              patch({ rotate: addRotation(obj.rotate, 90), rect: swapRect(obj.rect) })
            }
          />
        </>
      );
      break;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {body}
      {actions}
    </div>
  );
}

function RotateSection({ onRotate }: { onRotate(): void }) {
  return (
    <Section title="Rotação">
      <Button variant="secondary" size="sm" className="w-full" onClick={onRotate}>
        <RotateCw /> Girar 90°
      </Button>
    </Section>
  );
}

/** Rotating content by 90° swaps the box's width and height around its center. */
function swapRect([x0, y0, x1, y1]: [number, number, number, number]): [
  number,
  number,
  number,
  number,
] {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const w = x1 - x0;
  const h = y1 - y0;
  return [cx - h / 2, cy - w / 2, cx + h / 2, cy + w / 2];
}
