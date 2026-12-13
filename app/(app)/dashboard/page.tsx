"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/lib/api";
import { Select } from "@/components/ui/Select";

type Ov = {
  totals: { conversations: number; messages: number; user_messages: number; assistant_messages: number; ai_requests: number;
    ai_requests_today: number; successful: number; failed: number; avg_latency_ms: number | null; prompt_tokens: number; completion_tokens: number };
  requests_by_day: { date: string; requests: number; errors: number; avg_latency_ms: number | null }[];
  conversations_by_day: { date: string; count: number }[];
  models: { provider: string; model: string; requests: number; avg_latency_ms: number | null }[];
  recent_conversations: { id: string; title: string; updated_at: string }[];
};

function Card({ label, value, href, sub }: { label: string; value: string | number; href?: string; sub?: string }) {
  const body = (<div className="glass p-3.5 sm:p-4 h-full hover:border-cyan/40 transition-colors">
    <div className="text-[0.6875rem] sm:text-xs uppercase tracking-widest text-muted">{label}</div>
    <div className="mono text-xl sm:text-2xl mt-1 break-anywhere">{value}</div>{sub && <div className="text-xs text-muted mt-1 break-anywhere">{sub}</div>}</div>);
  return href ? <Link href={href}>{body}</Link> : body;
}
function Panel({ title, empty, children }: { title: string; empty: boolean; children: React.ReactNode }) {
  return (<section className="glass p-4"><h2 className="text-xs uppercase tracking-widest text-muted mb-3">{title}</h2>
    {empty ? <p className="text-sm text-muted py-10 text-center">No data in this range yet.</p> : <div className="h-48 sm:h-52">{children}</div>}</section>);
}
const axis = { stroke: "#7d8aa5", fontSize: 11, tickMargin: 4 };
const tip = { contentStyle: { background: "#0e1424", border: "1px solid #1d2740", borderRadius: 8, fontSize: 12 } };
const xAxis = { ...axis, minTickGap: 16, interval: "preserveStartEnd" as const };

export default function Dashboard() {
  const [days, setDays] = useState(7);
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["overview", days], queryFn: () => api<Ov>(`/api/dashboard/overview?days=${days}`), refetchInterval: 30_000 });
  const t = data?.totals;
  const rate = t && t.ai_requests ? `${Math.round((t.successful / t.ai_requests) * 100)}%` : "—";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl sm:text-2xl font-semibold">AI Dashboard</h1><p className="text-sm text-muted">Chatbot usage and statistics</p></div>
        <div className="flex gap-2">
          <Select ariaLabel="Date range" className="w-36 sm:w-40" value={String(days)} onChange={(v) => setDays(+v)} options={[1, 7, 30, 90].map((d) => ({ value: String(d), label: `Last ${d} day${d > 1 ? "s" : ""}` }))} />
          <button onClick={() => refetch()} aria-label="Refresh" className="glass px-3 py-2 text-sm flex items-center gap-2 whitespace-nowrap"><RefreshCw size={14} className={isFetching ? "animate-spin" : ""} /><span className="hidden sm:inline">Refresh</span></button>
        </div>
      </div>
      {isLoading && <p className="text-sm text-muted">Loading…</p>}
      {isError && <p className="text-sm text-err">Cannot load stats. Backend unreachable.</p>}
      {t && data && <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <Card label="Conversations" value={t.conversations} href="/chat" />
          <Card label="Messages" value={t.messages} href="/chat" sub={`${t.user_messages} you · ${t.assistant_messages} AI`} />
          <Card label="AI requests" value={t.ai_requests} sub={`${t.ai_requests_today} today`} />
          <Card label="Success rate" value={rate} sub={`${t.successful} ok · ${t.failed} failed`} />
          <Card label="Avg response time" value={t.avg_latency_ms !== null ? `${Math.round(t.avg_latency_ms)} ms` : "—"} />
          <Card label="Prompt tokens" value={t.prompt_tokens.toLocaleString()} sub="when provider reports" />
          <Card label="Completion tokens" value={t.completion_tokens.toLocaleString()} />
          <Card label="Top model" value={data.models[0]?.model ?? "—"} href="/settings" sub={data.models[0]?.provider} />
        </div>
        <div className="grid lg:grid-cols-2 gap-3 sm:gap-4">
          <Panel title="AI requests over time" empty={!data.requests_by_day.length}>
            <ResponsiveContainer><BarChart data={data.requests_by_day}><CartesianGrid stroke="#1d2740" vertical={false} /><XAxis dataKey="date" {...xAxis} /><YAxis allowDecimals={false} {...axis} width={34} /><Tooltip {...tip} />
              <Bar dataKey="requests" fill="#22d3ee" radius={[4, 4, 0, 0]} /><Bar dataKey="errors" fill="#f87171" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
          </Panel>
          <Panel title="Response latency (ms)" empty={!data.requests_by_day.some((r) => r.avg_latency_ms)}>
            <ResponsiveContainer><LineChart data={data.requests_by_day}><CartesianGrid stroke="#1d2740" vertical={false} /><XAxis dataKey="date" {...xAxis} /><YAxis {...axis} width={44} /><Tooltip {...tip} />
              <Line dataKey="avg_latency_ms" stroke="#3b82f6" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer>
          </Panel>
          <Panel title="Daily conversations" empty={!data.conversations_by_day.length}>
            <ResponsiveContainer><BarChart data={data.conversations_by_day}><CartesianGrid stroke="#1d2740" vertical={false} /><XAxis dataKey="date" {...xAxis} /><YAxis allowDecimals={false} {...axis} width={34} /><Tooltip {...tip} />
              <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
          </Panel>
          <Panel title="Model usage" empty={!data.models.length}>
            <ResponsiveContainer><BarChart data={data.models} layout="vertical"><CartesianGrid stroke="#1d2740" horizontal={false} /><XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="model" width={92} fontSize={10} stroke="#7d8aa5" tickMargin={4} /><Tooltip {...tip} />
              <Bar dataKey="requests" fill="#22d3ee" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer>
          </Panel>
        </div>
        <section className="glass p-4"><h2 className="text-xs uppercase tracking-widest text-muted mb-3">Recent conversations</h2>
          {data.recent_conversations.length === 0 ? <p className="text-sm text-muted">None yet. <Link href="/chat" className="text-cyan underline">Start chatting</Link></p> :
            <ul className="divide-y divide-line">{data.recent_conversations.map((c) => (
              <li key={c.id} className="py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3 text-sm"><Link href="/chat" className="hover:text-cyan truncate min-w-0">{c.title}</Link>
                <span className="mono text-[0.6875rem] sm:text-xs text-muted shrink-0">{new Date(c.updated_at).toLocaleString()}</span></li>))}</ul>}
        </section>
      </>}
    </div>
  );
}
