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
  const path = usePathname();
  const full = path.startsWith("/chat");   // chat manages its own header + scroll area
  const { token, setWorkspaces, user } = useAuth();

  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (!ready) return;
    if (!token) { router.replace("/login"); return; }
    api<{ workspaces: { id: string; name: string }[] }>("/api/auth/me").then((r) => setWorkspaces(r.workspaces)).catch(() => {});
  }, [ready, token, router, setWorkspaces]);

  useEffect(() => { setOpen(false); }, [path]);  // navigating on mobile closes the drawer
  useEffect(() => {  // the chat header (which hides the page-level nav) can request the drawer
    const h = () => setOpen(true);
    window.addEventListener("orbit:open-nav", h);
    return () => window.removeEventListener("orbit:open-nav", h);
  }, []);

  if (!ready || !token || !user) return null;
  return (
    <div className="flex min-h-dvh-screen">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Chat renders its own compact header on mobile, so this one is only shown elsewhere. */}
        {!full && (
          <header className="md:hidden sticky top-0 z-20 flex items-center gap-3 h-14 px-4 border-b border-line bg-bg/85 backdrop-blur">
            <button aria-label="Open menu" onClick={() => setOpen(true)} className="-ml-1 size-9 grid place-items-center rounded-lg text-muted hover:text-fg hover:bg-white/5"><Menu size={20} /></button>
            <Logo size={24} /><span className="font-semibold tracking-tight truncate">Orbit AI</span>
          </header>
        )}
        <div className={full ? "flex-1 min-h-0" : "p-4 sm:p-5 md:p-8 max-w-7xl w-full mx-auto"}>{children}</div>
      </main>
    </div>
  );
}
