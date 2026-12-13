"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plug, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";

type Srv = { id: string; name: string; status: string; enabled: boolean; tools: number; enabled_tools: number; last_error: string | null };
type Tool = { id: string; name: string; description: string | null; enabled: boolean; requires_approval: boolean };
type Menu = { srv: Srv; tools: Tool[] }[];

/** Composer button + panel: turn MCP on/off for the chat, connect servers and enable tools without leaving the chat. */
export function ToolsMenu({ on, setOn, count }: { on: boolean; setOn: (v: boolean) => void; count: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const menu = useQuery({
    queryKey: ["mcp-menu"], enabled: open, staleTime: 0,
    queryFn: async (): Promise<Menu> => {
      const servers = await api<Srv[]>("/api/mcp/servers");
      return Promise.all(servers.filter((s) => s.enabled).map(async (srv) => ({ srv, tools: await api<Tool[]>(`/api/mcp/servers/${srv.id}/tools`).catch(() => []) })));
    },
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["mcp-menu"] }); qc.invalidateQueries({ queryKey: ["mcp-servers"] }); };
  const connect = useMutation({
    mutationFn: (id: string) => api<{ tools: number }>(`/api/mcp/servers/${id}/connect`, { method: "POST" }),
    onSuccess: (r) => { setMsg(`Connected · ${r.tools} tools found. Tick the ones the AI may use.`); refresh(); },
    onError: (e: Error) => { setMsg(e.message); refresh(); },
  });
  const patch = useMutation({
    mutationFn: (a: { id: string; b: object }) => api(`/api/mcp/tools/${a.id}`, { method: "PATCH", body: JSON.stringify(a.b) }),
    onSuccess: refresh,
  });
  const bulk = useMutation({
    mutationFn: (a: { sid: string; b: object }) => api(`/api/mcp/servers/${a.sid}/tools/bulk`, { method: "POST", body: JSON.stringify(a.b) }),
    onSuccess: refresh,
  });
  const active = on && count > 0;

  return (
    <div ref={root} className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        title={count ? `${count} MCP tool${count > 1 ? "s" : ""} enabled` : "Connect an MCP server and enable tools"}
        className={`h-9 flex items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] border transition ${active ? "border-cyan/40 text-cyan bg-cyan/10" : "border-transparent text-muted bg-white/[0.04] hover:bg-white/[0.08] hover:text-fg"}`}>
        <Plug size={15} />Tools{count ? ` · ${count}` : ""}
      </button>
      {open && (
        <div role="dialog" aria-label="MCP tools" className="absolute bottom-full left-0 mb-2 z-50 w-[min(26rem,calc(100vw-1.5rem))] max-h-[min(60vh,32rem)] overflow-y-auto rounded-xl border border-line bg-card shadow-2xl shadow-black/50 p-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div><div className="font-medium text-sm">MCP tools</div><div className="text-xs text-muted">The AI can call tools you enable here.</div></div>
            <label className="flex items-center gap-2 text-xs text-muted cursor-pointer select-none">
              Use in chat
              <button type="button" role="switch" aria-checked={on} onClick={() => setOn(!on)}
                className={`relative w-9 h-5 rounded-full transition ${on ? "bg-cyan" : "bg-white/15"}`}>
                <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${on ? "left-[1.1rem]" : "left-0.5"}`} /></button>
            </label>
          </div>
          {msg && <p className="text-xs text-warn">{msg}</p>}
          {menu.isLoading && <p className="text-xs text-muted flex items-center gap-2"><Loader2 size={13} className="animate-spin" />Loading…</p>}
          {menu.data?.length === 0 && (
            <p className="text-sm text-muted">No MCP servers yet. <Link href="/mcp" className="text-cyan hover:underline">Add one in MCP Hub</Link>.</p>)}
          {menu.data?.map(({ srv, tools }) => (
            <div key={srv.id} className="rounded-lg border border-line/70">
              <div className="flex items-center gap-2 px-3 py-2">
                <span className={`size-2 rounded-full ${srv.status === "connected" ? "bg-ok" : srv.status === "failed" ? "bg-err" : "bg-muted/60"}`} />
                <span className="text-sm font-medium truncate flex-1">{srv.name}</span>
                {tools.length > 0 && (
                  <button type="button" onClick={() => bulk.mutate({ sid: srv.id, b: { enabled: tools.some((t) => !t.enabled) } })}
                    className="text-[0.6875rem] text-muted hover:text-cyan">
                    {tools.some((t) => !t.enabled) ? "Enable all" : "Disable all"}
                  </button>
                )}
                {srv.status !== "connected" && (
                  <button onClick={() => { setMsg(""); connect.mutate(srv.id); }} disabled={connect.isPending}
                    className="text-xs text-cyan hover:underline disabled:opacity-50">{connect.isPending && connect.variables === srv.id ? "Connecting…" : "Connect"}</button>)}
              </div>
              {srv.status === "failed" && srv.last_error && <p className="px-3 pb-2 text-xs text-err break-words">{srv.last_error.slice(0, 220)}</p>}
              {tools.length === 0 && srv.status === "connected" && <p className="px-3 pb-2 text-xs text-muted">No tools found.</p>}
              {tools.length === 0 && srv.status !== "connected" && srv.status !== "failed" && <p className="px-3 pb-2 text-xs text-muted">Connect to load tools.</p>}
              <div className="divide-y divide-line/50">
                {tools.map((t) => (
                  <div key={t.id} className="flex items-start gap-2.5 px-3 py-2">
                    <input type="checkbox" aria-label={`Enable ${t.name}`} checked={t.enabled} onChange={(e) => patch.mutate({ id: t.id, b: { enabled: e.target.checked } })} className="mt-1 accent-[var(--cyan)]" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[0.8125rem] mono truncate">{t.name}</div>
                      {t.description && <div className="text-xs text-muted line-clamp-2">{t.description}</div>}
                    </div>
                    {t.enabled && (
                      <button type="button" title={t.requires_approval ? "Asks you before each call (click to run without asking)" : "Runs without asking (click to ask first)"}
                        onClick={() => patch.mutate({ id: t.id, b: { requires_approval: !t.requires_approval } })}
                        className={`shrink-0 flex items-center gap-1 text-[0.6875rem] rounded-md border px-1.5 py-0.5 ${t.requires_approval ? "border-warn/40 text-warn" : "border-line text-muted"}`}>
                        <ShieldCheck size={12} />{t.requires_approval ? "Ask first" : "Auto"}</button>)}
                  </div>))}
              </div>
            </div>))}
          <div className="text-xs text-muted"><Link href="/mcp" className="hover:text-fg underline">Manage servers in MCP Hub</Link></div>
        </div>)}
    </div>
  );
}
