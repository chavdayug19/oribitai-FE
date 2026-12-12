"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Sidebar } from "@/components/layout/Sidebar";
import { useAuth } from "@/store/auth";
import { api } from "@/lib/api";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const full = usePathname().startsWith("/chat");
  const { token, setWorkspaces, user } = useAuth();

  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (!ready) return;
    if (!token) { router.replace("/login"); return; }
    api<{ workspaces: { id: string; name: string }[] }>("/api/auth/me").then((r) => setWorkspaces(r.workspaces)).catch(() => {});
  }, [ready, token, router, setWorkspaces]);

  if (!ready || !token || !user) return null;
  return (
    <div className="flex min-h-screen">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <main className="flex-1 min-w-0">
        <header className="md:hidden flex items-center gap-3 h-14 px-4 border-b border-line">
          <button aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <Logo size={24} /><span className="font-semibold tracking-tight">Orbit AI</span>
        </header>
        <div className={full ? "" : "p-4 md:p-8 max-w-7xl mx-auto"}>{children}</div>
      </main>
    </div>
  );
}
