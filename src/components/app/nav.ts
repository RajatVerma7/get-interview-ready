import {
  BarChart3, BookMarked, Boxes, Brain, CalendarRange, Code2, Cpu, FileUp, LayoutDashboard, Layers, Library, ListChecks,
  Map, Mic, Network, RefreshCcw, Server, Settings, Shapes, Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem { href: string; label: string; icon: LucideIcon; match?: string[] }
export interface NavGroup { label?: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  {
    label: "DSA Preparation",
    items: [
      { href: "/roadmap", label: "90-Day Roadmap", icon: Map },
      { href: "/problems", label: "Problem Bank", icon: Code2 },
      { href: "/topics", label: "Topic Sheets", icon: Library },
      { href: "/import", label: "Import Workbook", icon: FileUp },
    ],
  },
  {
    label: "Design Tracks",
    items: [
      { href: "/tracks/lld", label: "LLD Preparation", icon: Boxes },
      { href: "/tracks/hld", label: "HLD Preparation", icon: Layers },
      { href: "/tracks/system-design", label: "System Design", icon: Workflow },
      { href: "/tracks/distributed-systems", label: "Distributed Systems", icon: Network },
      { href: "/tracks/backend", label: "Backend Fundamentals", icon: Server },
      { href: "/tracks/design-patterns", label: "Design Patterns", icon: Shapes },
      { href: "/design-roadmap", label: "Design Roadmap", icon: CalendarRange },
    ],
  },
  {
    label: "Practice & Review",
    items: [
      { href: "/mocks", label: "Mock Interviews", icon: Mic },
      { href: "/revisions", label: "Revision Center", icon: RefreshCcw },
      { href: "/resources", label: "Learning Resources", icon: BookMarked },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/journal", label: "Study Log", icon: ListChecks },
    ],
  },
  { items: [{ href: "/settings", label: "Settings", icon: Settings }] },
];

export const TRACK_ICON: Record<string, LucideIcon> = {
  lld: Boxes, hld: Layers, "system-design": Workflow, "distributed-systems": Network, backend: Server, "design-patterns": Shapes,
};
export { Brain, Cpu };
