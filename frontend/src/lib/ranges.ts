/** Parses "1-3, 5, 8-10" (1-based) into 0-based inclusive ranges. */
export function parseRanges(input: string, pageCount: number): [number, number][] {
  const parts = input
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) throw new Error("Informe ao menos um intervalo, por exemplo: 1-3, 5");

  return parts.map((part) => {
    const match = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(part);
    if (!match) throw new Error(`Intervalo inválido: "${part}"`);
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end > pageCount || start > end) {
      throw new Error(`Intervalo fora do documento: "${part}" (1 a ${pageCount})`);
    }
    return [start - 1, end - 1];
  });
}

/** One range per page. */
export function everyPage(pageCount: number): [number, number][] {
  return Array.from({ length: pageCount }, (_, i) => [i, i]);
}

/** Consecutive chunks of `size` pages. */
export function chunks(pageCount: number, size: number): [number, number][] {
  if (size < 1) throw new Error("O tamanho do bloco deve ser pelo menos 1");
  const out: [number, number][] = [];
  for (let i = 0; i < pageCount; i += size) out.push([i, Math.min(pageCount, i + size) - 1]);
  return out;
}
