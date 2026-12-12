import { API_URL } from "./api";
import { useAuth } from "@/store/auth";

export type SSEHandler = (event: string, data: any) => void;

export const streamChat = (body: object, onEvent: SSEHandler, signal: AbortSignal) => streamSSE("/api/chat/stream", body, onEvent, signal);

export async function streamSSE(path: string, body: object, onEvent: SSEHandler, signal: AbortSignal) {
  const { token, workspaceId } = useAuth.getState();
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST", signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-workspace-id": workspaceId ?? "" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const j = await res.json().catch(() => ({}));
    throw new Error(typeof j.detail === "string" ? j.detail : "Chat request failed.");
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.*)$/m.exec(block)?.[1]; const d = /^data: (.*)$/m.exec(block)?.[1];
      if (ev && d) { try { onEvent(ev, JSON.parse(d)); } catch {} }
    }
  }
}
