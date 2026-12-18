import { Suspense } from "react";
import { AppShell } from "@/components/app/app-shell";

// The app is fully client-rendered per user (data is fetched through RLS in the
// browser), so the shell streams in after the static prerender.

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
