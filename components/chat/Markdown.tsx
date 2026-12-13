"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";
import { Copy } from "lucide-react";

function Pre({ children }: { children?: React.ReactNode }) {
  const text = (() => { const c: any = children; return c?.props?.children ? String(c.props.children) : ""; })();
  return (
    <div className="relative group my-3">
      <button aria-label="Copy code" onClick={() => navigator.clipboard.writeText(text)}
        className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 text-muted hover:text-fg"><Copy size={14} /></button>
      <pre className="overflow-x-auto rounded-lg border border-line bg-bg p-3 text-xs mono">{children}</pre>
    </div>
  );
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="text-sm leading-relaxed max-w-full break-anywhere [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_table]:block [&_table]:overflow-x-auto [&_table]:max-w-full [&_table]:border [&_th]:border [&_td]:border [&_th]:px-2 [&_td]:px-2 [&_th]:border-line [&_td]:border-line [&_a]:text-cyan [&_a]:break-anywhere [&_code:not(pre_code)]:mono [&_code:not(pre_code)]:bg-white/10 [&_code:not(pre_code)]:px-1 [&_code:not(pre_code)]:rounded">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={{ pre: Pre as any }}>{text}</ReactMarkdown>
    </div>
  );
}
