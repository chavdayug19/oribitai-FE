"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export type Opt = { value: string; label: string; hint?: string; group?: string };

/** Themed dropdown: dark panel, accent highlight, fixed height (default 8 rows) then scroll, optional search. */
export function Select({ value, onChange, options, ariaLabel, placeholder = "Select…", className = "", up = false, maxRows = 8, searchable, ghost = false }: {
  value: string; onChange: (v: string) => void; options: Opt[]; ariaLabel?: string; placeholder?: string;
  className?: string; up?: boolean; maxRows?: number; searchable?: boolean; ghost?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const showSearch = searchable ?? options.length > maxRows;
  const shown = useMemo(() => options.filter((o) => (o.label + " " + (o.hint ?? "") + " " + (o.group ?? "")).toLowerCase().includes(q.toLowerCase())), [options, q]);
  const cur = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  useEffect(() => { setHi(Math.max(0, shown.findIndex((o) => o.value === value))); }, [open, q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" }); }, [hi, open]);

  const pick = (v: string) => { onChange(v); setOpen(false); setQ(""); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); else setHi((h) => Math.min(h + 1, shown.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    if (e.key === "Enter" && open && shown[hi]) { e.preventDefault(); pick(shown[hi].value); }
  };
  let lastGroup = "";
  return (
    <div ref={root} className={`relative ${className}`} onKeyDown={key}>
      <button type="button" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}
        className={`w-full flex items-center justify-between gap-2 rounded-lg text-left outline-none transition focus-visible:ring-2 focus-visible:ring-cyan/40 ${ghost ? "h-9 px-2.5 text-[0.8125rem] bg-white/[0.04] hover:bg-white/[0.08] border border-transparent" : "px-3 py-2 text-sm bg-bg border border-line hover:border-white/20 focus:border-cyan"}`}>
        <span className={`truncate ${cur ? "" : "text-muted"}`}>{cur?.label ?? placeholder}</span>
        <ChevronDown size={15} className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="listbox" className={`absolute z-50 min-w-full w-max max-w-[min(26rem,calc(100vw-1.5rem))] rounded-xl border border-line bg-card shadow-2xl shadow-black/50 overflow-hidden ${up ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}>
          {showSearch && (
            <div className="relative border-b border-line">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="w-full bg-transparent pl-9 pr-3 py-2.5 text-sm outline-none placeholder:text-muted/60" />
            </div>)}
          <div ref={list} className="overflow-y-auto py-1" style={{ maxHeight: `${maxRows * 2.4}rem` }}>
            {shown.length === 0 && <div className="px-3 py-3 text-sm text-muted">No matches</div>}
            {shown.map((o, i) => {
              const head = o.group && o.group !== lastGroup ? o.group : null; if (o.group) lastGroup = o.group;
              return (
                <div key={o.value}>
                  {head && <div className="px-3 pt-2 pb-1 text-[0.7475rem] font-medium uppercase tracking-wider text-muted/70">{head}</div>}
                  <button type="button" role="option" aria-selected={o.value === value} data-i={i} onMouseEnter={() => setHi(i)} onClick={() => pick(o.value)}
                    className={`w-full flex items-center gap-2 px-3 h-11 sm:h-[2.4rem] text-sm text-left ${i === hi ? "bg-white/[0.07]" : ""} ${o.value === value ? "text-cyan" : "text-fg"}`}>
                    <span className="truncate flex-1">{o.label}</span>
                    {o.hint && <span className="text-[0.7475rem] text-muted shrink-0">{o.hint}</span>}
                    {o.value === value && <Check size={14} className="shrink-0" />}
                  </button>
                </div>);
            })}
          </div>
        </div>)}
    </div>
  );
}
