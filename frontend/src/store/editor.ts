import { create } from "zustand";
import type {
  EditObject,
  FontFamily,
  PageItem,
  RGB,
  Rotation,
  SourceDoc,
  Stamp,
  Tool,
} from "@/types";
import { addRotation, uid } from "@/lib/utils";

const HISTORY_LIMIT = 100;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 5;

export interface DocSnapshot {
  pages: PageItem[];
  objects: Record<string, EditObject[]>;
}

export interface ToolOptions {
  color: RGB;
  fill: RGB | null;
  strokeWidth: number;
  opacity: number;
  fontSize: number;
  fontFamily: FontFamily;
  highlightColor: RGB;
}

export type FitMode = "width" | "page" | null;

export interface Selection {
  pageId: string;
  objectId: string;
}

interface EditorState extends DocSnapshot {
  sources: Record<string, SourceDoc>;
  fileName: string | null;
  filePath: string | null;
  dirty: boolean;
  past: DocSnapshot[];
  future: DocSnapshot[];

  currentPage: number;
  zoom: number;
  fit: FitMode;
  /** Bumped to ask the viewer to scroll to `currentPage`. */
  scrollRequest: number;

  tool: Tool;
  options: ToolOptions;
  selection: Selection | null;
  editingId: string | null;
  selectedPages: string[];
  pendingStamp: Stamp | null;
  pendingImage: string | null;
  pendingSignature: string | null;

  // document lifecycle
  openDocuments(docs: SourceDoc[], opts?: { append?: boolean }): void;
  closeDocument(): void;
  markSaved(path: string | null, name: string): void;

  // history
  checkpoint(): void;
  /** Removes the last checkpoint (used when a drag ends without changes). */
  dropCheckpoint(): void;
  undo(): void;
  redo(): void;

  // pages
  movePage(fromIndex: number, toIndex: number): void;
  rotatePages(ids: string[], delta: number): void;
  deletePages(ids: string[]): boolean;
  duplicatePages(ids: string[]): void;
  insertBlankPage(atIndex: number): void;
  setSelectedPages(ids: string[]): void;

  // objects
  addObject(pageId: string, obj: EditObject, opts?: { select?: boolean; edit?: boolean }): void;
  updateObject(pageId: string, id: string, patch: Partial<EditObject>, record?: boolean): void;
  removeObject(pageId: string, id: string): void;
  select(selection: Selection | null): void;
  setEditing(id: string | null): void;

  // view & tools
  setTool(tool: Tool): void;
  setOptions(patch: Partial<ToolOptions>): void;
  setPendingStamp(stamp: Stamp | null): void;
  setPendingImage(dataUrl: string | null): void;
  setPendingSignature(dataUrl: string | null): void;
  setZoom(zoom: number): void;
  setFit(fit: FitMode): void;
  setCurrentPage(index: number, scroll?: boolean): void;
}

const initialDoc = (): DocSnapshot => ({ pages: [], objects: {} });

const defaultOptions: ToolOptions = {
  color: [0.86, 0.15, 0.15],
  fill: null,
  strokeWidth: 2,
  opacity: 1,
  fontSize: 14,
  fontFamily: "sans",
  highlightColor: [1, 0.85, 0.1],
};

function pagesFromSource(doc: SourceDoc): PageItem[] {
  return doc.pages.map((info, index) => ({
    id: uid(),
    kind: "doc",
    docId: doc.id,
    index,
    baseRotation: addRotation(0, info.rotation),
    rotation: 0,
    width: info.width,
    height: info.height,
  }));
}

function cloneObjects(objects: EditObject[] = []): EditObject[] {
  return objects.map((o) => ({ ...structuredClone(o), id: uid() }));
}

export const useEditor = create<EditorState>()((set, get) => {
  /** Applies a change to the document, recording undo history. */
  function change(fn: (doc: DocSnapshot) => Partial<DocSnapshot>, record = true) {
    set((s) => {
      const next = fn({ pages: s.pages, objects: s.objects });
      const history = record
        ? {
            past: [...s.past, { pages: s.pages, objects: s.objects }].slice(-HISTORY_LIMIT),
            future: [],
          }
        : {};
      return { ...next, ...history, dirty: true };
    });
  }

  function clampCurrent() {
    const { currentPage, pages } = get();
    if (currentPage > pages.length - 1) set({ currentPage: Math.max(0, pages.length - 1) });
  }

  return {
    ...initialDoc(),
    sources: {},
    fileName: null,
    filePath: null,
    dirty: false,
    past: [],
    future: [],
    currentPage: 0,
    zoom: 1,
    fit: "width",
    scrollRequest: 0,
    tool: "select",
    options: defaultOptions,
    selection: null,
    editingId: null,
    selectedPages: [],
    pendingStamp: null,
    pendingImage: null,
    pendingSignature: null,

    openDocuments(docs, opts) {
      if (docs.length === 0) return;
      const sources = { ...(opts?.append ? get().sources : {}) };
      for (const d of docs) sources[d.id] = d;
      const newPages = docs.flatMap(pagesFromSource);
      if (opts?.append && get().pages.length > 0) {
        change((doc) => ({ pages: [...doc.pages, ...newPages] }));
        set({ sources });
        return;
      }
      const first = docs[0];
      set({
        sources,
        pages: newPages,
        objects: {},
        past: [],
        future: [],
        dirty: docs.length > 1,
        fileName: docs.length > 1 ? "Documento mesclado.pdf" : first.name,
        filePath: docs.length > 1 ? null : (first.path ?? null),
        currentPage: 0,
        scrollRequest: get().scrollRequest + 1,
        selection: null,
        editingId: null,
        selectedPages: [],
        tool: "select",
        fit: "width",
      });
    },

    closeDocument() {
      set({
        ...initialDoc(),
        sources: {},
        fileName: null,
        filePath: null,
        dirty: false,
        past: [],
        future: [],
        currentPage: 0,
        selection: null,
        editingId: null,
        selectedPages: [],
        tool: "select",
      });
    },

    markSaved(path, name) {
      set({ dirty: false, filePath: path, fileName: name });
    },

    checkpoint() {
      set((s) => ({
        past: [...s.past, { pages: s.pages, objects: s.objects }].slice(-HISTORY_LIMIT),
        future: [],
      }));
    },

    dropCheckpoint() {
      set((s) => ({ past: s.past.slice(0, -1) }));
    },

    undo() {
      const { past, pages, objects, future } = get();
      const prev = past[past.length - 1];
      if (!prev) return;
      set({
        ...prev,
        past: past.slice(0, -1),
        future: [{ pages, objects }, ...future],
        dirty: true,
        selection: null,
        editingId: null,
      });
      clampCurrent();
    },

    redo() {
      const { past, pages, objects, future } = get();
      const next = future[0];
      if (!next) return;
      set({
        ...next,
        past: [...past, { pages, objects }],
        future: future.slice(1),
        dirty: true,
        selection: null,
        editingId: null,
      });
      clampCurrent();
    },

    movePage(fromIndex, toIndex) {
      if (fromIndex === toIndex) return;
      change((doc) => {
        const pages = [...doc.pages];
        const [moved] = pages.splice(fromIndex, 1);
        pages.splice(toIndex, 0, moved);
        return { pages };
      });
    },

    rotatePages(ids, delta) {
      const target = new Set(ids);
      change((doc) => ({
        pages: doc.pages.map((p) =>
          target.has(p.id) ? { ...p, rotation: addRotation(p.rotation, delta) } : p,
        ),
      }));
    },

    deletePages(ids) {
      const target = new Set(ids);
      if (get().pages.every((p) => target.has(p.id))) return false;
      change((doc) => {
        const objects = { ...doc.objects };
        for (const id of ids) delete objects[id];
        return { pages: doc.pages.filter((p) => !target.has(p.id)), objects };
      });
      set((s) => ({
        selectedPages: s.selectedPages.filter((id) => !target.has(id)),
        selection: s.selection && target.has(s.selection.pageId) ? null : s.selection,
      }));
      clampCurrent();
      return true;
    },

    duplicatePages(ids) {
      const target = new Set(ids);
      change((doc) => {
        const pages: PageItem[] = [];
        const objects = { ...doc.objects };
        for (const p of doc.pages) {
          pages.push(p);
          if (target.has(p.id)) {
            const copy = { ...p, id: uid() };
            pages.push(copy);
            if (doc.objects[p.id]) objects[copy.id] = cloneObjects(doc.objects[p.id]);
          }
        }
        return { pages, objects };
      });
    },

    insertBlankPage(atIndex) {
      change((doc) => {
        const ref = doc.pages[Math.min(atIndex, doc.pages.length - 1)] ?? doc.pages[atIndex - 1];
        const sideways = ref ? (ref.baseRotation + ref.rotation) % 180 !== 0 : false;
        const blank: PageItem = {
          id: uid(),
          kind: "blank",
          baseRotation: 0,
          rotation: 0,
          width: ref ? (sideways ? ref.height : ref.width) : 595,
          height: ref ? (sideways ? ref.width : ref.height) : 842,
        };
        const pages = [...doc.pages];
        pages.splice(atIndex, 0, blank);
        return { pages };
      });
      set({ currentPage: atIndex, scrollRequest: get().scrollRequest + 1 });
    },

    setSelectedPages(ids) {
      set({ selectedPages: ids });
    },

    addObject(pageId, obj, opts) {
      change((doc) => ({
        objects: { ...doc.objects, [pageId]: [...(doc.objects[pageId] ?? []), obj] },
      }));
      if (opts?.select !== false) set({ selection: { pageId, objectId: obj.id } });
      if (opts?.edit) set({ editingId: obj.id });
    },

    updateObject(pageId, id, patch, record = true) {
      change(
        (doc) => ({
          objects: {
            ...doc.objects,
            [pageId]: (doc.objects[pageId] ?? []).map((o) =>
              o.id === id ? ({ ...o, ...patch } as EditObject) : o,
            ),
          },
        }),
        record,
      );
    },

    removeObject(pageId, id) {
      change((doc) => ({
        objects: {
          ...doc.objects,
          [pageId]: (doc.objects[pageId] ?? []).filter((o) => o.id !== id),
        },
      }));
      set((s) => ({
        selection: s.selection?.objectId === id ? null : s.selection,
        editingId: s.editingId === id ? null : s.editingId,
      }));
    },

    select(selection) {
      set((s) => ({
        selection,
        editingId: selection && s.editingId === selection.objectId ? s.editingId : null,
      }));
    },

    setEditing(id) {
      set({ editingId: id });
    },

    setTool(tool) {
      set({ tool, selection: null, editingId: null });
    },

    setOptions(patch) {
      set((s) => ({ options: { ...s.options, ...patch } }));
    },

    setPendingStamp(stamp) {
      set({ pendingStamp: stamp, tool: stamp ? "stamp" : get().tool });
    },
    setPendingImage(dataUrl) {
      set({ pendingImage: dataUrl, tool: dataUrl ? "image" : get().tool });
    },
    setPendingSignature(dataUrl) {
      set({ pendingSignature: dataUrl, tool: dataUrl ? "signature" : get().tool });
    },

    setZoom(zoom) {
      set({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)), fit: null });
    },
    setFit(fit) {
      set({ fit });
    },
    setCurrentPage(index, scroll = false) {
      const max = get().pages.length - 1;
      const currentPage = Math.max(0, Math.min(max, index));
      set((s) => ({
        currentPage,
        scrollRequest: scroll ? s.scrollRequest + 1 : s.scrollRequest,
      }));
    },
  };
});

export function totalRotation(page: PageItem): Rotation {
  return addRotation(page.baseRotation, page.rotation);
}
