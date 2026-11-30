/** User-level document actions shared by the toolbar, home screen and shortcuts. */
import { toast } from "sonner";
import { useEditor } from "@/store/editor";
import type { SourceDoc } from "@/types";
import { api, toPageSpecs } from "./api";
import { releasePdf } from "./pdf";
import { desktop, pickFiles } from "./platform";
import { downloadBlob, errorMessage, stripExtension } from "./utils";

function confirmDiscard(): boolean {
  const { dirty, pages } = useEditor.getState();
  if (!dirty || pages.length === 0) return true;
  return window.confirm("Há alterações não salvas. Deseja descartá-las?");
}

/** Frees backend copies and pdf.js memory of the documents being replaced. */
function releaseSources() {
  for (const id of Object.keys(useEditor.getState().sources)) {
    void releasePdf(id);
    void api.closeDocument(id).catch(() => undefined);
  }
}

/** Replaces the current document, releasing the previous sources. */
function replaceWith(docs: SourceDoc[]) {
  releaseSources();
  useEditor.getState().openDocuments(docs);
}

async function loadSources(): Promise<SourceDoc[]> {
  if (desktop) {
    const paths = await desktop.openPdfDialog(true);
    return openPaths(paths);
  }
  const files = await pickFiles("application/pdf,.pdf", true);
  return Promise.all(files.map((f) => api.uploadDocument(f)));
}

async function openPaths(paths: string[]): Promise<SourceDoc[]> {
  const docs: SourceDoc[] = [];
  for (const path of paths) docs.push(await api.openPath(path));
  return docs;
}

async function guarded<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (err) {
    toast.error(label, { description: errorMessage(err) });
    return undefined;
  }
}

/** Opens one or more PDFs, replacing the current document (several files = merged). */
export async function openFiles(): Promise<boolean> {
  if (!confirmDiscard()) return false;
  const docs = await guarded("Não foi possível abrir o arquivo", loadSources);
  if (!docs?.length) return false;
  replaceWith(docs);
  return true;
}

/** Opens files given by path (recent list, file association, drag and drop in desktop). */
export async function openFromPaths(paths: string[], append = false) {
  if (paths.length === 0) return;
  if (!append && !confirmDiscard()) return;
  const docs = await guarded("Não foi possível abrir o arquivo", () => openPaths(paths));
  if (!docs?.length) return;
  if (append) useEditor.getState().openDocuments(docs, { append });
  else replaceWith(docs);
}

/** Opens dropped File objects (browser drag and drop). */
export async function openDroppedFiles(files: File[], append = false) {
  const pdfs = files.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
  if (pdfs.length === 0) {
    toast.error("Solte apenas arquivos PDF");
    return;
  }
  if (!append && !confirmDiscard()) return;
  const docs = await guarded("Não foi possível abrir o arquivo", () =>
    Promise.all(pdfs.map((f) => api.uploadDocument(f))),
  );
  if (!docs?.length) return;
  if (append) useEditor.getState().openDocuments(docs, { append });
  else replaceWith(docs);
}

/** Adds the pages of other PDFs at the end of the current document. */
export async function mergeFiles() {
  const docs = await guarded("Não foi possível abrir o arquivo", loadSources);
  if (!docs?.length) return;
  const state = useEditor.getState();
  state.openDocuments(docs, { append: state.pages.length > 0 });
  const pages = docs.reduce((n, d) => n + d.page_count, 0);
  toast.success(`${pages} página(s) adicionada(s)`);
}

function currentSpecs() {
  const { pages, objects } = useEditor.getState();
  return toPageSpecs(pages, objects);
}

export async function saveAs(): Promise<boolean> {
  const { fileName, pages } = useEditor.getState();
  if (pages.length === 0) return false;
  const name = fileName ?? "documento.pdf";
  if (desktop) {
    const path = await desktop.savePdfDialog(name);
    if (!path) return false;
    return writeTo(path);
  }
  const blob = await guarded("Não foi possível gerar o PDF", () => api.exportPdf(currentSpecs()));
  if (!blob) return false;
  downloadBlob(blob, name);
  useEditor.getState().markSaved(null, name);
  toast.success("PDF baixado");
  return true;
}

async function writeTo(path: string): Promise<boolean> {
  const ok = await guarded("Não foi possível salvar", async () => {
    await api.exportPdf(currentSpecs(), path);
    return true;
  });
  if (!ok) return false;
  const name = path.split(/[\\/]/).pop() ?? path;
  useEditor.getState().markSaved(path, name);
  toast.success("Documento salvo", {
    description: name,
    action: desktop
      ? { label: "Mostrar", onClick: () => desktop?.showItemInFolder(path) }
      : undefined,
  });
  return true;
}

export async function save(): Promise<boolean> {
  const { filePath } = useEditor.getState();
  if (desktop && filePath) return writeTo(filePath);
  return saveAs();
}

export async function splitDocument(ranges: [number, number][]) {
  const { fileName } = useEditor.getState();
  const base = stripExtension(fileName ?? "documento");
  if (desktop) {
    const folder = await desktop.selectFolderDialog();
    if (!folder) return false;
    const result = await guarded("Não foi possível dividir", () =>
      api.split(currentSpecs(), ranges, base, folder),
    );
    if (!result || result instanceof Blob) return false;
    toast.success(`${result.files.length} arquivo(s) criado(s)`, {
      action: { label: "Abrir pasta", onClick: () => desktop?.showItemInFolder(result.files[0]) },
    });
    return true;
  }
  const blob = await guarded("Não foi possível dividir", () =>
    api.split(currentSpecs(), ranges, base),
  );
  if (!(blob instanceof Blob)) return false;
  downloadBlob(blob, `${base}_dividido.zip`);
  toast.success("Arquivos gerados (.zip)");
  return true;
}

export function closeCurrent() {
  if (!confirmDiscard()) return;
  releaseSources();
  useEditor.getState().closeDocument();
}
