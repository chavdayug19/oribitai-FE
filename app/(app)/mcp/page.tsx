"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plug, PlugZap, Trash2, RefreshCw, Play } from "lucide-react";
import { api } from "@/lib/api";
import { Select } from "@/components/ui/Select";

type Server = { id: string; name: string; description: string | null; transport: string; url: string | null; command: string | null; args: string[];
  enabled: boolean; status: string; last_error: string | null; last_connected_at: string | null; mode_only: boolean; has_auth: boolean; tools: number; enabled_tools: number };
type Tool = { id: string; name: string; description: string | null; input_schema: { properties?: Record<string, { type?: string }>; required?: string[] }; enabled: boolean; requires_approval: boolean };
type Exec = { id: string; tool: string; arguments: object; result: string; status: string; duration_ms: number; created_at: string };

const inp = "rounded-lg bg-bg border border-line px-2 py-1.5 text-sm outline-none focus:border-cyan";
const dot: Record<string, string> = { connected: "bg-ok", disconnected: "bg-muted", failed: "bg-err" };

export default function McpHub() {
  const qc = useQueryClient();
  const servers = useQuery({ queryKey: ["mcp"], queryFn: () => api<Server[]>("/api/mcp/servers") });
  const execs = useQuery({ queryKey: ["mcp-exec"], queryFn: () => api<Exec[]>("/api/mcp/executions") });
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ name: "", transport: "streamable_http", url: "", bearer_token: "", mode_only: false });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["mcp"] }); qc.invalidateQueries({ queryKey: ["mcp-tools"] }); qc.invalidateQueries({ queryKey: ["mcp-exec"] }); };

  async function act(id: string, path: string, method = "POST") {
    setBusy(id); setErr("");
    try { await api(`/api/mcp/servers/${id}/${path}`, { method }); } catch (e) { setErr((e as Error).message); }
    setBusy(null); refresh();
  }
  const add = useMutation({
    mutationFn: () => api("/api/mcp/servers", { method: "POST", body: JSON.stringify({ name: f.name || "MCP server", transport: f.transport, url: f.url || null, bearer_token: f.bearer_token || null, mode_only: f.mode_only }) }),
    onSuccess: () => { setF({ ...f, name: "", url: "", bearer_token: "" }); setErr(""); refresh(); }, onError: (e: Error) => setErr(e.message) });
  const addPlaywright = useMutation({
    mutationFn: () => api("/api/mcp/servers", { method: "POST", body: JSON.stringify({ name: "Playwright", description: "Browser automation. Only runs via /browser command or Browser mode.", transport: "stdio", command: "npx", args: ["-y", "@playwright/mcp@latest", "--headless"], mode_only: true, timeout_s: 120 }) }),
    onSuccess: refresh, onError: (e: Error) => setErr(e.message) });
  const del = useMutation({ mutationFn: (id: string) => api(`/api/mcp/servers/${id}`, { method: "DELETE" }), onSuccess: refresh });

  const list = servers.data ?? [];
  const connected = list.filter((s) => s.status === "connected").length;
  return (
    <div className="space-y-6">
      <div><h1 className="text-xl sm:text-2xl font-semibold">MCP Hub</h1><p className="text-sm text-muted">Connect MCP servers, review discovered tools, enable only what you trust.</p></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {[["Servers", list.length], ["Connected", connected], ["Tools", list.reduce((a, s) => a + s.tools, 0)], ["Enabled tools", list.reduce((a, s) => a + s.enabled_tools, 0)]].map(([l, v]) => (
          <div key={l} className="glass p-3.5 sm:p-4"><div className="text-[0.6875rem] sm:text-xs uppercase tracking-widest text-muted">{l}</div><div className="mono text-xl sm:text-2xl">{v}</div></div>))}
      </div>
      {err && <p role="alert" className="text-sm text-err">{err}</p>}

      <section className="glass p-4 space-y-3">
        <h2 className="text-xs uppercase tracking-widest text-muted">Add server</h2>
        <div className="grid sm:grid-cols-2 gap-2">
          <input placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inp} />
          <Select value={f.transport} onChange={(v) => setF({ ...f, transport: v })} options={[{ value: "streamable_http", label: "Streamable HTTP" }, { value: "sse", label: "SSE" }]} />
          <input placeholder="https://server.example.com/mcp" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} className={`${inp} mono sm:col-span-2`} />
          <input type="password" placeholder="Bearer token (optional, stored encrypted)" value={f.bearer_token} onChange={(e) => setF({ ...f, bearer_token: e.target.value })} className={`${inp} sm:col-span-2`} />
        </div>
        <label className="text-xs flex gap-2 items-center"><input type="checkbox" checked={f.mode_only} onChange={(e) => setF({ ...f, mode_only: e.target.checked })} />Use only via explicit command/mode</label>
        <div className="flex gap-2">
          <button onClick={() => add.mutate()} disabled={!f.url} className="rounded-lg bg-cyan text-bg px-4 py-2 text-sm disabled:opacity-40">Add remote server</button>
          <button onClick={() => addPlaywright.mutate()} disabled={list.some((s) => s.name === "Playwright")} className="glass px-4 py-2 text-sm disabled:opacity-40">+ Playwright (local browser)</button>
        </div>
      </section>

      {servers.isLoading && <p className="text-sm text-muted">Loading…</p>}
      {!servers.isLoading && list.length === 0 && <p className="text-sm text-muted">No servers yet.</p>}
      <div className="space-y-3">
        {list.map((s) => (
          <div key={s.id} className="glass p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0"><span className={`size-2 shrink-0 rounded-full ${dot[s.status]}`} /><span className="font-medium truncate">{s.name}</span>
                <span className="mono text-xs text-muted">{s.transport}</span>{s.mode_only && <span className="text-[0.685rem] border border-violet/50 text-violet rounded px-1 whitespace-nowrap">command/mode only</span>}</div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                {s.status === "connected"
                  ? <button disabled={busy === s.id} onClick={() => act(s.id, "disconnect")} className="flex gap-1 items-center text-warn whitespace-nowrap"><PlugZap size={14} />Disconnect</button>
                  : <button disabled={busy === s.id} onClick={() => act(s.id, "connect")} className="flex gap-1 items-center text-cyan whitespace-nowrap"><Plug size={14} />{busy === s.id ? "Connecting…" : "Connect"}</button>}
                <button aria-label="Rediscover" disabled={s.status !== "connected"} onClick={() => act(s.id, "discover-tools")} className="text-muted disabled:opacity-30"><RefreshCw size={14} /></button>
                <button aria-label="Delete" onClick={() => confirm(`Delete ${s.name}?`) && del.mutate(s.id)} className="text-err"><Trash2 size={14} /></button>
              </div>
            </div>
            <div className="mono text-xs text-muted break-anywhere">{s.url ?? `${s.command} ${s.args.join(" ")}`} · {s.tools} tools ({s.enabled_tools} enabled){s.has_auth && " · auth set"}</div>
            {s.last_error && <p className="text-xs text-err">{s.last_error}</p>}
            {s.tools > 0 && <button onClick={() => setOpen(open === s.id ? null : s.id)} className="text-xs text-cyan">{open === s.id ? "Hide tools" : "Show tools"}</button>}
            {open === s.id && <Tools server={s} onChange={refresh} />}
          </div>))}
      </div>

      <section className="glass p-4"><h2 className="text-xs uppercase tracking-widest text-muted mb-3">Execution log</h2>
        {execs.data?.length === 0 && <p className="text-sm text-muted">No tool executions yet.</p>}
        <div className="divide-y divide-line">{execs.data?.map((e) => (
          <details key={e.id} className="py-2"><summary className="cursor-pointer text-sm flex flex-wrap items-center gap-x-3 gap-y-1"><span className={e.status === "success" ? "text-ok" : "text-err"}>●</span><span className="mono">{e.tool}</span>
            <span className="mono text-xs text-muted">{e.duration_ms} ms · {new Date(e.created_at).toLocaleString()}</span></summary>
            <pre className="mono text-xs text-muted whitespace-pre-wrap mt-2">{JSON.stringify(e.arguments)}{"\n"}{e.result}</pre></details>))}</div>
      </section>
    </div>
  );
}

function Tools({ server, onChange }: { server: Server; onChange: () => void }) {
  const { data } = useQuery({ queryKey: ["mcp-tools", server.id], queryFn: () => api<Tool[]>(`/api/mcp/servers/${server.id}/tools`) });
  const [args, setArgs] = useState<Record<string, string>>({});
  const [res, setRes] = useState<Record<string, string>>({});
  const qc = useQueryClient();
  async function patch(t: Tool, b: object) { await api(`/api/mcp/tools/${t.id}`, { method: "PATCH", body: JSON.stringify(b) }); qc.invalidateQueries({ queryKey: ["mcp-tools", server.id] }); onChange(); }
  async function run(t: Tool) {
    let a: object = {};
    try { a = args[t.id] ? JSON.parse(args[t.id]) : {}; } catch { setRes({ ...res, [t.id]: "Arguments must be valid JSON." }); return; }
    setRes({ ...res, [t.id]: "Running…" });
    try { const r = await api<{ status: string; result: string; duration_ms: number }>(`/api/mcp/tools/${t.id}/execute`, { method: "POST", body: JSON.stringify({ arguments: a }) }); setRes({ ...res, [t.id]: `${r.status} · ${r.duration_ms} ms\n${r.result}` }); }
    catch (e) { setRes({ ...res, [t.id]: (e as Error).message }); }
    onChange();
  }
  return (
    <div className="divide-y divide-line border-t border-line">
      {data?.map((t) => (
        <div key={t.id} className="py-2 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
            <div className="min-w-0 flex-1"><span className="mono text-sm">{t.name}</span><div className="text-xs text-muted truncate">{t.description}</div></div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs shrink-0">
              <label className="flex gap-1 items-center"><input type="checkbox" checked={t.enabled} onChange={(e) => patch(t, { enabled: e.target.checked })} />Enabled</label>
              <label className="flex gap-1 items-center"><input type="checkbox" checked={t.requires_approval} onChange={(e) => patch(t, { requires_approval: e.target.checked })} />Approval</label>
            </div>
          </div>
          {t.enabled && (
            <div className="flex flex-col sm:flex-row gap-2 sm:items-start">
              <input placeholder={`args JSON, e.g. ${JSON.stringify(Object.fromEntries(Object.keys(t.input_schema.properties ?? {}).slice(0, 2).map((k) => [k, "…"])))}`} value={args[t.id] ?? ""}
                onChange={(e) => setArgs({ ...args, [t.id]: e.target.value })} className={`${inp} mono text-xs flex-1 min-w-0`} />
              <button onClick={() => run(t)} className="glass px-3 py-1.5 text-xs flex gap-1 items-center justify-center shrink-0"><Play size={12} />Run</button>
            </div>)}
          {res[t.id] && <pre className="mono text-xs text-muted whitespace-pre-wrap max-h-48 overflow-auto">{res[t.id]}</pre>}
        </div>))}
    </div>
  );
}
