import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { api } from "./api";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjs };

interface Entry {
  task: Promise<PDFDocumentLoadingTask>;
  doc: Promise<PDFDocumentProxy>;
}

const documents = new Map<string, Entry>();

/** Loads (once) the pdf.js document for a source document id. */
export function getPdf(docId: string): Promise<PDFDocumentProxy> {
  let entry = documents.get(docId);
  if (!entry) {
    const task = api.documentBytes(docId).then((data) => pdfjs.getDocument({ data }));
    const doc = task.then((t) => t.promise);
    doc.catch(() => documents.delete(docId));
    entry = { task, doc };
    documents.set(docId, entry);
  }
  return entry.doc;
}

export function getPdfPage(docId: string, index: number): Promise<PDFPageProxy> {
  return getPdf(docId).then((doc) => doc.getPage(index + 1));
}

/** Frees the pdf.js resources of a document that is no longer used. */
export async function releasePdf(docId: string) {
  const entry = documents.get(docId);
  documents.delete(docId);
  if (entry) await (await entry.task.catch(() => null))?.destroy();
}
