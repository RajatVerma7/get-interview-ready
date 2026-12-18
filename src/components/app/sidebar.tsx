"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Search, Target } from "lucide-react";
import { NAV } from "./nav";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/misc";

export function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-2 py-3 scroll-thin">
      {NAV.map((g, gi) => (
        <div key={gi} className="flex flex-col gap-0.5">
          {g.label && !collapsed ? <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground/80">{g.label}</div> : null}
          {g.label && collapsed ? <div className="mx-2 my-1 h-px bg-border" /> : null}
          {g.items.map((it) => {
            const active = pathname === it.href || pathname.startsWith(`${it.href}/`);
            const Icon = it.icon;
            return (
              <Link
                key={it.href}
                href={it.href}
                onClick={onNavigate}
                title={collapsed ? it.label : undefined}
                className={cn(
                  "group flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors",
                  active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  collapsed && "justify-center px-0",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active && "text-accent")} />
                {!collapsed ? <span className="truncate">{it.label}</span> : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ collapsed, onToggle, onSearch }: { collapsed: boolean; onToggle: () => void; onSearch: () => void }) {
  return (
    <aside className={cn("sticky top-0 hidden h-screen shrink-0 flex-col border-r bg-surface md:flex transition-[width] duration-200", collapsed ? "w-14" : "w-60")}>
      <div className={cn("flex h-12 items-center border-b px-3", collapsed ? "justify-center" : "justify-between")}>
        {!collapsed ? (
          <Link href="/dashboard" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <span className="grid size-6 place-items-center rounded-md bg-accent text-accent-foreground"><Target className="size-3.5" /></span>
            Get Interview Ready
          </Link>
        ) : null}
        <button onClick={onToggle} className="rounded p-1 text-muted-foreground hover:bg-muted cursor-pointer" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
      </div>
      <div className="px-2 pt-3">
        <button
          onClick={onSearch}
          className={cn("flex h-8 w-full items-center gap-2 rounded-md border bg-surface-2 px-2 text-xs text-muted-foreground hover:bg-muted cursor-pointer", collapsed && "justify-center px-0")}
          aria-label="Search"
        >
          <Search className="size-3.5" />
          {!collapsed ? (<><span className="flex-1 text-left">Search everything</span><Kbd>⌘K</Kbd></>) : null}
        </button>
      </div>
      <SidebarNav collapsed={collapsed} />
    </aside>
  );
}
