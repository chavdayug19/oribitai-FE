import { useAuth } from "@/store/auth";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5050";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token, workspaceId } = useAuth.getState();
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (workspaceId) headers.set("x-workspace-id", workspaceId);
  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (res.status === 401) useAuth.getState().logout();
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const d = body.detail;
    throw new ApiError(res.status, typeof d === "string" ? d : "Request failed. Try again.");
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export async function download(path: string, fallbackName: string) {
  const { token, workspaceId } = useAuth.getState();
  const res = await fetch(`${API_URL}${path}`, { headers: { authorization: `Bearer ${token}`, "x-workspace-id": workspaceId ?? "" } });
  if (!res.ok) {
    let msg = `Download failed (HTTP ${res.status}).`;
    try { const j = await res.json(); if (j?.detail) msg = typeof j.detail === "string" ? j.detail : msg; } catch { /* not json */ }
    throw new Error(msg);
  }
  const cd = res.headers.get("content-disposition") ?? "";
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)?.[1] ?? fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = decodeURIComponent(name); a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
