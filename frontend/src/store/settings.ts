import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePreference = "light" | "dark" | "system";

interface SettingsState {
  theme: ThemePreference;
  authorName: string;
  sidebarOpen: boolean;
  propertiesOpen: boolean;
  setTheme(theme: ThemePreference): void;
  setAuthorName(name: string): void;
  toggleSidebar(): void;
  toggleProperties(): void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      authorName: "",
      sidebarOpen: true,
      propertiesOpen: true,
      setTheme: (theme) => set({ theme }),
      setAuthorName: (authorName) => set({ authorName }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      toggleProperties: () => set((s) => ({ propertiesOpen: !s.propertiesOpen })),
    }),
    { name: "nossopdf-settings" },
  ),
);
