"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Eye, EyeOff, Trash2, Plug } from "lucide-react";
import { api } from "@/lib/api";
import { Select } from "@/components/ui/Select";

type Prov = { id: string; name: string; kind: string; base_url: string; api_key_masked: string; has_key: boolean; enabled: boolean; free_only: boolean; default_model: string | null };
const KINDS: Record<string, string> = { ollama: "http://localhost:11434/v1", groq: "https://api.groq.com/openai/v1", openrouter: "https://openrouter.ai/api/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai", huggingface: "https://router.huggingface.co/v1", custom: "" };
const inp = "rounded-lg bg-bg border border-line px-2 py-1.5 text-sm outline-none focus:border-cyan";

export default function Settings() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["providers"], queryFn: () => api<Prov[]>("/api/models/providers") });
  const [f, setF] = useState({ name: "", kind: "ollama", base_url: KINDS.ollama, api_key: "" });
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["providers"] }); qc.invalidateQueries({ queryKey: ["avail"] }); };
  const add = useMutation({ mutationFn: () => api("/api/models/providers", { method: "POST", body: JSON.stringify({ ...f, name: f.name || f.kind, api_key: f.api_key || null }) }),
    onSuccess: () => { setF({ ...f, name: "", api_key: "" }); setErr(""); refresh(); }, onError: (e: Error) => setErr(e.message) });
  const patch = useMutation({ mutationFn: (a: { id: string; b: object }) => api(`/api/models/providers/${a.id}`, { method: "PATCH", body: JSON.stringify(a.b) }), onSuccess: refresh });
  const del = useMutation({ mutationFn: (id: string) => api(`/api/models/providers/${id}`, { method: "DELETE" }), onSuccess: refresh });
  async function test(id: string) {
    setMsg((m) => ({ ...m, [id]: "Testing…" }));
    const r = await api<{ ok: boolean; model_count?: number; error?: string }>(`/api/models/providers/${id}/test`, { method: "POST" });
    setMsg((m) => ({ ...m, [id]: r.ok ? `Connected · ${r.model_count} models` : r.error ?? "Failed" }));
  }
  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-xl sm:text-2xl font-semibold">Settings</h1>
      <TavilyKey />
      <h2 className="text-lg font-medium">AI Providers</h2>
      <section className="glass p-4 space-y-3">
        <h2 className="text-xs uppercase tracking-widest text-muted">Add provider</h2>
        <div className="grid sm:grid-cols-2 gap-2">
          <Select value={f.kind} onChange={(v) => setF({ ...f, kind: v, base_url: KINDS[v] })} options={Object.keys(KINDS).map((k) => ({ value: k, label: k }))} />
          <input placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inp} />
          <input placeholder="Base URL" value={f.base_url} onChange={(e) => setF({ ...f, base_url: e.target.value })} className={`${inp} sm:col-span-2 mono`} />
          <input placeholder={f.kind === "ollama" ? "API key (not needed)" : "API key"} type="password" value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })} className={`${inp} sm:col-span-2`} />
        </div>
        {f.kind === "ollama" && <p className="text-xs text-muted">Install Ollama, then run <span className="mono">ollama pull llama3.2</span>. No cost, runs locally.</p>}
        {err && <p className="text-xs text-err" role="alert">{err}</p>}
        <button onClick={() => add.mutate()} className="rounded-lg bg-cyan text-bg px-4 py-2 text-sm">Add provider</button>
      </section>
      <section className="space-y-3">
        {data?.length === 0 && <p className="text-sm text-muted">No providers yet.</p>}
        {data?.map((p) => (
          <div key={p.id} className="glass p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="min-w-0"><span className="font-medium">{p.name}</span> <span className="mono text-xs text-muted">{p.kind}</span></div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <label className="flex gap-1 items-center"><input type="checkbox" checked={p.enabled} onChange={(e) => patch.mutate({ id: p.id, b: { enabled: e.target.checked } })} />Enabled</label>
                <label className="flex gap-1 items-center" title="Block models not known to be free/local"><input type="checkbox" checked={p.free_only} onChange={(e) => patch.mutate({ id: p.id, b: { free_only: e.target.checked } })} />Free/local only</label>
                <button aria-label="Test" onClick={() => test(p.id)} className="text-cyan flex gap-1 items-center"><Plug size={14} />Test</button>
                <button aria-label="Delete" onClick={() => confirm(`Delete ${p.name}?`) && del.mutate(p.id)} className="text-err"><Trash2 size={14} /></button>
              </div>
            </div>
            <div className="mono text-xs text-muted break-anywhere">{p.base_url} {p.has_key && `· key ${p.api_key_masked}`}</div>
            {msg[p.id] && <div className="text-xs">{msg[p.id]}</div>}
          </div>
        ))}
      </section>
    </div>
  );
}

function TavilyKey() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["secrets"], queryFn: () => api<Record<string, { set: boolean; masked: string }>>("/api/settings/secrets") });
  const [v, setV] = useState(""); const [m, setM] = useState("");
  const [full, setFull] = useState<string | null>(null); const [copied, setCopied] = useState(false);
  const save = useMutation({ mutationFn: () => api("/api/settings/secrets/tavily_api_key", { method: "PUT", body: JSON.stringify({ value: v }) }),
    onSuccess: () => { setV(""); setFull(null); setM("Saved."); qc.invalidateQueries({ queryKey: ["secrets"] }); }, onError: (e: Error) => setM(e.message) });
  async function test() { setM("Testing…"); try { const r = await api<{ results: unknown[] }>("/api/web-search", { method: "POST", body: JSON.stringify({ query: "test", max_results: 1 }) }); setM(`Tavily works (${r.results.length} result).`); } catch (e) { setM((e as Error).message); } }
  const t = data?.tavily_api_key;
  async function toggle() {
    if (full) { setFull(null); return; }
    try { setFull((await api<{ value: string }>("/api/settings/secrets/tavily_api_key/reveal")).value); } catch (e) { setM((e as Error).message); }
  }
  async function copy() {
    try { const k = full ?? (await api<{ value: string }>("/api/settings/secrets/tavily_api_key/reveal")).value; await navigator.clipboard.writeText(k); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { setM("Could not copy."); }
  }
  return (
    <section className="glass p-4 space-y-2">
      <h2 className="text-xs uppercase tracking-widest text-muted">Web search · Tavily</h2>
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className={`size-2 rounded-full ${t?.set ? "bg-ok" : "bg-muted/50"}`} />{t?.set ? "Connected" : "Not connected"} · Get a free key at tavily.com
      </div>
      {t?.set && (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2">
          <span className="text-xs text-muted shrink-0">Current key</span>
          <code className="mono text-sm flex-1 truncate select-all">{full ?? t.masked}</code>
          <button type="button" aria-label={full ? "Hide key" : "Show key"} title={full ? "Hide key" : "Show key"} onClick={toggle} className="text-muted hover:text-fg">{full ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          <button type="button" aria-label="Copy key" title="Copy key" onClick={copy} className="text-muted hover:text-fg">{copied ? <Check size={16} className="text-ok" /> : <Copy size={16} />}</button>
        </div>)}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <input type="password" placeholder={t?.set ? "Paste a new key to replace it (tvly-…)" : "tvly-…"} value={v} onChange={(e) => setV(e.target.value)} className={`${inp} flex-1 min-w-0`} />
        <div className="flex gap-2">
          <button onClick={() => save.mutate()} disabled={v.length < 4} className="rounded-lg bg-cyan text-bg px-4 py-1.5 text-sm disabled:opacity-40">Save</button>
          <button onClick={test} disabled={!t?.set} className="glass px-3 py-1.5 text-sm disabled:opacity-40">Test</button>
        </div>
      </div>
      {m && <p className="text-xs">{m}</p>}
    </section>
  );
}
