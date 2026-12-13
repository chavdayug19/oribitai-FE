"use client";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { api } from "@/lib/api";

type Health = Record<string, { status: string; ms?: number; error?: string }>;
const COLOR: Record<string, string> = { operational: "bg-ok", degraded: "bg-warn", disconnected: "bg-err", error: "bg-err", not_configured: "bg-muted" };

export default function Monitor() {
  const { data, isError, refetch, isFetching } = useQuery({ queryKey: ["health"], queryFn: () => api<Health>("/api/health"), refetchInterval: 15_000 });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl sm:text-2xl font-semibold">System Monitor</h1>
        <button onClick={() => refetch()} className="glass px-3 py-2 text-sm flex gap-2 items-center whitespace-nowrap"><RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />Refresh</button>
      </div>
      {isError && <p className="text-err text-sm">Backend unreachable.</p>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {data && Object.entries(data).map(([k, v]) => (
          <div key={k} className="glass p-4 flex justify-between gap-3">
            <div className="min-w-0"><div className="capitalize text-sm">{k}</div><div className="mono text-xs text-muted break-anywhere">{v.ms !== undefined ? `${v.ms} ms` : v.error ?? ""}</div></div>
            <span className="flex items-center gap-2 text-xs mono shrink-0 self-start"><span className={`size-2 rounded-full ${COLOR[v.status] ?? "bg-muted"}`} />{v.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
