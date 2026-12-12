"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Search, Trash2, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { Select } from "@/components/ui/Select";

type Opts = { strategies: Record<string, string>; extensions: string[]; embed_models: { id: string; label: string; dim: number }[]; default_embed_model: string; embed_note: string | null };
type Chunk = { idx: number; text: string; chars: number };
type Doc = { strategy?: string; embed_model?: string; id: string; title: string; source: string | null; chunks: number; chars: number; created_at: string };
type Hit = { embed_model?: string; id: string; title: string; idx: number; text: string; score: number };

export default function KnowledgePage() {
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [strategy, setStrategy] = useState("paragraph");
  const [size, setSize] = useState(900);
  const [overlap, setOverlap] = useState(120);
  const [embedModel, setEmbedModel] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const docs = useQuery({ queryKey: ["rag-docs"], queryFn: () => api<Doc[]>("/api/rag/documents"), retry: false });
  const opts = useQuery({ queryKey: ["rag-opts"], queryFn: () => api<Opts>("/api/rag/options") });
  const chunks = useQuery({ queryKey: ["rag-chunks", open], enabled: !!open, queryFn: () => api<Chunk[]>(`/api/rag/documents/${open}/chunks`) });
  const em = embedModel || opts.data?.default_embed_model || "";
  const done = (t: string) => { setMsg({ ok: true, t }); qc.invalidateQueries({ queryKey: ["rag-docs"] }); };
  const fail = (e: Error) => setMsg({ ok: false, t: e.message });

  const add = useMutation({
    mutationFn: () => api<{ chunks: number }>("/api/rag/documents", { method: "POST", body: JSON.stringify({ title: title.trim() || "Untitled", text, strategy, chunk_size: size, overlap, embed_model: em || undefined }) }),
    onSuccess: (r) => { setTitle(""); setText(""); done(`Added (${r.chunks} chunks).`); }, onError: fail });
  const upload = useMutation({
    mutationFn: (f: File) => { const fd = new FormData(); fd.append("file", f); fd.append("strategy", strategy); fd.append("chunk_size", String(size)); fd.append("overlap", String(overlap)); if (em) fd.append("embed_model", em); return api<{ chunks: number }>("/api/rag/upload", { method: "POST", body: fd }); },
    onSuccess: (r) => done(`Uploaded (${r.chunks} chunks).`), onError: fail });
  const del = useMutation({ mutationFn: (id: string) => api(`/api/rag/documents/${id}`, { method: "DELETE" }), onSuccess: () => done("Deleted."), onError: fail });
  const search = useMutation({ mutationFn: () => api<Hit[]>("/api/rag/search", { method: "POST", body: JSON.stringify({ query: q, k: 5 }) }), onSuccess: setHits, onError: fail });

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 space-y-8">
      <div><h1 className="text-2xl font-semibold">Knowledge base</h1>
        <p className="text-sm text-muted mt-1">Documents are chunked, embedded locally and stored in MongoDB. Chat uses hybrid (vector + keyword) search when 📚 Knowledge is on.</p></div>

      {msg && <p className={`text-sm ${msg.ok ? "text-ok" : "text-err"}`}>{msg.t}</p>}

      <section className="rounded-2xl border border-line bg-card p-4 space-y-3">
        <h2 className="text-sm font-medium">Add document</h2>
        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <label className="sm:col-span-3 space-y-1"><span className="text-muted">Chunking strategy (how the material is cut before embedding)</span>
            <Select value={strategy} onChange={setStrategy} options={Object.entries(opts.data?.strategies ?? { paragraph: "Paragraphs" }).map(([k, v]) => ({ value: k, label: k, hint: v.split(" (")[0].slice(0, 46) }))} /></label>
          <label className="space-y-1"><span className="text-muted">Chunk size (chars)</span><input type="number" min={200} max={4000} value={size} onChange={(e) => setSize(+e.target.value)} className="w-full rounded-xl bg-bg border border-line px-3 py-2 text-sm" /></label>
          <label className="space-y-1"><span className="text-muted">Overlap (chars)</span><input type="number" min={0} max={2000} value={overlap} onChange={(e) => setOverlap(+e.target.value)} className="w-full rounded-xl bg-bg border border-line px-3 py-2 text-sm" /></label>
          <label className="sm:col-span-3 space-y-1"><span className="text-muted">Embedding model (each document remembers its own; search covers all)</span>
            <Select value={em} onChange={setEmbedModel} placeholder="Loading models…" options={(opts.data?.embed_models ?? []).map((m) => ({ value: m.id, label: m.label.replace(/^(Local|Google) · /, ""), hint: `${m.dim}d`, group: m.id.startsWith("google:") ? "Google (free tier)" : "Local (no quota)" }))} />
            {opts.data?.embed_note && <span className="text-warn">{opts.data.embed_note}</span>}</label>
        </div>
        <input ref={file} type="file" accept={opts.data?.extensions.join(",")} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
        <button onClick={() => file.current?.click()} disabled={upload.isPending} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm hover:border-cyan/50 disabled:opacity-50">
          <Upload size={16} className="text-cyan" />{upload.isPending ? "Embedding… (first time downloads the model)" : "Upload file (PDF, Word, PowerPoint, Excel, HTML, CSV, JSON, Markdown, text…)"}</button>
        <div className="text-xs text-muted">or paste text</div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full rounded-xl bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-cyan" />
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="Paste content…" className="w-full rounded-xl bg-bg border border-line p-3 text-sm outline-none focus:border-cyan" />
        <button onClick={() => add.mutate()} disabled={!text.trim() || add.isPending} className="rounded-xl bg-cyan/90 text-black px-4 py-2 text-sm font-medium disabled:opacity-40">{add.isPending ? "Embedding…" : "Add text"}</button>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">Documents</h2>
        {docs.isLoading && <p className="text-xs text-muted">Loading…</p>}
        {docs.error && <p className="text-xs text-err">{(docs.error as Error).message}</p>}
        {docs.data?.length === 0 && <p className="text-xs text-muted">No documents yet.</p>}
        {docs.data?.map((d) => (
          <div key={d.id} className="rounded-xl border border-line text-sm">
            <div className="flex items-center gap-3 px-3 py-2">
              <FileText size={16} className="text-muted shrink-0" />
              <button onClick={() => setOpen(open === d.id ? null : d.id)} className="flex-1 min-w-0 text-left">
                <div className="truncate">{d.title}</div>
                <div className="text-xs text-muted">{d.chunks} chunks · {d.chars.toLocaleString()} chars · {d.strategy ?? "paragraph"} · {d.embed_model ?? "local"} · {d.source}</div></button>
              <button aria-label="Delete" onClick={() => confirm(`Delete "${d.title}"?`) && del.mutate(d.id)} className="text-muted hover:text-err"><Trash2 size={16} /></button>
            </div>
            {open === d.id && (
              <div className="border-t border-line p-3 space-y-2 max-h-96 overflow-y-auto">
                {chunks.isLoading && <p className="text-xs text-muted">Loading chunks…</p>}
                {chunks.data?.map((c) => <div key={c.idx} className="rounded-lg bg-bg p-2"><div className="text-xs text-muted mono mb-1">chunk {c.idx + 1}/{chunks.data!.length} · {c.chars} chars</div><p className="whitespace-pre-wrap">{c.text}</p></div>)}
              </div>)}
          </div>))}
      </section>

      <section className="rounded-2xl border border-line bg-card p-4 space-y-3">
        <h2 className="text-sm font-medium">Test search</h2>
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) search.mutate(); }} className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask something your documents answer" className="flex-1 rounded-xl bg-bg border border-line px-3 py-2 text-sm outline-none focus:border-cyan" />
          <button className="rounded-xl border border-line px-3 hover:border-cyan/50" aria-label="Search"><Search size={16} /></button>
        </form>
        {hits?.length === 0 && <p className="text-xs text-muted">No matches.</p>}
        {hits?.map((h) => (
          <div key={h.id} className="rounded-xl border border-line p-3 text-sm space-y-1">
            <div className="flex justify-between text-xs text-muted"><span>{h.title} · chunk {h.idx}</span><span className="mono">{h.embed_model?.split(":").pop()} · score {h.score}</span></div>
            <p className="whitespace-pre-wrap">{h.text.slice(0, 500)}</p>
          </div>))}
      </section>
    </div>
  );
}
