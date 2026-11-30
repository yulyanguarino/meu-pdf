import { create } from "zustand";
import type { SidebarTab } from "@/components/layout/Sidebar";
import { useSettings } from "./settings";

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
  setSidebarTab: (sidebarTab) => {
    // Showing a tab also reopens the sidebar if the user had hidden it.
    if (!useSettings.getState().sidebarOpen) useSettings.getState().toggleSidebar();
    set({ sidebarTab });
  },
  openDialog: (dialog) => set({ dialog }),
}));
