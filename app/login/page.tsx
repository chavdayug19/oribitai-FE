"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Logo } from "@/components/brand/Logo";
import { api } from "@/lib/api";
import { useAuth, type User, type Workspace } from "@/store/auth";

const schema = z.object({
  name: z.string().optional(),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "At least 8 characters"),
});
type Form = z.infer<typeof schema>;

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [err, setErr] = useState("");
  const router = useRouter();
  const setSession = useAuth((s) => s.setSession);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  async function onSubmit(v: Form) {
    setErr("");
    if (mode === "register" && !v.name?.trim()) { setErr("Name is required"); return; }
    try {
      const r = await api<{ token: string; user: User; workspaces?: Workspace[] }>(`/api/auth/${mode}`, {
        method: "POST", body: JSON.stringify(v),
      });
      setSession(r.token, r.user, r.workspaces);
      router.replace("/dashboard");
    } catch (e) { setErr(e instanceof Error ? e.message : "Cannot reach backend."); }
  }

  const input = "w-full rounded-lg bg-bg border border-line px-3 py-2.5 text-sm outline-none transition focus:border-cyan focus:ring-2 focus:ring-cyan/20 placeholder:text-muted/60";
  const features = [
    ["Chat with your own knowledge", "Upload PDFs, docs and sheets. Answers cite your material."],
    ["Deep research in minutes", "Planner and researcher agents write a cited paper."],
    ["Connect any tool via MCP", "Plug in remote servers; see every call and token used."],
  ];
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <aside className="hidden lg:flex flex-col justify-between p-10 xl:p-12 border-r border-line bg-bg2">
        <div className="flex items-center gap-3"><Logo size={36} /><span className="text-lg font-semibold tracking-tight">Orbit AI</span></div>
        <div className="space-y-8 max-w-md">
          <h2 className="text-3xl xl:text-4xl font-semibold leading-tight tracking-tight">Everything your AI needs, <span className="text-cyan">in one orbit.</span></h2>
          <ul className="space-y-5">
            {features.map(([t, d]) => (
              <li key={t} className="flex gap-3"><span className="mt-2 size-1.5 rounded-full bg-cyan shrink-0" />
                <div><div className="font-medium">{t}</div><div className="text-sm text-muted">{d}</div></div></li>))}
          </ul>
        </div>
        <p className="text-xs text-muted">Orbit AI · Your data stays in your own database.</p>
      </aside>
      <main className="grid place-items-center p-5 sm:p-6 min-h-dvh-screen safe-b">
        <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-sm space-y-5">
          <div className="lg:hidden flex items-center gap-3 mb-2"><Logo size={34} /><span className="text-lg font-semibold tracking-tight">Orbit AI</span></div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
            <p className="text-sm text-muted mt-1">{mode === "login" ? "Log in to continue to your workspace." : "Start with a private workspace in seconds."}</p>
          </div>
          {mode === "register" && <label className="block space-y-1.5"><span className="text-xs text-muted">Name</span><input {...register("name")} autoComplete="name" className={input} /></label>}
          <label className="block space-y-1.5"><span className="text-xs text-muted">Email</span>
            <input {...register("email")} type="email" autoComplete="email" placeholder="you@company.com" className={input} />
            {errors.email && <p className="text-xs text-err">{errors.email.message}</p>}</label>
          <label className="block space-y-1.5"><span className="text-xs text-muted">Password</span>
            <input {...register("password")} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} className={input} />
            {errors.password && <p className="text-xs text-err">{errors.password.message}</p>}</label>
          {err && <p role="alert" className="text-sm text-err rounded-lg border border-err/30 bg-err/10 px-3 py-2">{err}</p>}
          <button disabled={isSubmitting} className="w-full rounded-lg bg-cyan text-bg font-medium py-2.5 text-sm hover:brightness-110 transition disabled:opacity-50">
            {isSubmitting ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
          </button>
          <p className="text-sm text-muted text-center">
            {mode === "login" ? "New to Orbit AI? " : "Already have an account? "}
            <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }} className="text-cyan hover:underline">
              {mode === "login" ? "Create an account" : "Log in"}</button>
          </p>
        </form>
      </main>
    </div>
  );
}
