"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FlaskConical, Loader2, CheckCircle2, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { streamSSE } from "@/lib/sse";
import { Markdown } from "@/components/chat/Markdown";
import { Stats, UsageInfo } from "@/components/chat/UsageInfo";
import { Select } from "@/components/ui/Select";

type Report = { id: string; topic: string; status: string; markdown: string | null; sources: { title: string; url: string }[]; error: string | null; stats?: Stats | null; model?: string | null };
type Step = { agent: string; state: string; task?: string; sources?: number };

const MIME: Record<string, string> = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf", md: "text/markdown" };
async function nativeDownload(id: string, fmt: string, topic: string) {
  const { url } = await api<{ url: string }>(`/api/research/${id}/export-link?format=${fmt}`);
  const res = await fetch(url.replace(/^\/api\//, "/dl/"));
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status}).`);
  const name = `${(topic.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "") || "research_paper").slice(0, 50)}.${fmt}`;
  const blob = new Blob([await res.arrayBuffer()], { type: MIME[fmt] });  // typed blob => browser keeps the type
  const w = window as unknown as { showSaveFilePicker?: (o: object) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }> };
  if (w.showSaveFilePicker) {  // Chrome/Edge: real save dialog with the exact filename + extension
    try {
      const h = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: fmt.toUpperCase(), accept: { [MIME[fmt]]: [`.${fmt}`] } }] });
      const wr = await h.createWritable(); await wr.write(blob); await wr.close(); return;
    } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const obj = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = obj; a.download = name; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(obj), 60_000);
}

export default function ResearchPage() {
  const qc = useQueryClient();
  const [topic, setTopic] = useState("");
  const [agents, setAgents] = useState(3);
  const [style, setStyle] = useState("ieee");
  const [steps, setSteps] = useState<Step[]>([]);
  const [plan, setPlan] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const abort = useRef<AbortController | null>(null);

  const hist = useQuery({ queryKey: ["reports"], queryFn: () => api<{ id: string; topic: string; status: string }[]>("/api/research") });

  async function remove(id: string, topic: string) {
    if (!confirm(`Delete this research report?\n\n"${topic.slice(0, 80)}"`)) return;
    try {
      await api(`/api/research/${id}`, { method: "DELETE" });
      if (report?.id === id) setReport(null);
      qc.invalidateQueries({ queryKey: ["reports"] });
    } catch (e) { setErr((e as Error).message); }
  }
  async function load(id: string) { setReport(await api<Report>(`/api/research/${id}`)); }

  async function start() {
    if (!topic.trim()) return;
    
    setBusy(true); setErr(""); setSteps([]); setPlan([]); setReport(null);
    abort.current = new AbortController();
    let rid = "";
    try {
      await streamSSE("/api/research/stream", { topic, agents, style }, (ev, d) => {
        if (ev === "research.started") rid = d.report_id;
        if (ev === "research.plan") setPlan(d.subtopics);
        if (ev === "research.agent") setSteps((s) => {
          const i = s.findIndex((x) => x.agent === d.agent);
          return i >= 0 ? s.map((x, j) => (j === i ? { ...x, ...d } : x)) : [...s, d];
        });
        if (ev === "research.error") setErr(d.message);
      }, abort.current.signal);
    } catch (e) { if ((e as Error).name !== "AbortError") setErr((e as Error).message); }
    setBusy(false);
    if (rid) { await load(rid); qc.invalidateQueries({ queryKey: ["reports"] }); }
  }

  const inp = "rounded-lg bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-cyan";
  return (
    <div className="grid lg:grid-cols-[1fr_16rem] gap-4">
      <div className="space-y-4 min-w-0">
        <div><h1 className="text-xl sm:text-2xl font-semibold flex items-center gap-2"><FlaskConical size={22} />Research Mode</h1>
          <p className="text-sm text-muted">Planner → parallel researcher agents (Tavily web search) → writer → reviewer. Every citation is a real fetched source.</p></div>
        <section className="glass p-4 space-y-3">
          <textarea value={topic} onChange={(e) => setTopic(e.target.value)} rows={2} placeholder="Research topic, e.g. “Impact of retrieval-augmented generation on enterprise search”" className={`${inp} w-full`} />
          <div className="flex flex-wrap gap-2 items-center">
            <label className="text-xs text-muted flex items-center gap-2">Agents
              <Select className="w-20" value={String(agents)} onChange={(v) => setAgents(+v)} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} /></label>
            <label className="text-xs text-muted flex items-center gap-2">Format
              <Select className="w-32 sm:w-36" value={style} onChange={setStyle} options={[["ieee", "IEEE"], ["apa", "APA 7"], ["mla", "MLA 9"], ["harvard", "Harvard"], ["chicago", "Chicago"], ["vancouver", "Vancouver"], ["acm", "ACM"], ["springer", "Springer"]].map(([k, l]) => ({ value: k, label: l }))} /></label>
            {busy ? <button onClick={() => abort.current?.abort()} className="rounded-lg bg-err/20 text-err px-4 py-2 text-sm">Cancel</button>
              : <button onClick={start} disabled={!topic.trim()} className="rounded-lg bg-cyan text-bg px-4 py-2 text-sm disabled:opacity-40">Start research</button>}
          </div>
          <p className="text-xs text-muted">Models are chosen automatically: local first, then free tiers, with automatic fallback on rate limits.</p>
          {err && <p role="alert" className="text-sm text-err">{err}{/Tavily/.test(err) && <> <Link href="/settings" className="underline">Settings</Link></>}</p>}
        </section>
        {/* Mobile/tablet: past reports are reachable above the (long) report instead of after it. */}
        <details className="glass p-3 lg:hidden">
          <summary className="cursor-pointer text-xs uppercase tracking-widest text-muted">Past reports ({hist.data?.length ?? 0})</summary>
          <div className="mt-2">
            <ReportsList hist={hist.data} activeId={report?.id} onOpen={load} onDelete={remove} alwaysShowDelete />
          </div>
        </details>
        {steps.length > 0 && (
          <section className="glass p-4 space-y-2">
            <h2 className="text-xs uppercase tracking-widest text-muted">Agent activity</h2>
            {plan.length > 0 && <ol className="list-decimal pl-5 text-xs text-muted">{plan.map((p) => <li key={p}>{p}</li>)}</ol>}
            {steps.map((s) => (
              <div key={s.agent} className="flex items-center gap-2 text-sm">
                {s.state === "completed" ? <CheckCircle2 size={14} className="text-ok" /> : (busy ? <Loader2 size={14} className="animate-spin text-cyan" /> : <span className="size-3.5 rounded-full border border-muted/50" aria-label="not finished" />)}
                <span className="mono">{s.agent}</span>{s.task && <span className="text-muted truncate">· {s.task}</span>}{s.sources !== undefined && <span className="text-xs text-muted">({s.sources} sources)</span>}
              </div>))}
          </section>
        )}
        {report?.status === "completed" && report.markdown && (
          <section className="glass p-5 space-y-3">
            <div className="flex gap-2 flex-wrap items-center">
              {report.stats && <span className="text-muted"><UsageInfo stats={report.stats} /></span>}
              {(["docx", "pdf", "md"] as const).map((f) => (
                <button key={f} onClick={() => nativeDownload(report.id, f, report.topic).catch((e) => setErr(e.message))}
                  className="glass px-3 py-1.5 text-xs flex items-center gap-1 hover:border-cyan/40"><Download size={12} />{f.toUpperCase()}</button>))}
            </div>
            <Markdown text={report.markdown} />
          </section>
        )}
        {report?.status === "failed" && <p className="text-sm text-err">Research failed: {report.error}</p>}
      </div>
      <aside className="glass p-3 h-fit space-y-1 hidden lg:block sticky top-4">
        <h2 className="text-xs uppercase tracking-widest text-muted mb-2">Past reports</h2>
        <ReportsList hist={hist.data} activeId={report?.id} onOpen={load} onDelete={remove} />
      </aside>
    </div>
  );
}

type HistRow = { id: string; topic: string; status: string };
function ReportsList({ hist, activeId, onOpen, onDelete, alwaysShowDelete }: {
  hist?: HistRow[]; activeId?: string; onOpen: (id: string) => void; onDelete: (id: string, topic: string) => void; alwaysShowDelete?: boolean;
}) {
  if (hist?.length === 0) return <p className="text-xs text-muted px-2">None yet.</p>;
  return (
    <>
      {hist?.map((h) => (
        <div key={h.id} className={`group flex items-center gap-1 rounded hover:bg-white/5 ${activeId === h.id ? "bg-white/[0.06]" : ""}`}>
          <button onClick={() => onOpen(h.id)} className="flex-1 min-w-0 text-left text-xs px-2 py-2 truncate">
            <span className={h.status === "completed" ? "text-ok" : h.status === "failed" ? "text-err" : "text-warn"}>●</span> {h.topic}</button>
          <button aria-label="Delete report" title="Delete report" onClick={() => onDelete(h.id, h.topic)}
            className={`shrink-0 p-2 mr-0.5 text-muted hover:text-err transition ${alwaysShowDelete ? "" : "lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"}`}><Trash2 size={14} /></button>
        </div>))}
    </>
  );
}
