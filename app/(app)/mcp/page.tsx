"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plug, PlugZap, Trash2, RefreshCw, Play, Plus, Pencil, Check, X } from "lucide-react";
import { api } from "@/lib/api";
import { Select } from "@/components/ui/Select";

type Server = { id: string; name: string; description: string | null; transport: string; url: string | null; command: string | null; args: string[];
  enabled: boolean; timeout_s: number; status: string; last_error: string | null; last_connected_at: string | null; mode_only: boolean; has_auth: boolean; header_keys?: string[]; tools: number; enabled_tools: number };
type Tool = { id: string; name: string; description: string | null; input_schema: { properties?: Record<string, { type?: string }>; required?: string[] }; enabled: boolean; requires_approval: boolean };
type Exec = { id: string; tool: string; arguments: object; result: string; status: string; duration_ms: number; created_at: string };
type HeaderRow = { key: string; value: string };

const inp = "rounded-lg bg-bg border border-line px-2 py-1.5 text-sm outline-none focus:border-cyan";
const dot: Record<string, string> = { connected: "bg-ok", disconnected: "bg-muted", failed: "bg-err" };
const TRANSPORTS = [
  { value: "auto", label: "Auto (Streamable HTTP → SSE)" },
  { value: "streamable_http", label: "Streamable HTTP" },
  { value: "sse", label: "SSE" },
];
const PRESETS = [
  { label: "Render", name: "Render", transport: "streamable_http", url: "https://mcp.render.com/mcp", hint: "Render API key (Bearer)" },
  { label: "Vercel", name: "Vercel", transport: "streamable_http", url: "https://mcp.vercel.com", hint: "Vercel token (Bearer)" },
  { label: "Context7", name: "Context7", transport: "streamable_http", url: "https://mcp.context7.com/mcp", hint: "Optional CONTEXT7_API_KEY header" },
  { label: "GitHub", name: "GitHub", transport: "streamable_http", url: "https://api.githubcopilot.com/mcp/", hint: "GitHub PAT (Bearer)" },
];

function toHeaderMap(rows: HeaderRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) {
    const k = r.key.trim();
    const v = r.value.trim();
    if (k && v) out[k] = v;
  }
  return out;
}

export default function McpHub() {
  const qc = useQueryClient();
  const servers = useQuery({ queryKey: ["mcp"], queryFn: () => api<Server[]>("/api/mcp/servers") });
  const execs = useQuery({ queryKey: ["mcp-exec"], queryFn: () => api<Exec[]>("/api/mcp/executions") });
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [addMode, setAddMode] = useState<"form" | "json">("form");
  const [jsonText, setJsonText] = useState("");
  const [f, setF] = useState({ name: "", transport: "auto", url: "", bearer_token: "", timeout_s: 60, mode_only: false });
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [ef, setEf] = useState({ name: "", transport: "auto", url: "", bearer_token: "", timeout_s: 60, mode_only: false });
  const [eHeaders, setEHeaders] = useState<HeaderRow[]>([]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["mcp"] }); qc.invalidateQueries({ queryKey: ["mcp-tools"] }); qc.invalidateQueries({ queryKey: ["mcp-exec"] }); };

  async function act(id: string, path: string, method = "POST") {
    setBusy(id); setErr("");
    try {
      const r = await api<{ ok?: boolean; error?: string }>(`/api/mcp/servers/${id}/${path}`, { method });
      if (r && r.ok === false && r.error) setErr(r.error);
    } catch (e) { setErr((e as Error).message); }
    setBusy(null); refresh();
  }
  const add = useMutation({
    mutationFn: async () => {
      const srv = await api<Server>("/api/mcp/servers", {
        method: "POST",
        body: JSON.stringify({
          name: f.name || "MCP server",
          transport: f.transport,
          url: f.url.trim() || null,
          bearer_token: f.bearer_token.trim() || null,
          headers: toHeaderMap(headers),
          timeout_s: Number(f.timeout_s) || 60,
          mode_only: f.mode_only,
        }),
      });
      await api(`/api/mcp/servers/${srv.id}/connect`, { method: "POST" }).catch(() => null);
      return srv;
    },
    onSuccess: () => { setF({ name: "", transport: "auto", url: "", bearer_token: "", timeout_s: 60, mode_only: false }); setHeaders([]); setErr(""); refresh(); },
    onError: (e: Error) => setErr(e.message),
  });
  const importJson = useMutation({
    mutationFn: async () => {
      let parsed: unknown;
      try { parsed = JSON.parse(jsonText); } catch { throw new Error("Invalid JSON."); }
      const r = await api<{ created: Server[]; skipped: { name: string; reason: string }[] }>("/api/mcp/import", {
        method: "POST",
        body: JSON.stringify({ config: parsed }),
      });
      await Promise.all(r.created.map((s) => api(`/api/mcp/servers/${s.id}/connect`, { method: "POST" }).catch(() => null)));
      return r;
    },
    onSuccess: (r) => {
      setJsonText("");
      setErr(r.skipped.length ? `Imported ${r.created.length}, skipped ${r.skipped.length}: ${r.skipped.map((x) => `${x.name} (${x.reason})`).join("; ")}` : "");
      refresh();
    },
    onError: (e: Error) => setErr(e.message),
  });
  const saveEdit = useMutation({
    mutationFn: (id: string) => {
      const payload: Record<string, unknown> = {
        name: ef.name.trim() || "MCP server",
        transport: ef.transport,
        url: ef.url.trim() || null,
        timeout_s: Number(ef.timeout_s) || 60,
        mode_only: ef.mode_only,
      };
      if (ef.bearer_token.trim()) payload.bearer_token = ef.bearer_token.trim();
      const hdrMap = toHeaderMap(eHeaders);
      if (Object.keys(hdrMap).length > 0) payload.headers = hdrMap;
      return api(`/api/mcp/servers/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
    },
    onSuccess: () => { setEditing(null); setErr(""); refresh(); },
    onError: (e: Error) => setErr(e.message),
  });
  const addPlaywright = useMutation({
    mutationFn: () => api("/api/mcp/servers", { method: "POST", body: JSON.stringify({ name: "Playwright", description: "Browser automation via @playwright/mcp.", transport: "stdio", command: "npx", args: ["-y", "@playwright/mcp@latest", "--headless"], mode_only: false, timeout_s: 120 }) }),
    onSuccess: refresh, onError: (e: Error) => setErr(e.message) });
  const del = useMutation({ mutationFn: (id: string) => api(`/api/mcp/servers/${id}`, { method: "DELETE" }), onSuccess: refresh });

  function startEdit(s: Server) {
    setEditing(s.id);
    setEf({ name: s.name, transport: s.transport, url: s.url ?? "", bearer_token: "", timeout_s: s.timeout_s || 60, mode_only: s.mode_only });
    setEHeaders([]);
  }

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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs uppercase tracking-widest text-muted">Add remote server</h2>
            <div className="flex rounded-lg border border-line text-xs overflow-hidden">
              <button type="button" onClick={() => setAddMode("form")} className={`px-2 py-0.5 ${addMode === "form" ? "bg-cyan text-bg" : "text-muted"}`}>Form</button>
              <button type="button" onClick={() => setAddMode("json")} className={`px-2 py-0.5 ${addMode === "json" ? "bg-cyan text-bg" : "text-muted"}`}>Paste JSON</button>
            </div>
          </div>
          {addMode === "form" && (
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button key={p.label} type="button" title={p.hint}
                  onClick={() => setF({ ...f, name: p.name, transport: p.transport, url: p.url })}
                  className="text-xs rounded-md border border-line px-2 py-0.5 text-muted hover:text-ink hover:border-cyan">
                  + {p.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {addMode === "json" ? (
          <div className="space-y-2">
            <textarea rows={6} value={jsonText} onChange={(e) => setJsonText(e.target.value)}
              placeholder={'{\n  "mcpServers": {\n    "render": {\n      "url": "https://mcp.render.com/mcp",\n      "headers": { "Authorization": "Bearer YOUR_KEY" }\n    }\n  }\n}'}
              className={`${inp} mono text-xs w-full`} />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => importJson.mutate()} disabled={!jsonText.trim() || importJson.isPending} className="rounded-lg bg-cyan text-bg px-4 py-2 text-sm disabled:opacity-40">
                {importJson.isPending ? "Importing & connecting…" : "Import & connect"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 gap-2">
              <input placeholder="Name (e.g. Render, Notion, Linear)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inp} />
              <Select value={f.transport} onChange={(v) => setF({ ...f, transport: v })} options={TRANSPORTS} />
              <input placeholder="https://server.example.com/mcp" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} className={`${inp} mono sm:col-span-2`} />
              <input type="password" placeholder="Bearer token (optional, stored encrypted)" value={f.bearer_token} onChange={(e) => setF({ ...f, bearer_token: e.target.value })} className={inp} />
              <input type="number" min={5} max={300} placeholder="Timeout (s)" value={f.timeout_s} onChange={(e) => setF({ ...f, timeout_s: Number(e.target.value) })} className={inp} />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">Custom HTTP headers (optional, e.g. X-API-Key, x-goog-api-key)</span>
                <button type="button" onClick={() => setHeaders([...headers, { key: "", value: "" }])} className="text-xs text-cyan flex items-center gap-1">
                  <Plus size={12} />Add header
                </button>
              </div>
              {headers.map((h, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <input placeholder="Header name" value={h.key} onChange={(e) => setHeaders(headers.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} className={`${inp} mono text-xs`} />
                  <input type="password" placeholder="Header value (stored encrypted)" value={h.value} onChange={(e) => setHeaders(headers.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} className={`${inp} mono text-xs`} />
                  <button type="button" aria-label="Remove header" onClick={() => setHeaders(headers.filter((_, j) => j !== i))} className="text-err px-1"><X size={14} /></button>
                </div>
              ))}
            </div>
            <label className="text-xs flex gap-2 items-center"><input type="checkbox" checked={f.mode_only} onChange={(e) => setF({ ...f, mode_only: e.target.checked })} />Use only via explicit command/mode</label>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => add.mutate()} disabled={!f.url.trim() || add.isPending} className="rounded-lg bg-cyan text-bg px-4 py-2 text-sm disabled:opacity-40">
                {add.isPending ? "Connecting…" : "Add & connect"}
              </button>
              <button onClick={() => addPlaywright.mutate()} disabled={list.some((s) => s.name === "Playwright")} className="glass px-4 py-2 text-sm disabled:opacity-40">+ Playwright (local browser)</button>
            </div>
          </>
        )}
      </section>

      {servers.isLoading && <p className="text-sm text-muted">Loading…</p>}
      {!servers.isLoading && list.length === 0 && <p className="text-sm text-muted">No servers yet.</p>}
      <div className="space-y-3">
        {list.map((s) => (
          <div key={s.id} className="glass p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0"><span className={`size-2 shrink-0 rounded-full ${dot[s.status]}`} /><span className="font-medium truncate">{s.name}</span>
                <span className="mono text-xs text-muted">{s.transport}</span>
                <button type="button" onClick={async () => { await api(`/api/mcp/servers/${s.id}`, { method: "PATCH", body: JSON.stringify({ mode_only: !s.mode_only }) }); refresh(); }}
                  title={s.mode_only ? "Currently restricted to command/mode only — click to allow in normal Chat" : "Active in normal Chat — click to restrict"}
                  className={`text-[0.685rem] rounded px-1.5 py-0.5 border whitespace-nowrap transition ${s.mode_only ? "border-violet/50 text-violet bg-violet/10" : "border-ok/40 text-ok bg-ok/10"}`}>
                  {s.mode_only ? "command/mode only (click to enable in chat)" : "active in chat"}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                {s.status === "connected"
                  ? <button disabled={busy === s.id} onClick={() => act(s.id, "disconnect")} className="flex gap-1 items-center text-warn whitespace-nowrap"><PlugZap size={14} />Disconnect</button>
                  : <button disabled={busy === s.id} onClick={() => act(s.id, "connect")} className="flex gap-1 items-center text-cyan whitespace-nowrap"><Plug size={14} />{busy === s.id ? "Connecting…" : "Connect"}</button>}
                <button disabled={busy === s.id} onClick={() => act(s.id, "test")} className="text-muted hover:text-ink whitespace-nowrap">Test</button>
                <button aria-label="Rediscover" disabled={s.status !== "connected"} onClick={() => act(s.id, "discover-tools")} className="text-muted disabled:opacity-30"><RefreshCw size={14} /></button>
                {s.transport !== "stdio" && <button aria-label="Edit" onClick={() => editing === s.id ? setEditing(null) : startEdit(s)} className="text-muted hover:text-ink"><Pencil size={14} /></button>}
                <button aria-label="Delete" onClick={() => confirm(`Delete ${s.name}?`) && del.mutate(s.id)} className="text-err"><Trash2 size={14} /></button>
              </div>
            </div>
            <div className="mono text-xs text-muted break-anywhere">
              {s.url ?? `${s.command} ${s.args.join(" ")}`} · {s.tools} tools ({s.enabled_tools} enabled)
              {s.has_auth && ` · auth set${s.header_keys?.length ? ` (${s.header_keys.join(", ")})` : ""}`}
            </div>
            {editing === s.id && (
              <div className="border-t border-line pt-3 space-y-2">
                <div className="grid sm:grid-cols-2 gap-2">
                  <input placeholder="Name" value={ef.name} onChange={(e) => setEf({ ...ef, name: e.target.value })} className={inp} />
                  <Select value={ef.transport} onChange={(v) => setEf({ ...ef, transport: v })} options={TRANSPORTS} />
                  <input placeholder="https://server.example.com/mcp" value={ef.url} onChange={(e) => setEf({ ...ef, url: e.target.value })} className={`${inp} mono sm:col-span-2`} />
                  <input type="password" placeholder="New Bearer token (leave blank to keep existing)" value={ef.bearer_token} onChange={(e) => setEf({ ...ef, bearer_token: e.target.value })} className={inp} />
                  <input type="number" min={5} max={300} placeholder="Timeout (s)" value={ef.timeout_s} onChange={(e) => setEf({ ...ef, timeout_s: Number(e.target.value) })} className={inp} />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted">Replace custom headers (optional)</span>
                    <button type="button" onClick={() => setEHeaders([...eHeaders, { key: "", value: "" }])} className="text-xs text-cyan flex items-center gap-1"><Plus size={12} />Add header</button>
                  </div>
                  {eHeaders.map((h, i) => (
                    <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                      <input placeholder="Header name" value={h.key} onChange={(e) => setEHeaders(eHeaders.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} className={`${inp} mono text-xs`} />
                      <input type="password" placeholder="Header value" value={h.value} onChange={(e) => setEHeaders(eHeaders.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} className={`${inp} mono text-xs`} />
                      <button type="button" onClick={() => setEHeaders(eHeaders.filter((_, j) => j !== i))} className="text-err px-1"><X size={14} /></button>
                    </div>
                  ))}
                </div>
                <label className="text-xs flex gap-2 items-center"><input type="checkbox" checked={ef.mode_only} onChange={(e) => setEf({ ...ef, mode_only: e.target.checked })} />Use only via explicit command/mode</label>
                <div className="flex gap-2">
                  <button onClick={() => saveEdit.mutate(s.id)} disabled={!ef.url.trim() || saveEdit.isPending} className="rounded-lg bg-cyan text-bg px-3 py-1 text-xs flex items-center gap-1 disabled:opacity-40"><Check size={12} />Save</button>
                  <button onClick={() => setEditing(null)} className="glass px-3 py-1 text-xs">Cancel</button>
                </div>
              </div>
            )}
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
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMsg, setBulkMsg] = useState("");
  const qc = useQueryClient();
  async function patch(t: Tool, b: object) { await api(`/api/mcp/tools/${t.id}`, { method: "PATCH", body: JSON.stringify(b) }); qc.invalidateQueries({ queryKey: ["mcp-tools", server.id] }); onChange(); }
  async function bulk(b: object, label: string) {
    setBulkBusy(true); setBulkMsg("");
    try {
      await api(`/api/mcp/servers/${server.id}/tools/bulk`, { method: "POST", body: JSON.stringify(b) });
      await qc.invalidateQueries({ queryKey: ["mcp-tools", server.id] });
      onChange();
      setBulkMsg(`✓ ${label}`);
    } finally { setBulkBusy(false); }
  }
  async function run(t: Tool) {
    let a: object = {};
    try { a = args[t.id] ? JSON.parse(args[t.id]) : {}; } catch { setRes({ ...res, [t.id]: "Arguments must be valid JSON." }); return; }
    setRes({ ...res, [t.id]: "Running…" });
    try { const r = await api<{ status: string; result: string; duration_ms: number }>(`/api/mcp/tools/${t.id}/execute`, { method: "POST", body: JSON.stringify({ arguments: a }) }); setRes({ ...res, [t.id]: `${r.status} · ${r.duration_ms} ms\n${r.result}` }); }
    catch (e) { setRes({ ...res, [t.id]: (e as Error).message }); }
    onChange();
  }
  const allEnabled = !!data?.length && data.every((t) => t.enabled);
  const allDisabled = !!data?.length && data.every((t) => !t.enabled);
  const allAuto = !!data?.length && data.every((t) => !t.requires_approval);
  const allApproval = !!data?.length && data.every((t) => t.requires_approval);
  const autoCount = data?.filter((t) => !t.requires_approval).length ?? 0;

  return (
    <div className="divide-y divide-line border-t border-line">
      {!!data?.length && (
        <div className="py-2.5 flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-line overflow-hidden">
            <button type="button" disabled={bulkBusy} onClick={() => bulk({ enabled: true }, "All tools enabled")}
              className={`px-2.5 py-1 transition disabled:opacity-50 ${allEnabled ? "bg-cyan/15 text-cyan font-medium" : "text-muted hover:text-fg"}`}>
              Enable all ({data.filter((t) => t.enabled).length}/{data.length})
            </button>
            <button type="button" disabled={bulkBusy} onClick={() => bulk({ enabled: false }, "All tools disabled")}
              className={`px-2.5 py-1 border-l border-line transition disabled:opacity-50 ${allDisabled ? "bg-white/10 text-fg font-medium" : "text-muted hover:text-fg"}`}>
              Disable all
            </button>
          </div>
          <div className="inline-flex rounded-lg border border-line overflow-hidden">
            <button type="button" disabled={bulkBusy} onClick={() => bulk({ requires_approval: false }, "All tools set to Auto-run")}
              className={`px-2.5 py-1 transition disabled:opacity-50 ${allAuto ? "bg-ok/15 text-ok font-medium" : "text-muted hover:text-fg"}`}>
              Auto-run all ({autoCount}/{data.length})
            </button>
            <button type="button" disabled={bulkBusy} onClick={() => bulk({ requires_approval: true }, "All tools set to Require approval")}
              className={`px-2.5 py-1 border-l border-line transition disabled:opacity-50 ${allApproval ? "bg-warn/15 text-warn font-medium" : "text-muted hover:text-fg"}`}>
              Require approval
            </button>
          </div>
          {bulkBusy && <span className="text-muted">Updating…</span>}
          {!bulkBusy && bulkMsg && <span className="text-ok">{bulkMsg}</span>}
        </div>
      )}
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
