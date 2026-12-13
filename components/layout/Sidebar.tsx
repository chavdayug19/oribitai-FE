"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { ChevronsLeft, ChevronsRight, LogOut, Plus, X } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { NAV } from "./nav";
import { useAuth } from "@/store/auth";
import { Select } from "@/components/ui/Select";

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { user, workspaces, workspaceId, setWorkspace, logout } = useAuth();
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        aria-label="Main navigation"
        className={`fixed md:sticky top-0 z-40 h-dvh shrink-0 flex flex-col border-r border-line bg-bg2/95 transition-transform duration-200
          ${collapsed ? "md:w-[68px]" : "md:w-64"} w-72 max-w-[85vw] ${open ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}
      >
        <div className="flex items-center gap-2.5 px-4 h-16 border-b border-line">
          <Logo size={30} />
          {!collapsed && (
            <div className="leading-tight overflow-hidden flex-1">
              <div className="font-semibold tracking-tight text-[0.9375rem]">Orbit AI</div>
              <div className="text-[0.7475rem] text-muted">Connected AI workspace</div>
            </div>
          )}
          {/* Mobile-only close button (desktop uses the collapse chevron in the footer) */}
          <button aria-label="Close menu" onClick={onClose} className="md:hidden ml-auto -mr-1 size-9 shrink-0 grid place-items-center rounded-lg text-muted hover:text-fg hover:bg-white/5"><X size={18} /></button>
        </div>
        {!collapsed && workspaces.length > 0 && (
          <div className="px-3 pt-3">
            <Select ariaLabel="Workspace" value={workspaceId ?? ""} onChange={setWorkspace} options={workspaces.map((w) => ({ value: w.id, label: w.name }))} />
          </div>
        )}
        <div className="px-3 pt-3">
          <Link href="/chat" onClick={() => { window.dispatchEvent(new Event("orbit:new-chat")); onClose(); }} title="New Chat"
            className="flex items-center justify-center gap-2 rounded-lg bg-cyan text-bg font-medium py-2 text-sm hover:brightness-110 transition">
            <Plus size={16} />{!collapsed && "New Chat"}
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-4 space-y-5">
          {NAV.map((g) => (
            <div key={g.group}>
              {!collapsed && <div className="px-3 pb-1.5 text-[0.7475rem] font-medium uppercase tracking-wider text-muted/70">{g.group}</div>}
              {g.items.map(({ href, label, icon: Icon }) => {
                const active = path === href || path.startsWith(href + "/");
                return (
                  <Link key={href} href={href} onClick={onClose} title={collapsed ? label : undefined}
                    className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-[0.8438rem] transition-colors
                      ${active ? "text-fg font-medium" : "text-muted hover:text-fg hover:bg-white/[0.04]"}`}>
                    {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg bg-white/[0.06]" />}
                    {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-cyan" />}
                    <Icon size={16} className={`relative ${active ? "text-cyan" : ""}`} />
                    {!collapsed && <span className="relative">{label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3 flex items-center gap-2 safe-b">
          <div className="size-8 shrink-0 rounded-full bg-gradient-to-br from-cyan to-violet grid place-items-center text-xs font-semibold text-bg">
            {user?.name?.[0]?.toUpperCase() ?? "?"}
          </div>
          {!collapsed && <div className="min-w-0 flex-1 text-xs"><div className="truncate">{user?.name}</div><div className="truncate text-muted">{user?.email}</div></div>}
          <button aria-label="Log out" title="Log out" onClick={logout} className="size-9 shrink-0 grid place-items-center rounded-lg text-muted hover:text-err hover:bg-white/5"><LogOut size={16} /></button>
          <button aria-label="Toggle sidebar" onClick={() => setCollapsed((c) => !c)} className="hidden md:grid place-items-center size-9 -mr-1 rounded-lg text-muted hover:text-fg hover:bg-white/5">
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
        </div>
      </aside>
    </>
  );
}
