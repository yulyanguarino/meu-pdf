/**
 * Bridge to the Electron shell. When running in a plain browser (development),
 * the fallbacks use file inputs and downloads instead of native dialogs.
 */

export interface UpdateStatus {
  state: "idle" | "disabled" | "checking" | "up-to-date" | "downloading" | "ready" | "error";
  version: string | null;
  percent: number;
  message: string | null;
}

export interface BackendInfo {
  baseUrl: string;
  token: string | null;
}

interface DesktopBridge {
  getBackendInfo(): Promise<BackendInfo>;
  openPdfDialog(multiple: boolean): Promise<string[]>;
  savePdfDialog(defaultName: string): Promise<string | null>;
  selectFolderDialog(): Promise<string | null>;
  showItemInFolder(path: string): void;
  getPathForFile(file: File): string;
  takePendingFiles(): Promise<string[]>;
  onOpenFiles(callback: (paths: string[]) => void): () => void;
  setTitle(title: string): void;
  getVersion(): Promise<string>;
  getUpdateStatus(): Promise<UpdateStatus>;
  checkForUpdates(): Promise<void>;
  installUpdate(): void;
  onUpdateStatus(callback: (status: UpdateStatus) => void): () => void;
}

declare global {
  interface Window {
    nossopdf?: DesktopBridge;
  }
}

export const desktop: DesktopBridge | undefined =
  typeof window === "undefined" ? undefined : window.nossopdf;
export const isDesktop = Boolean(desktop);

/** Browser fallback: lets the user pick PDF files. */
export function pickFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}
