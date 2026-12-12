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
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">System Monitor</h1>
        <button onClick={() => refetch()} className="glass px-3 py-2 text-sm flex gap-2 items-center"><RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />Refresh</button>
      </div>
      {isError && <p className="text-err text-sm">Backend unreachable.</p>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {data && Object.entries(data).map(([k, v]) => (
          <div key={k} className="glass p-4 flex justify-between">
            <div><div className="capitalize text-sm">{k}</div><div className="mono text-xs text-muted">{v.ms !== undefined ? `${v.ms} ms` : v.error ?? ""}</div></div>
            <span className="flex items-center gap-2 text-xs mono"><span className={`size-2 rounded-full ${COLOR[v.status] ?? "bg-muted"}`} />{v.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
