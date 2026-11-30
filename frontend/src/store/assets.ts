import { create } from "zustand";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import type { RGB, Signature, Stamp } from "@/types";

interface AssetsState {
  signatures: Signature[];
  stamps: Stamp[];
  loaded: boolean;
  load(): Promise<void>;
  addSignature(name: string, dataUrl: string): Promise<Signature | null>;
  deleteSignature(id: number): Promise<void>;
  addStamp(text: string, color: RGB): Promise<Stamp | null>;
  deleteStamp(id: number): Promise<void>;
}

export const useAssets = create<AssetsState>()((set, get) => ({
  signatures: [],
  stamps: [],
  loaded: false,

  async load() {
    try {
      const [signatures, stamps] = await Promise.all([api.signatures(), api.stamps()]);
      set({ signatures, stamps, loaded: true });
    } catch (err) {
      toast.error("Não foi possível carregar assinaturas e carimbos", {
        description: errorMessage(err),
      });
    }
  },

  async addSignature(name, dataUrl) {
    try {
      const sig = await api.addSignature(name, dataUrl);
      set({ signatures: [sig, ...get().signatures] });
      return sig;
    } catch (err) {
      toast.error("Não foi possível salvar a assinatura", { description: errorMessage(err) });
      return null;
    }
  },

  async deleteSignature(id) {
    try {
      await api.deleteSignature(id);
      set({ signatures: get().signatures.filter((s) => s.id !== id) });
    } catch (err) {
      toast.error("Não foi possível excluir", { description: errorMessage(err) });
    }
  },

  async addStamp(text, color) {
    try {
      const stamp = await api.addStamp(text, color);
      set({ stamps: [...get().stamps, stamp] });
      return stamp;
    } catch (err) {
      toast.error("Não foi possível criar o carimbo", { description: errorMessage(err) });
      return null;
    }
  },

  async deleteStamp(id) {
    try {
      await api.deleteStamp(id);
      set({ stamps: get().stamps.filter((s) => s.id !== id) });
    } catch (err) {
      toast.error("Não foi possível excluir", { description: errorMessage(err) });
    }
  },
}));
