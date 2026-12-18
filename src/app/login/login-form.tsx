"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Target } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "At least 8 characters"),
  name: z.string().max(60).optional(),
});
type Values = z.infer<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = React.useState<"signin" | "signup">("signin");
  const [message, setMessage] = React.useState<{ tone: "error" | "info"; text: string } | null>(
    params.get("error") ? { tone: "error", text: params.get("error")! } : null,
  );
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = async (v: Values) => {
    setMessage(null);
    const supabase = getSupabase();
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password });
      if (error) return setMessage({ tone: "error", text: error.message });
      const next = params.get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
      router.refresh();
    } else {
      const { data, error } = await supabase.auth.signUp({
        email: v.email,
        password: v.password,
        options: { data: { display_name: v.name || undefined }, emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) return setMessage({ tone: "error", text: error.message });
      if (data.session) {
        router.replace("/dashboard");
        router.refresh();
      } else {
        setMessage({ tone: "info", text: "Check your email to confirm your account, then sign in." });
        setMode("signin");
      }
    }
  };

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground"><Target className="size-5" /></span>
          <h1 className="mt-4 text-lg font-semibold tracking-tight">Get Interview Ready</h1>
          <p className="mt-1 text-sm text-muted-foreground">DSA, LLD, HLD & system design — one place, real progress.</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-lg border bg-surface p-5 shadow-card" noValidate>
          {mode === "signup" ? (
            <div className="space-y-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" autoComplete="name" {...register("name")} />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" {...register("email")} />
            {formState.errors.email ? <p className="text-xs text-danger">{formState.errors.email.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} {...register("password")} />
            {formState.errors.password ? <p className="text-xs text-danger">{formState.errors.password.message}</p> : null}
          </div>
          {message ? <p className={message.tone === "error" ? "text-xs text-danger" : "text-xs text-info"}>{message.text}</p> : null}
          <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          {mode === "signin" ? "No account yet?" : "Already have an account?"}{" "}
          <button className="text-accent hover:underline cursor-pointer" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(null); }}>
            {mode === "signin" ? "Create one" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}
