"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Archive, BookOpen, Check, ChevronDown, ChevronRight, Copy, Download, Eye, FileText, Globe, Loader2, Plug, ShieldCheck, Menu, PanelLeftClose, PanelLeftOpen, Zap, MoreHorizontal, Pencil, Pin, Plus, RefreshCw, Search, Square, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { streamChat } from "@/lib/sse";
import { Stats, UsageInfo } from "@/components/chat/UsageInfo";
import { Markdown } from "@/components/chat/Markdown";
import { Logo } from "@/components/brand/Logo";
import { Select } from "@/components/ui/Select";

type GenFile = { file_id: string; filename: string; download_url: string; preview_url?: string };
type Conv = { id: string; title: string; pinned: boolean; archived: boolean };
type Msg = { id: string; role: "user" | "assistant"; content: string; model?: string | null; stats?: Stats | null; files?: GenFile[] };

type Avail = { provider_id: string; provider: string; error: string | null; models: { id: string; pricing: string }[] }[];

const SUGGESTIONS = [
  "Explain how retrieval-augmented generation works",
  "Write a Python function to merge two sorted lists",
  "Summarize the pros and cons of microservices",
  "Give me a 5-step plan to learn machine learning",
];
const PRICE: Record<string, string> = { local: "text-ok", free: "text-ok", "free-tier": "text-warn", paid: "text-err", unknown: "text-muted" };

export default function ChatPage() {
  const qc = useQueryClient();
  const [cid, setCid] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [status, setStatus] = useState("");
  const [browse, setBrowse] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [rag, setRag] = useState(false);
  const [toolLog, setToolLog] = useState<{ id: string; tool: string; args: unknown; state: "running" | "waiting" | "ok" | "failed"; preview?: string; ms?: number; t0: number }[]>([]);
  const [showActivity, setShowActivity] = useState(false);
  const [previewFile, setPreviewFile] = useState<{ filename: string; mode: string; text?: string; inline_url?: string; download_url: string } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { if (!busy) return; const i = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(i); }, [busy]);
  const [approval, setApproval] = useState<{ approval_id: string; id: string; tool: string; args: unknown; description?: string } | null>(null);
  async function answer(approve: boolean) {
    const a = approval; if (!a) return; setApproval(null);
    setToolLog((l) => l.map((t) => (t.id === a.id ? { ...t, state: approve ? "running" : "failed", preview: approve ? undefined : "Denied by you" } : t)));
    try { await api("/api/chat/approve", { method: "POST", body: JSON.stringify({ approval_id: a.approval_id, approve }) }); } catch (e) { setErr((e as Error).message); }
  }
  const [streaming, setStreaming] = useState(true);
  const [rail, setRail] = useState(true);  // chat-list sidebar: open on desktop by default, closed on small screens
  useEffect(() => {
    try { const v = localStorage.getItem("orbit.rail"); setRail(v === null ? window.innerWidth >= 1024 : v === "1"); } catch { setRail(window.innerWidth >= 1024); }
  }, []);
  const toggleRail = (v: boolean) => { setRail(v); try { localStorage.setItem("orbit.rail", v ? "1" : "0"); } catch { /* private mode */ } };
  const [copied, setCopied] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const epoch = useRef(0);  // bumps when the user switches/starts a chat, so late responses don't overwrite the new view
  const bottom = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  const convs = useQuery({ queryKey: ["convs"], queryFn: () => api<Conv[]>("/api/conversations") });
  const jobs = useQuery({
    queryKey: ["chat-jobs"],
    queryFn: () => api<{ conversation_id: string; running: boolean; status: string }[]>("/api/chat/jobs"),
    refetchInterval: (q) => (q.state.data?.some((job) => job.running) ? 3000 : false),
  });
  const runningSet = useMemo(() => new Set((jobs.data ?? []).filter((j) => j.running).map((j) => j.conversation_id)), [jobs.data]);
  const avail = useQuery({ queryKey: ["avail"], queryFn: () => api<Avail>("/api/models/available") });
  const options = useMemo(() => (avail.data ?? []).flatMap((p) => p.models.map((m) => ({ key: `${p.provider_id}|${m.id}`, provider: p.provider, id: m.id, pricing: m.pricing }))), [avail.data]);
  useEffect(() => { if (!sel && options[0]) setSel(options[0].key); }, [options, sel]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);
  useEffect(() => { const a = area.current; if (a) { a.style.height = "auto"; a.style.height = Math.min(a.scrollHeight, 200) + "px"; } }, [input]);
  useEffect(() => {
    if (!cid || !busy || abort.current) return;
    const t = setInterval(async () => {
      const j = await api<{ running: boolean; status: string; steps?: typeof toolLog }>(`/api/chat/jobs/${cid}`).catch(() => null);
      if (!j) return;
      if (j.steps) setToolLog(j.steps);
      if (j.running) { setStatus(j.status || "Running in background…"); return; }
      setBusy(false); setStatus("");
      setMsgs(await api<Msg[]>(`/api/conversations/${cid}/messages`));
      qc.invalidateQueries({ queryKey: ["chat-jobs"] });
      qc.invalidateQueries({ queryKey: ["convs"] });
    }, 2000);
    return () => clearInterval(t);
  }, [cid, busy, qc]);

  async function open(id: string) {
    epoch.current++;
    abort.current?.abort();
    abort.current = null;
    if (window.innerWidth < 1024) toggleRail(false);
    setCid(id); setErr(""); setToolLog([]); setShowActivity(false); setApproval(null); setEditing(null);
    const [loaded, j] = await Promise.all([
      api<Msg[]>(`/api/conversations/${id}/messages`),
      api<{ running: boolean; status: string; steps?: typeof toolLog }>(`/api/chat/jobs/${id}`).catch(() => ({ running: false, status: "", steps: [] })),
    ]);
    setMsgs(loaded);
    if (j.steps?.length) setToolLog(j.steps);
    setBusy(j.running);
    setStatus(j.running ? (j.status || "Running in background…") : "");
  }
  async function openPreview(f: GenFile) {
    if (!f.preview_url) { window.open(f.download_url, "_blank"); return; }
    try {
      const r = await fetch(f.preview_url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      setPreviewFile({ filename: d.filename || f.filename, mode: d.mode, text: d.text, inline_url: d.inline_url, download_url: f.download_url });
    } catch (e) { setErr((e as Error).message); }
  }
  const newChat = () => {
    epoch.current++;
    abort.current?.abort();
    abort.current = null;
    setCid(null); setMsgs([]); setErr(""); setStatus(""); setInput(""); setEditing(null); setBusy(false); setToolLog([]); setShowActivity(false); setApproval(null);
    qc.invalidateQueries({ queryKey: ["chat-jobs"] });
    area.current?.focus();
  };
  async function stopCurrent() {
    if (cid) await api(`/api/chat/jobs/${cid}/stop`, { method: "POST" }).catch(() => null);
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
    setStatus("Stopped");
    qc.invalidateQueries({ queryKey: ["chat-jobs"] });
  }
  useEffect(() => {  // sidebar "New Chat" button (works even when already on /chat)
    const h = () => newChat();
    window.addEventListener("orbit:new-chat", h);
    return () => window.removeEventListener("orbit:new-chat", h);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = useMutation({ mutationFn: (a: { id: string; b: object }) => api(`/api/conversations/${a.id}`, { method: "PATCH", body: JSON.stringify(a.b) }), onSuccess: () => qc.invalidateQueries({ queryKey: ["convs"] }) });
  const del = useMutation({ mutationFn: (id: string) => api(`/api/conversations/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => { qc.invalidateQueries({ queryKey: ["convs"] }); if (id === cid) newChat(); } });

  async function run(content: string | null, truncateFrom?: string) {
    if (!sel) { setErr("No model available. Add a provider in Settings."); return; }
    let id = cid;
    if (!id) { const c = await api<Conv>("/api/conversations", { method: "POST", body: "{}" }); id = c.id; setCid(id); }
    const [provider_id, model] = sel.split("|");
    const ep = epoch.current;
    setBusy(true); setErr(""); setStatus("Thinking…"); setToolLog([]); setShowActivity(false); setApproval(null);
    const keep = truncateFrom ? msgs.slice(0, msgs.findIndex((m) => m.id === truncateFrom)) : msgs;
    setMsgs([...keep, ...(content ? [{ id: "tmp-u", role: "user" as const, content }] : []), { id: "tmp-a", role: "assistant", content: "", model }]);
    abort.current = new AbortController();
    try {
      await streamChat({ conversation_id: id, provider_id, model, content, truncate_from: truncateFrom, browse, rag, stream: streaming, mcp: true }, (ev, d) => {
        if (ev === "chat.web_search.started") setStatus("Searching the web…");
        if (ev === "chat.browse.started") setStatus(`Opening ${new URL(d.url).hostname}…`);
        if (ev === "chat.browse.page") setStatus(`Read ${d.title.slice(0, 40)}`);
        if (ev === "chat.browse.error") setStatus(`Browse: ${d.message}`);
        if (ev === "chat.tool.call") { setToolLog((l) => [...l, { id: d.id, tool: d.tool, args: d.args, state: "running", t0: Date.now() }]); setStatus(`Running ${d.tool}…`); }
        if (ev === "chat.tool.approval") { setApproval(d); setToolLog((l) => l.map((t) => (t.id === d.id ? { ...t, state: "waiting" } : t))); setStatus(`Waiting approval: ${d.tool}`); }
        if (ev === "chat.tool.result") { setApproval(null); setToolLog((l) => l.map((t) => (t.id === d.id ? { ...t, state: d.ok ? "ok" : "failed", preview: d.preview, ms: d.ms } : t))); }
        if (ev === "chat.file.created") { setMsgs((m) => m.map((x) => (x.id === "tmp-a" ? { ...x, files: [...(x.files ?? []).filter((f) => f.file_id !== d.file_id), d] } : x))); }
        if (ev === "chat.tool.error") setErr(d.message);
        if (ev === "chat.model_selected") setStatus(`Using ${d.model}`);
        if (ev === "chat.response.delta") { setStatus("Writing…"); setMsgs((m) => m.map((x) => (x.id === "tmp-a" ? { ...x, content: x.content + d.text } : x))); }
        if (ev === "chat.response.completed") setStatus(`${(d.latency_ms / 1000).toFixed(1)}s`);
        if (ev === "chat.error") { setErr(d.message); setStatus(""); }
      }, abort.current.signal);
    } catch (e) { if ((e as Error).name !== "AbortError") setErr((e as Error).message); }
    qc.invalidateQueries({ queryKey: ["convs"] });
    qc.invalidateQueries({ queryKey: ["chat-jobs"] });
    if (ep !== epoch.current) return;  // user moved to another chat meanwhile
    abort.current = null;
    setBusy(false);
    setMsgs(await api<Msg[]>(`/api/conversations/${id}/messages`));
  }
  const send = (t = input) => { t = t.trim(); if (!t || busy) return; setInput(""); run(t); };
  const copy = (id: string, t: string) => { navigator.clipboard.writeText(t); setCopied(id); setTimeout(() => setCopied(null), 1200); };

  const list = (convs.data ?? []).filter((c) => (tab === "archived") === c.archived && c.title.toLowerCase().includes(search.toLowerCase()));
  const lastAsst = [...msgs].reverse().find((m) => m.role === "assistant" && !m.id.startsWith("tmp"));
  const cur = options.find((o) => o.key === sel);

  return (
    <div className="flex h-dvh-screen">
      {/* Conversation rail */}
      {rail && <div className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => toggleRail(false)} aria-hidden="true" />}
      <aside aria-label="Chats" className={`${rail ? "flex" : "hidden"} fixed lg:static inset-y-0 left-0 z-40 lg:z-auto w-72 max-w-[85vw] shrink-0 flex-col border-r border-line bg-bg2 lg:bg-bg2/60 p-3 gap-3`}>
        <div className="flex items-center gap-2">
          <button onClick={() => { newChat(); if (window.innerWidth < 1024) toggleRail(false); }} className="flex-1 flex items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm hover:border-cyan/50 hover:bg-white/5"><Plus size={16} className="text-cyan" />New chat</button>
          <button aria-label="Close chat list" title="Close chat list" onClick={() => toggleRail(false)} className="size-10 shrink-0 grid place-items-center rounded-xl border border-line text-muted hover:text-fg hover:bg-white/5"><PanelLeftClose size={17} /></button>
        </div>
        <div className="relative"><Search size={14} className="absolute left-3 top-2.5 text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats" className="w-full rounded-xl bg-bg border border-line pl-9 pr-3 py-2 text-sm outline-none focus:border-cyan" /></div>
        <div className="flex gap-1 text-xs">
          {(["active", "archived"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`px-3 py-1 rounded-full capitalize ${tab === t ? "bg-white/10 text-fg" : "text-muted hover:text-fg"}`}>{t === "active" ? "Chats" : "Archived"}</button>)}
        </div>
        <div className="flex-1 overflow-y-auto -mx-1 px-1 space-y-0.5">
          {convs.isLoading && <p className="text-xs text-muted px-2">Loading…</p>}
          {!convs.isLoading && list.length === 0 && <p className="text-xs text-muted px-2">{tab === "archived" ? "No archived chats." : "No chats yet."}</p>}
          {list.map((c) => (
            <div key={c.id} className={`relative group flex items-center rounded-lg ${c.id === cid ? "bg-white/10" : "hover:bg-white/5"}`}>
              <button onClick={() => open(c.id)} className="flex-1 min-w-0 text-left px-3 py-2 text-sm truncate flex items-center gap-1.5">
                {(runningSet.has(c.id) || (c.id === cid && busy)) && <Loader2 size={13} aria-label="Running in background" className="animate-spin text-cyan shrink-0" />}
                {c.pinned && <Pin size={11} className="inline shrink-0 text-cyan" />}
                <span className="truncate flex-1">{c.title}</span>
                {(runningSet.has(c.id) || (c.id === cid && busy)) && <span className="text-[0.65rem] text-cyan shrink-0">running</span>}
              </button>
              <button aria-label="Chat options" onClick={() => setMenu(menu === c.id ? null : c.id)} className="px-2 text-muted opacity-0 group-hover:opacity-100"><MoreHorizontal size={16} /></button>
              {menu === c.id && (
                <div className="absolute right-1 top-9 z-20 w-40 rounded-xl border border-line bg-card p-1 shadow-xl text-sm" onMouseLeave={() => setMenu(null)}>
                  {[[Pin, c.pinned ? "Unpin" : "Pin", () => patch.mutate({ id: c.id, b: { pinned: !c.pinned } })],
                    [Pencil, "Rename", () => { const t = prompt("Rename chat", c.title); if (t) patch.mutate({ id: c.id, b: { title: t } }); }],
                    [Archive, c.archived ? "Unarchive" : "Archive", () => patch.mutate({ id: c.id, b: { archived: !c.archived } })],
                    [Trash2, "Delete", () => confirm("Delete this chat?") && del.mutate(c.id)]].map(([I, l, fn]: any) => (
                    <button key={l} onClick={() => { fn(); setMenu(null); }} className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/10 ${l === "Delete" ? "text-err" : ""}`}><I size={14} />{l}</button>))}
                </div>)}
            </div>))}
        </div>
      </aside>

      {/* Main */}
      <section className="flex-1 min-w-0 flex flex-col">
        <header className="flex items-center justify-between gap-3 px-3 sm:px-4 h-14 border-b border-line shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {!rail && <button aria-label="Open chat list" title="Open chat list" onClick={() => toggleRail(true)} className="size-9 shrink-0 grid place-items-center rounded-lg text-muted hover:text-fg hover:bg-white/5"><PanelLeftOpen size={18} /></button>}
            {/* On mobile the page-level nav is hidden, so expose the app drawer here. */}
            <button aria-label="Open menu" onClick={() => window.dispatchEvent(new Event("orbit:open-nav"))} className="md:hidden size-9 shrink-0 grid place-items-center rounded-lg text-muted hover:text-fg hover:bg-white/5"><Menu size={18} /></button>
            <div className="text-sm text-muted truncate">{convs.data?.find((c) => c.id === cid)?.title ?? "New chat"}</div>
          </div>
          {status && <div className="mono text-xs text-muted flex items-center gap-2 shrink-0 max-w-[45%] sm:max-w-none"><span className="truncate hidden sm:inline">{status}</span>{busy && <span className="size-1.5 rounded-full bg-cyan animate-pulse shrink-0" />}</div>}
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl px-3 sm:px-4 py-6 space-y-6">
            {msgs.length === 0 && (
              <div className="pt-10 sm:pt-16 text-center space-y-6">
                <div className="flex justify-center"><Logo size={56} /></div>
                <div><h1 className="text-xl sm:text-2xl font-semibold">How can I help you today?</h1><p className="text-sm text-muted mt-1">Ask Orbit anything. Replies are in English by default.</p></div>
                <div className="grid sm:grid-cols-2 gap-2 text-left">
                  {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} disabled={!sel} className="rounded-xl border border-line p-3 text-sm text-muted hover:text-fg hover:border-cyan/40 hover:bg-white/5 disabled:opacity-40">{s}</button>)}
                </div>
              </div>)}

            {msgs.map((m) => (
              <div key={m.id} className={`group flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
                {m.role === "assistant" && <div className="shrink-0 mt-0.5"><Logo size={26} /></div>}
                <div className={`min-w-0 ${m.role === "user" ? "max-w-[80%]" : "flex-1"}`}>
                  {editing?.id === m.id ? (
                    <div className="space-y-2">
                      <textarea value={editing.text} onChange={(e) => setEditing({ id: m.id, text: e.target.value })} rows={3} className="w-full rounded-xl bg-bg border border-line p-3 text-sm outline-none focus:border-cyan" />
                      <div className="flex gap-3 text-xs"><button className="text-cyan" onClick={() => { const t = editing.text; setEditing(null); run(t, m.id); }}>Save &amp; resend</button><button className="text-muted" onClick={() => setEditing(null)}>Cancel</button></div>
                    </div>
                  ) : m.role === "user" ? (
                    <div className="rounded-2xl rounded-tr-md bg-blue/20 border border-blue/30 px-4 py-2.5 text-sm whitespace-pre-wrap">{m.content}</div>
                  ) : m.content ? <Markdown text={m.content} /> : <div className="flex gap-1 pt-2">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-cyan/70 animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
                  {!!m.files?.length && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {m.files.map((f) => (
                        <div key={f.file_id} className="flex items-center gap-2 rounded-xl border border-cyan/30 bg-cyan/5 px-3 py-2 text-xs">
                          <FileText size={15} className="text-cyan shrink-0" />
                          <span className="mono font-medium text-fg truncate max-w-48">{f.filename}</span>
                          <button type="button" onClick={() => openPreview(f)} className="glass px-2 py-1 flex items-center gap-1 hover:border-cyan/50">
                            <Eye size={12} />Preview
                          </button>
                          <a href={f.download_url} download={f.filename} className="rounded-lg bg-cyan text-bg px-2.5 py-1 flex items-center gap-1 font-medium hover:brightness-110">
                            <Download size={12} />Download
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                  {!m.id.startsWith("tmp") && !editing && (
                    <div className={`flex gap-3 mt-1.5 text-muted text-xs opacity-0 group-hover:opacity-100 transition-opacity ${m.role === "user" ? "justify-end" : ""}`}>
                      <button aria-label="Copy" onClick={() => copy(m.id, m.content)} className="hover:text-fg">{copied === m.id ? <Check size={14} className="text-ok" /> : <Copy size={14} />}</button>
                      {m.role === "user" && !busy && <button aria-label="Edit" onClick={() => setEditing({ id: m.id, text: m.content })} className="hover:text-fg"><Pencil size={14} /></button>}
                      {m.id === lastAsst?.id && !busy && <button aria-label="Regenerate" onClick={() => run(null, m.id)} className="hover:text-fg"><RefreshCw size={14} /></button>}
                      {m.role === "assistant" && m.stats && <UsageInfo stats={m.stats} />}
                      {m.role === "assistant" && m.model && <span className="mono">{m.model}</span>}
                    </div>)}
                </div>
              </div>))}
            {(busy || toolLog.length > 0 || approval) && (
              <div className="space-y-2 pl-10">
                {(busy || toolLog.length > 0) && (
                  <div className="rounded-xl border border-line bg-card/80 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`size-2 rounded-full shrink-0 ${busy ? "bg-cyan animate-pulse" : "bg-ok"}`} />
                      <span className="truncate font-medium text-fg">
                        {toolLog.find((t) => t.state === "running")
                          ? `Running ${toolLog.find((t) => t.state === "running")!.tool}… (${Math.max(0, Math.round((Date.now() - toolLog.find((t) => t.state === "running")!.t0) / 1000) + 0 * tick)}s)`
                          : busy ? (status || "Working in background…") : `Completed ${toolLog.length} background action${toolLog.length === 1 ? "" : "s"}`}
                      </span>
                      {busy && (
                        <button type="button" onClick={stopCurrent} className="ml-auto shrink-0 rounded-md bg-err/15 text-err px-2 py-0.5 text-[0.7rem] hover:bg-err/25">
                          Stop
                        </button>
                      )}
                      {toolLog.length > 0 && (
                        <button type="button" onClick={() => setShowActivity(!showActivity)} className={`${busy ? "" : "ml-auto "}shrink-0 flex items-center gap-1 text-cyan hover:underline`}>
                          {showActivity ? <ChevronDown size={13} /> : <ChevronRight size={13} />}Details ({toolLog.length})
                        </button>
                      )}
                    </div>
                    {showActivity && toolLog.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-line/60 space-y-2">
                        {toolLog.map((t) => (
                          <div key={t.id} className="rounded-lg border border-line/60 bg-bg/60 px-2.5 py-2">
                            <div className="flex items-center gap-2">
                              <Plug size={12} className="text-cyan shrink-0" />
                              <span className="truncate font-medium">{t.tool}</span>
                              <span className={`ml-auto shrink-0 ${t.state === "ok" ? "text-ok" : t.state === "failed" ? "text-err" : "text-warn"}`}>
                                {t.state === "running" ? `running… ${Math.max(0, Math.round((Date.now() - t.t0) / 1000) + 0 * tick)}s` : t.state === "waiting" ? "needs approval" : t.state === "ok" ? `done${t.ms ? ` · ${t.ms}ms` : ""}` : "failed"}
                              </span>
                            </div>
                            <pre className="mt-1 mono text-[0.7rem] text-muted whitespace-pre-wrap break-all max-h-24 overflow-auto">{JSON.stringify(t.args)}</pre>
                            {t.preview && <p className="mt-1 text-[0.7rem] text-muted whitespace-pre-wrap line-clamp-3">{t.preview}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {approval && (
                  <div className="rounded-xl border border-warn/40 bg-warn/10 p-3 space-y-2">
                    <div className="flex items-center gap-2 text-sm"><ShieldCheck size={16} className="text-warn" />Allow Orbit to run <b>{approval.tool}</b>?</div>
                    {approval.description && <p className="text-xs text-muted">{approval.description}</p>}
                    <div className="flex gap-2">
                      <button onClick={() => answer(true)} className="rounded-lg bg-cyan text-bg px-3 py-1.5 text-sm font-medium hover:brightness-110">Approve</button>
                      <button onClick={() => answer(false)} className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-fg hover:bg-white/5">Deny</button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>

        {/* Composer */}
        <div className="px-3 sm:px-4 pb-3 sm:pb-4 safe-b shrink-0">
          <div className="mx-auto max-w-3xl space-y-2">
            {avail.data && options.length === 0 && <p className="text-sm text-warn">No usable models. {avail.data.find((p) => p.error)?.error} <Link href="/settings" className="underline">Open Settings</Link></p>}
            {err && <p role="alert" className="text-sm text-err">{err}</p>}
            <div className="rounded-2xl border border-line bg-card shadow-lg shadow-black/20 focus-within:border-cyan/50 focus-within:ring-4 focus-within:ring-cyan/10 transition">
              <textarea ref={area} value={input} onChange={(e) => setInput(e.target.value)} rows={1} placeholder="Message Orbit…"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === "Escape") stopCurrent(); }}
                className="w-full resize-none bg-transparent px-4 pt-3.5 pb-1.5 text-[0.95rem] leading-relaxed outline-none placeholder:text-muted/60 max-h-52" />
              {/* Row 1: model picker + send. Kept separate from the toggles so neither can overflow on phones. */}
              <div className="flex items-center gap-1.5 px-2.5">
                <Select up ghost ariaLabel="Model" value={sel} onChange={setSel} className="flex-1 min-w-0 sm:max-w-64" placeholder="No models" searchable={options.length > 8}
                  options={options.map((o) => ({ value: o.key, label: o.id, hint: o.provider, group: o.provider }))} />
                {cur && <span className={`hidden sm:inline-block shrink-0 rounded-full border border-current/30 px-2 py-0.5 text-[0.6875rem] capitalize ${PRICE[cur.pricing]}`}>{cur.pricing === "free-tier" ? "free tier" : cur.pricing}</span>}
                {busy ? <button aria-label="Stop" onClick={stopCurrent} className="ml-auto size-9 shrink-0 rounded-xl bg-err/15 text-err grid place-items-center hover:bg-err/25 transition"><Square size={14} /></button>
                  : <button aria-label="Send" onClick={() => send()} disabled={!input.trim()} className="ml-auto size-9 shrink-0 rounded-xl bg-cyan text-bg grid place-items-center hover:brightness-110 transition disabled:opacity-30 disabled:hover:brightness-100"><ArrowUp size={17} /></button>}
              </div>
              {/* Row 2: tool toggles wrap onto as many lines as needed. */}
              <div className="flex flex-wrap items-center gap-1.5 px-2.5 pt-1.5 pb-2.5">
                <button type="button" aria-pressed={browse} onClick={() => setBrowse(!browse)} title="Open web pages in a headless browser (paste a URL, or it searches the web)"
                  className={`h-9 flex items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] border transition ${browse ? "border-cyan/40 text-cyan bg-cyan/10" : "border-transparent text-muted bg-white/[0.04] hover:bg-white/[0.08] hover:text-fg"}`}><Globe size={15} />Browse</button>
                <button type="button" aria-pressed={streaming} onClick={() => setStreaming(!streaming)} title={streaming ? "Streaming on: words appear as they are written" : "Streaming off: the full reply appears at once"}
                  className={`h-9 flex items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] border transition ${streaming ? "border-cyan/40 text-cyan bg-cyan/10" : "border-transparent text-muted bg-white/[0.04] hover:bg-white/[0.08] hover:text-fg"}`}><Zap size={15} />Streaming</button>
                <button type="button" aria-pressed={rag} onClick={() => setRag(!rag)} title="Search your knowledge base (hybrid vector + keyword) when relevant"
                  className={`h-9 flex items-center gap-1.5 rounded-lg px-2.5 text-[0.8125rem] border transition ${rag ? "border-cyan/40 text-cyan bg-cyan/10" : "border-transparent text-muted bg-white/[0.04] hover:bg-white/[0.08] hover:text-fg"}`}><BookOpen size={15} />Knowledge</button>
              </div>
            </div>
            <p className="text-center text-[0.7475rem] text-muted"><span className="hidden sm:inline">Enter to send · Shift+Enter for new line · Esc to stop</span><span className="sm:hidden">Shift+Enter for a new line</span></p>
          </div>
        </div>
      </section>
      {previewFile && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setPreviewFile(null)}>
          <div className="w-full max-w-3xl max-h-[85vh] rounded-2xl border border-line bg-card flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
              <span className="mono text-sm font-medium truncate">{previewFile.filename}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a href={previewFile.download_url} download={previewFile.filename} className="rounded-lg bg-cyan text-bg px-3 py-1 text-xs flex items-center gap-1 font-medium">
                  <Download size={12} />Download
                </a>
                <button type="button" aria-label="Close preview" onClick={() => setPreviewFile(null)} className="text-muted hover:text-fg p-1"><X size={16} /></button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-4">
              {previewFile.mode === "iframe" && previewFile.inline_url ? (
                <iframe src={previewFile.inline_url} className="w-full h-[65vh] rounded-lg border border-line bg-white" title={previewFile.filename} />
              ) : (
                <pre className="mono text-xs text-fg whitespace-pre-wrap break-words">{previewFile.text || "(Empty file)"}</pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
