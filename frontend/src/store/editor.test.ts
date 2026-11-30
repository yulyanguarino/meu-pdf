import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SourceDoc, TextObj } from "@/types";

vi.stubGlobal("crypto", {
  randomUUID: (() => {
    let n = 0;
    return () => `id-${++n}`;
  })(),
});

const { useEditor } = await import("./editor");
const { toPageSpecs } = await import("@/lib/api");

function source(id: string, pages = 3, rotation = 0): SourceDoc {
  return {
    id,
    name: `${id}.pdf`,
    page_count: pages,
    pages: Array.from({ length: pages }, () => ({ width: 600, height: 800, rotation })),
    path: `C:/docs/${id}.pdf`,
  };
}

function text(id: string): TextObj {
  return {
    id,
    type: "text",
    rect: [0, 0, 100, 20],
    text: "Olá",
    font_size: 12,
    font_family: "sans",
    bold: false,
    italic: false,
    color: [0, 0, 0],
    align: "left",
    rotate: 0,
  };
}

const s = () => useEditor.getState();
const order = () => s().pages.map((p) => `${p.docId ?? "blank"}:${p.index ?? "-"}`);

describe("editor store", () => {
  beforeEach(() => {
    s().closeDocument();
    s().openDocuments([source("a")]);
  });

  it("opens a document with clean state", () => {
    expect(order()).toEqual(["a:0", "a:1", "a:2"]);
    expect(s().fileName).toBe("a.pdf");
    expect(s().filePath).toBe("C:/docs/a.pdf");
    expect(s().dirty).toBe(false);
  });

  it("merges by appending another document", () => {
    s().openDocuments([source("b", 2)], { append: true });
    expect(order()).toEqual(["a:0", "a:1", "a:2", "b:0", "b:1"]);
    expect(s().dirty).toBe(true);
    s().undo();
    expect(order()).toEqual(["a:0", "a:1", "a:2"]);
  });

  it("opening several files at once creates a merged document", () => {
    s().openDocuments([source("x", 1), source("y", 1)]);
    expect(order()).toEqual(["x:0", "y:0"]);
    expect(s().filePath).toBeNull();
  });

  it("moves, rotates and deletes pages with undo/redo", () => {
    s().movePage(0, 2);
    expect(order()).toEqual(["a:1", "a:2", "a:0"]);
    const id = s().pages[0].id;
    s().rotatePages([id], 90);
    s().rotatePages([id], 90);
    expect(s().pages[0].rotation).toBe(180);
    s().deletePages([id]);
    expect(order()).toEqual(["a:2", "a:0"]);
    s().undo();
    s().undo();
    expect(s().pages[0].rotation).toBe(90);
    s().redo();
    expect(s().pages[0].rotation).toBe(180);
  });

  it("refuses to delete every page", () => {
    expect(s().deletePages(s().pages.map((p) => p.id))).toBe(false);
    expect(s().pages).toHaveLength(3);
  });

  it("duplicates pages together with their edits", () => {
    const first = s().pages[0].id;
    s().addObject(first, text("t1"));
    s().duplicatePages([first]);
    expect(order()).toEqual(["a:0", "a:0", "a:1", "a:2"]);
    const copy = s().pages[1];
    expect(copy.id).not.toBe(first);
    expect(s().objects[copy.id][0].id).not.toBe("t1");
    expect(s().objects[copy.id][0]).toMatchObject({ type: "text", text: "Olá" });
  });

  it("inserts blank pages sized like the neighbour", () => {
    s().insertBlankPage(1);
    expect(s().pages[1]).toMatchObject({ kind: "blank", width: 600, height: 800 });
  });

  it("updates objects without history when asked (drag)", () => {
    const page = s().pages[0].id;
    s().addObject(page, text("t1"));
    const before = s().past.length;
    s().checkpoint();
    s().updateObject(page, "t1", { rect: [10, 10, 110, 30] }, false);
    s().updateObject(page, "t1", { rect: [20, 20, 120, 40] }, false);
    expect(s().past.length).toBe(before + 1);
    s().undo();
    expect((s().objects[page][0] as TextObj).rect).toEqual([0, 0, 100, 20]);
  });

  it("serializes pages for the backend", () => {
    const page = s().pages[0].id;
    s().rotatePages([page], 90);
    s().addObject(page, text("t1"));
    s().insertBlankPage(3);
    const specs = toPageSpecs(s().pages, s().objects);
    expect(specs[0]).toMatchObject({ kind: "doc", doc_id: "a", index: 0, rotation: 90 });
    expect(specs[0].objects).toHaveLength(1);
    expect(specs[3]).toMatchObject({ kind: "blank", width: 600, height: 800, doc_id: null });
  });
});
