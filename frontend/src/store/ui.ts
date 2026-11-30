import { create } from "zustand";
import type { SidebarTab } from "@/components/layout/Sidebar";

type DialogName = "split" | "signature" | "settings" | "shortcuts" | null;

interface UiState {
  sidebarTab: SidebarTab;
  dialog: DialogName;
  setSidebarTab(tab: SidebarTab): void;
  openDialog(dialog: DialogName): void;
}

export const useUi = create<UiState>()((set) => ({
  sidebarTab: "pages",
  dialog: null,
  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  openDialog: (dialog) => set({ dialog }),
}));
