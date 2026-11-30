import { cn, hexToRgb, rgbToHex } from "@/lib/utils";
import type { RGB } from "@/types";

export const PALETTE: RGB[] = [
  [0, 0, 0],
  [0.4, 0.42, 0.47],
  [0.86, 0.15, 0.15],
  [0.98, 0.45, 0.09],
  [1, 0.85, 0.1],
  [0.09, 0.64, 0.29],
  [0.05, 0.6, 0.7],
  [0.15, 0.39, 0.92],
  [0.31, 0.27, 0.9],
  [0.75, 0.15, 0.75],
  [1, 1, 1],
];

export function ColorPicker({
  value,
  onChange,
  allowNone,
}: {
  value: RGB | null;
  onChange(color: RGB | null): void;
  allowNone?: boolean;
}) {
  const current = value ? rgbToHex(value) : null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {allowNone && (
        <button
          type="button"
          title="Sem preenchimento"
          onClick={() => onChange(null)}
          className={cn(
            "relative h-6 w-6 overflow-hidden rounded-full border border-border bg-surface",
            value === null && "ring-2 ring-primary ring-offset-2 ring-offset-surface",
          )}
        >
          <span className="absolute left-1/2 top-[-2px] h-7 w-0.5 -translate-x-1/2 rotate-45 bg-danger" />
        </button>
      )}
      {PALETTE.map((c) => {
        const hex = rgbToHex(c);
        return (
          <button
            key={hex}
            type="button"
            title={hex}
            onClick={() => onChange(c)}
            className={cn(
              "h-6 w-6 rounded-full border border-black/10",
              current === hex && "ring-2 ring-primary ring-offset-2 ring-offset-surface",
            )}
            style={{ background: hex }}
          />
        );
      })}
      <label
        title="Outra cor"
        className="relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border border-border"
        style={{
          background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)",
        }}
      >
        <input
          type="color"
          className="absolute inset-0 cursor-pointer opacity-0"
          value={current ?? "#000000"}
          onChange={(e) => onChange(hexToRgb(e.target.value))}
        />
      </label>
    </div>
  );
}
