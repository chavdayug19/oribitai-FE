import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Workspace = { id: string; name: string };
export type User = { id: string; email: string; name: string };

type AuthState = {
  token: string | null; user: User | null; workspaces: Workspace[]; workspaceId: string | null;
  setSession: (token: string, user: User, workspaces?: Workspace[]) => void;
  setWorkspaces: (w: Workspace[]) => void;
  setWorkspace: (id: string) => void;
  logout: () => void;
};

export const useAuth = create<AuthState>()(persist((set, get) => ({
  token: null, user: null, workspaces: [], workspaceId: null,
  setSession: (token, user, workspaces = []) =>
    set({ token, user, workspaces, workspaceId: workspaces[0]?.id ?? get().workspaceId }),
  setWorkspaces: (workspaces) => set({
    workspaces,
    workspaceId: workspaces.some((w) => w.id === get().workspaceId) ? get().workspaceId : workspaces[0]?.id ?? null,
  }),
  setWorkspace: (workspaceId) => set({ workspaceId }),
  logout: () => set({ token: null, user: null, workspaces: [], workspaceId: null }),
}), { name: "syntra-auth" }));
