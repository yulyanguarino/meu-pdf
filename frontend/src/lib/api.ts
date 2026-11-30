import type {
  EditObject,
  PageItem,
  RecentFile,
  Signature,
  SourceDoc,
  Stamp,
  TextSpan,
  RGB,
} from "@/types";
import { desktop, type BackendInfo } from "./platform";

let backend: Promise<BackendInfo> | null = null;

function getBackend(): Promise<BackendInfo> {
  backend ??= desktop ? desktop.getBackendInfo() : Promise.resolve({ baseUrl: "", token: null }); // dev: Vite proxies /api
  return backend;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const { baseUrl, token } = await getBackend();
  const headers = new Headers(init.headers);
  if (token) headers.set("x-nossopdf-token", token);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Não foi possível conectar ao serviço do NossoPDF", 0);
  }
  if (!res.ok) {
    let message = `Erro ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") message = body.detail;
      else if (Array.isArray(body.detail)) message = "Dados inválidos enviados ao serviço";
    } catch {
      /* not json */
    }
    throw new ApiError(message, res.status);
  }
  return res;
}

async function json<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await request(path, init)).json() as Promise<T>;
}

function post(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

/** Converts the working document to the backend's page specs. */
export function toPageSpecs(pages: PageItem[], objects: Record<string, EditObject[]>) {
  return pages.map((p) => ({
    kind: p.kind,
    doc_id: p.docId ?? null,
    index: p.index ?? null,
    rotation: p.rotation,
    width: p.kind === "blank" ? p.width : null,
    height: p.kind === "blank" ? p.height : null,
    objects: (objects[p.id] ?? []).map(serializeObject),
  }));
}

function serializeObject(obj: EditObject) {
  if (obj.type === "text_edit") {
    // `original` is UI-only state.
    const { original: _original, ...rest } = obj;
    return rest;
  }
  return obj;
}

export const api = {
  health: () => json<{ status: string; version: string }>("/health"),

  uploadDocument(file: File): Promise<SourceDoc> {
    const form = new FormData();
    form.append("file", file);
    return json("/documents", { method: "POST", body: form });
  },
  openPath: (path: string) => json<SourceDoc>("/documents/open-path", post({ path })),
  async documentBytes(id: string): Promise<ArrayBuffer> {
    return (await request(`/documents/${id}/file`)).arrayBuffer();
  },
  closeDocument: (id: string) => request(`/documents/${id}`, { method: "DELETE" }),
  pageText: (id: string, index: number) => json<TextSpan[]>(`/documents/${id}/pages/${index}/text`),

  async exportPdf(
    pages: ReturnType<typeof toPageSpecs>,
    outputPath?: string,
  ): Promise<Blob | null> {
    const res = await request("/export", post({ pages, output_path: outputPath ?? null }));
    return outputPath ? null : res.blob();
  },
  async split(
    pages: ReturnType<typeof toPageSpecs>,
    ranges: [number, number][],
    baseName: string,
    outputDir?: string,
  ): Promise<{ files: string[] } | Blob> {
    const res = await request(
      "/split",
      post({ pages, ranges, base_name: baseName, output_dir: outputDir ?? null }),
    );
    return outputDir ? res.json() : res.blob();
  },

  recents: () => json<RecentFile[]>("/recents"),
  removeRecent: (path: string) =>
    request(`/recents?path=${encodeURIComponent(path)}`, { method: "DELETE" }),

  signatures: () => json<Signature[]>("/signatures"),
  addSignature: (name: string, dataUrl: string) =>
    json<Signature>("/signatures", post({ name, data_url: dataUrl })),
  deleteSignature: (id: number) => request(`/signatures/${id}`, { method: "DELETE" }),

  stamps: () => json<Stamp[]>("/stamps"),
  addStamp: (text: string, color: RGB) => json<Stamp>("/stamps", post({ text, color })),
  deleteStamp: (id: number) => request(`/stamps/${id}`, { method: "DELETE" }),
};
