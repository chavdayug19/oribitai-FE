"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, X } from "lucide-react";

export type Stats = {
  embed_calls?: number; embed_texts?: number; embeds?: { model: string; texts: number; task: string; ms: number; ok: boolean }[];
  ai_calls: number; input_tokens: number; output_tokens: number; total_tokens: number; tool_calls: number; mcp_calls: number; total_ms: number; models: string[];
  calls: { role: string; model: string; input_tokens: number; output_tokens: number; ms: number; ok: boolean }[];
  tools: { name: string; ms: number; ok: boolean; detail?: string }[];
  mcp: { server: string; tool: string; ms: number; ok: boolean }[];
};

const fmt = (n: number) => n.toLocaleString();
const secs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`);

function Tile({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-lg bg-white/[0.04] px-3 py-2"><div className="text-[0.6875rem] uppercase tracking-wider text-muted">{label}</div><div className="mono text-base font-medium">{value}</div></div>;
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[0.6875rem] uppercase tracking-wider text-muted"><span>{title}</span><span>{count}</span></div>
      <div className="divide-y divide-line/60 rounded-lg border border-line/60">{children}</div>
    </div>);
}

const Row = ({ left, sub, right, bad }: { left: string; sub?: string; right: string; bad?: boolean }) => (
  <div className="flex items-start justify-between gap-3 px-3 py-2 text-[0.8125rem]">
    <div className="min-w-0"><div className={`truncate ${bad ? "text-err" : ""}`}>{left}</div>{sub && <div className="truncate text-xs text-muted">{sub}</div>}</div>
    <div className="mono text-xs text-muted shrink-0 text-right">{right}</div>
  </div>);

function Panel({ s, onClose, anchor }: { s: Stats; onClose: () => void; anchor: DOMRect }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({ visibility: "hidden" });
  useLayoutEffect(() => {  // open on whichever side has more room; never taller than the viewport
    const vw = window.innerWidth, vh = window.innerHeight, w = Math.min(448, vw - 16), m = 8;
    const below = vh - anchor.bottom - m, above = anchor.top - m;
    const down = below >= 360 || below >= above;
    const maxH = Math.max(220, Math.min(vh * 0.8, (down ? below : above) - 4));
    const left = Math.min(Math.max(m, anchor.left), vw - w - m);
    setPos(down ? { top: anchor.bottom + 6, left, width: w, maxHeight: maxH } : { bottom: vh - anchor.top + 6, left, width: w, maxHeight: maxH });
  }, [anchor]);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [onClose]);

  return createPortal(
    <div ref={ref} role="dialog" aria-label="Usage details" style={{ position: "fixed", zIndex: 60, ...pos }}
      className="overflow-y-auto rounded-xl border border-line bg-card shadow-2xl shadow-black/60 p-4 space-y-4 text-fg">
      <div className="flex items-center justify-between">
        <div><div className="font-medium">How this answer was made</div><div className="text-xs text-muted truncate">{s.models.join(", ") || "-"}</div></div>
        <button aria-label="Close" onClick={onClose} className="text-muted hover:text-fg"><X size={16} /></button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Tile label="LLM calls" value={s.ai_calls} />
        <Tile label="Input tokens" value={fmt(s.input_tokens)} />
        <Tile label="Output tokens" value={fmt(s.output_tokens)} />
        <Tile label="Embeddings" value={`${s.embed_calls ?? 0}`} />
        <Tile label="Tool calls" value={s.tool_calls} />
        <Tile label="MCP calls" value={s.mcp_calls} />
      </div>
      <div className="flex justify-between text-xs text-muted"><span>Total tokens <b className="mono text-fg">{fmt(s.total_tokens)}</b></span><span>Total time <b className="mono text-fg">{secs(s.total_ms)}</b></span></div>
      {s.calls.length > 0 && <Section title="LLM calls" count={s.calls.length}>
        {s.calls.map((c, i) => <Row key={i} left={`${c.role}${c.ok ? "" : " (failed)"}`} sub={c.model} bad={!c.ok} right={`${fmt(c.input_tokens)} → ${fmt(c.output_tokens)} · ${secs(c.ms)}`} />)}</Section>}
      {(s.embeds?.length ?? 0) > 0 && <Section title="Embedding calls" count={s.embeds!.length}>
        {s.embeds!.map((e, i) => <Row key={i} left={`${e.task}${e.ok ? "" : " (failed)"}`} sub={e.model.split(":").pop()} bad={!e.ok} right={`${e.texts} text${e.texts === 1 ? "" : "s"} · ${secs(e.ms)}`} />)}</Section>}
      {s.tools.length > 0 && <Section title="Tools" count={s.tools.length}>
        {s.tools.map((t, i) => <Row key={i} left={`${t.name}${t.ok ? "" : " (failed)"}`} sub={t.detail} bad={!t.ok} right={secs(t.ms)} />)}</Section>}
      {s.mcp.length > 0 && <Section title="MCP calls" count={s.mcp.length}>
        {s.mcp.map((t, i) => <Row key={i} left={`${t.server} / ${t.tool}`} bad={!t.ok} right={secs(t.ms)} />)}</Section>}
    </div>, document.body);
}

export function UsageInfo({ stats }: { stats: Stats }) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} aria-label="Usage info" title="How this was made" onClick={() => setAnchor(anchor ? null : btn.current!.getBoundingClientRect())}
        className="block text-muted hover:text-fg"><Info size={14} /></button>
      {anchor && <Panel s={stats} anchor={anchor} onClose={() => setAnchor(null)} />}
    </>);
}
