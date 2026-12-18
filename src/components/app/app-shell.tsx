"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { LogOut, Menu, Moon, Search, Settings, Sun, Target, TriangleAlert, User, X } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { useData } from "@/lib/store";
import { Sidebar, SidebarNav } from "./sidebar";
import { CommandPalette } from "./command-palette";
import { applyTheme, readTheme } from "./theme";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { Skeleton } from "@/components/ui/misc";

const COLLAPSE_KEY = "dsa-sidebar-collapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { status, error, profile, load, reset } = useData();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [email, setEmail] = React.useState<string | null>(null);
  const [dark, setDark] = React.useState(true);

  // Auth: load data for the signed-in user, redirect otherwise.
  React.useEffect(() => {
    const supabase = getSupabase();
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      if (!data.user) {
        router.replace("/login");
        return;
      }
      setEmail(data.user.email ?? null);
      if (useData.getState().userId !== data.user.id || useData.getState().status === "idle") void load(data.user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        reset();
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [load, reset, router]);

  React.useEffect(() => {
    try { setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1"); } catch { /* ignore */ }
    const t = readTheme();
    setDark(t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
  }, []);

  // Keep theme in sync with the profile once loaded.
  React.useEffect(() => {
    if (profile?.theme) {
      applyTheme(profile.theme);
      setDark(document.documentElement.classList.contains("dark"));
    }
  }, [profile?.theme]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try { localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1"); } catch { /* ignore */ }
      return !c;
    });
  };

  const toggleTheme = async () => {
    const next = dark ? "light" : "dark";
    applyTheme(next);
    setDark(!dark);
    if (useData.getState().profile) await useData.getState().updateProfile({ theme: next }).catch(() => undefined);
  };

  const signOut = async () => {
    await getSupabase().auth.signOut();
    reset();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} onSearch={() => setSearchOpen(true)} />

      {/* Mobile drawer */}
      <D.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-40 bg-black/50 md:hidden" />
          <D.Content className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r bg-surface md:hidden">
            <D.Title className="sr-only">Navigation</D.Title>
            <D.Description className="sr-only">Main navigation</D.Description>
            <div className="flex h-12 items-center justify-between border-b px-3">
              <span className="flex items-center gap-2 text-sm font-semibold"><Target className="size-4 text-accent" /> Get Interview Ready</span>
              <D.Close className="rounded p-1 hover:bg-muted" aria-label="Close menu"><X className="size-4" /></D.Close>
            </div>
            <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </D.Content>
        </D.Portal>
      </D.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur md:px-6">
          <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <button onClick={() => setSearchOpen(true)} className="flex h-8 flex-1 items-center gap-2 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted md:hidden cursor-pointer">
            <Search className="size-3.5" /> Search
          </button>
          <div className="hidden flex-1 md:block" />
          <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label="Toggle theme">
            {dark ? <Sun /> : <Moon />}
          </Button>
          <Dropdown>
            <DropdownTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Account"><User /></Button>
            </DropdownTrigger>
            <DropdownContent>
              <DropdownLabel>{email ?? "Account"}</DropdownLabel>
              <DropdownSeparator />
              <DropdownItem asChild><Link href="/settings"><Settings /> Settings</Link></DropdownItem>
              <DropdownItem onSelect={signOut}><LogOut /> Sign out</DropdownItem>
            </DropdownContent>
          </Dropdown>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-6 md:px-6">
          {status === "error" ? (
            <div className="mx-auto mt-16 max-w-md rounded-lg border bg-surface p-6 text-center">
              <TriangleAlert className="mx-auto size-6 text-danger" />
              <p className="mt-3 text-sm font-medium">Could not load your data</p>
              <p className="mt-1 text-xs text-muted-foreground">{error}</p>
              <p className="mt-2 text-xs text-muted-foreground">Check that the database migrations have been applied (see README).</p>
              <Button className="mt-4" onClick={() => { const id = useData.getState().userId; if (id) void load(id); }}>Retry</Button>
            </div>
          ) : status !== "ready" ? (
            <LoadingSkeleton />
          ) : null}
          {/* The page is always mounted (hidden until data is ready) so the route segment renders. */}
          <div hidden={status !== "ready"}>{children}</div>
        </main>
      </div>
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-7 w-56" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
