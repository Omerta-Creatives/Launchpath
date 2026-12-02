"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  CalendarClock,
  FileText,
  FolderKanban,
  GraduationCap,
  HandCoins,
  LayoutDashboard,
  Loader2,
  Mail,
  PenLine,
  Plus,
  Rocket,
  Search,
  Settings,
  UserCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SearchResultItem } from "@/app/api/search/route";

export const OPEN_COMMAND_PALETTE_EVENT = "launchpath:open-command-palette";

export function openCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
  }
}

type CommandEntry = {
  id: string;
  group: "Quick Actions" | "Workspace" | "Your Items" | "2027 Directory & Feeds";
  title: string;
  subtitle?: string;
  badge?: string;
  href: string;
  icon: LucideIcon;
  keywords?: string;
};

const STATIC_ENTRIES: CommandEntry[] = [
  {
    id: "act-scholarships",
    group: "Quick Actions",
    title: "Explore 2027 Global Scholarships",
    subtitle: "38+ fully funded Master's & fellowship programmes",
    href: "/dashboard/scholarships",
    icon: GraduationCap,
    keywords: "chevening gates erasmus daad fulbright funding",
  },
  {
    id: "act-new-resume",
    group: "Quick Actions",
    title: "Build a New Resume",
    subtitle: "Open multi-step ATS resume builder with live preview",
    href: "/dashboard/resume/new",
    icon: Plus,
    keywords: "cv create resume builder",
  },
  {
    id: "act-new-essay",
    group: "Quick Actions",
    title: "Start a Scholarship Essay or Statement",
    subtitle: "Draft with word budget and AI Essay Coach",
    href: "/dashboard/essays?new=1",
    icon: PenLine,
    keywords: "personal statement sop motivation letter",
  },
  {
    id: "act-cover-letter",
    group: "Quick Actions",
    title: "Generate Tailored Cover Letter",
    subtitle: "AI Cover Letter Studio",
    href: "/dashboard/cover-letter",
    icon: Mail,
    keywords: "cover letter draft job",
  },
  {
    id: "nav-overview",
    group: "Workspace",
    title: "Overview Command Center",
    href: "/dashboard",
    icon: LayoutDashboard,
    keywords: "home dashboard stats",
  },
  {
    id: "nav-applications",
    group: "Workspace",
    title: "Applications Pipeline",
    href: "/dashboard/applications",
    icon: FolderKanban,
    keywords: "kanban board status track csv",
  },
  {
    id: "nav-saved",
    group: "Workspace",
    title: "Saved Opportunities",
    href: "/dashboard/saved",
    icon: Bookmark,
    keywords: "bookmarks shortlist",
  },
  {
    id: "nav-admissions",
    group: "Workspace",
    title: "Graduate Admissions Finder",
    href: "/dashboard/admissions",
    icon: Rocket,
    keywords: "universities masters jjwbgsp",
  },
  {
    id: "nav-grants",
    group: "Workspace",
    title: "Grants & Fellowships",
    href: "/dashboard/grants",
    icon: HandCoins,
    keywords: "funding research grants.gov",
  },
  {
    id: "nav-jobs",
    group: "Workspace",
    title: "Curated Jobs",
    href: "/dashboard/jobs",
    icon: Briefcase,
    keywords: "careers remote roles",
  },
  {
    id: "nav-interviews",
    group: "Workspace",
    title: "Interview Prep Studio",
    href: "/dashboard/interview-prep",
    icon: CalendarClock,
    keywords: "star questions mock prep",
  },
  {
    id: "nav-recommenders",
    group: "Workspace",
    title: "Recommenders & References",
    href: "/dashboard/recommenders",
    icon: UserCheck,
    keywords: "professors letters references",
  },
  {
    id: "nav-resumes",
    group: "Workspace",
    title: "Saved Resumes",
    href: "/dashboard/resume",
    icon: FileText,
    keywords: "cv versions ats tailor",
  },
  {
    id: "nav-settings",
    group: "Workspace",
    title: "Workspace & Security Settings",
    href: "/dashboard/settings",
    icon: Settings,
    keywords: "2fa password export account",
  },
];

function iconForCategory(cat: SearchResultItem["category"]): LucideIcon {
  switch (cat) {
    case "Application":
      return FolderKanban;
    case "Resume":
      return FileText;
    case "Essay":
      return PenLine;
    case "Cover Letter":
      return Mail;
    case "Interview":
      return CalendarClock;
    case "Recommender":
      return UserCheck;
    case "Scholarship":
      return GraduationCap;
    case "Admission":
      return Rocket;
    case "Grant":
      return HandCoins;
    case "Job":
      return Briefcase;
  }
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [remoteWorkspace, setRemoteWorkspace] = useState<SearchResultItem[]>([]);
  const [remoteOpportunities, setRemoteOpportunities] = useState<SearchResultItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setRemoteWorkspace([]);
      setRemoteOpportunities([]);
      setActiveIndex(0);
      return;
    }
    const id = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(id);
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setRemoteWorkspace([]);
      setRemoteOpportunities([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
        cache: "no-store",
      })
        .then((r) => r.json())
        .then((payload) => {
          if (!payload?.success) return;
          setRemoteWorkspace(Array.isArray(payload.data?.workspace) ? payload.data.workspace : []);
          setRemoteOpportunities(
            Array.isArray(payload.data?.opportunities) ? payload.data.opportunities : []
          );
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const entries = useMemo<CommandEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const matchedStatic = q
      ? STATIC_ENTRIES.filter((item) =>
          `${item.title} ${item.subtitle || ""} ${item.keywords || ""}`.toLowerCase().includes(q)
        )
      : STATIC_ENTRIES;

    const dynamicWorkspace: CommandEntry[] = remoteWorkspace.map((item) => ({
      id: item.id,
      group: "Your Items",
      title: item.title,
      subtitle: item.subtitle,
      badge: item.badge,
      href: item.href,
      icon: iconForCategory(item.category),
    }));

    const dynamicOpps: CommandEntry[] = remoteOpportunities.map((item) => ({
      id: item.id,
      group: "2027 Directory & Feeds",
      title: item.title,
      subtitle: item.subtitle,
      badge: item.badge,
      href: item.href,
      icon: iconForCategory(item.category),
    }));

    return [...dynamicWorkspace, ...dynamicOpps, ...matchedStatic];
  }, [query, remoteWorkspace, remoteOpportunities]);

  useEffect(() => {
    setActiveIndex(0);
  }, [entries.length, query]);

  const selectEntry = useCallback(
    (entry: CommandEntry | undefined) => {
      if (!entry) return;
      setOpen(false);
      router.push(entry.href);
    },
    [router]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        entries.length ? (prev - 1 + entries.length) % entries.length : 0
      );
    } else if (e.key === "Enter" && entries[activeIndex]) {
      e.preventDefault();
      selectEntry(entries[activeIndex]);
    }
  };

  const groups = useMemo(() => {
    const order: CommandEntry["group"][] = [
      "Your Items",
      "2027 Directory & Feeds",
      "Quick Actions",
      "Workspace",
    ];
    return order
      .map((groupName) => ({
        name: groupName,
        items: entries.filter((e) => e.group === groupName),
      }))
      .filter((g) => g.items.length > 0);
  }, [entries]);

  let flatCursor = -1;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label="Open workspace search and command palette"
        className="h-9 gap-2 rounded-xl border-border/80 bg-card/65 px-2.5 text-muted-foreground hover:text-foreground sm:px-3"
      >
        <Search className="size-3.5 shrink-0" />
        <span className="hidden text-xs md:inline">Search workspace & 2027 scholarships...</span>
        <span className="hidden text-xs sm:inline md:hidden">Search...</span>
        <kbd className="hidden rounded border border-border/80 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-block">
          ⌘K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
          <DialogTitle className="sr-only">Workspace Command Palette</DialogTitle>
          <DialogDescription className="sr-only">
            Search your applications, resumes, essays, and 2027 scholarship directory or jump to any tool.
          </DialogDescription>

          <div className="flex items-center gap-2.5 border-b border-border/75 px-4 py-3">
            {loading ? (
              <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
            ) : (
              <Search className="size-4 shrink-0 text-muted-foreground" />
            )}
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search applications, essays, resumes, Chevening, Erasmus, jobs..."
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="rounded px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                ESC
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto p-2">
            {groups.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No matching items or tools for &ldquo;{query}&rdquo;.
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.name} className="mb-2 last:mb-0">
                  <div className="px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {group.name}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      flatCursor += 1;
                      const idx = flatCursor;
                      const active = idx === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => selectEntry(item)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                            active
                              ? "bg-primary/12 text-foreground"
                              : "text-foreground/90 hover:bg-muted/60"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={cn(
                                "flex size-7 shrink-0 items-center justify-center rounded-md border",
                                active
                                  ? "border-primary/30 bg-primary/15 text-primary"
                                  : "border-border/70 bg-background/60 text-muted-foreground"
                              )}
                            >
                              <Icon className="size-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium leading-snug">{item.title}</p>
                              {item.subtitle && (
                                <p className="truncate text-xs text-muted-foreground">
                                  {item.subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {item.badge && (
                              <Badge variant="outline" className="text-[10px]">
                                {item.badge}
                              </Badge>
                            )}
                            <ArrowRight
                              className={cn(
                                "size-3.5 transition-opacity",
                                active ? "text-primary opacity-100" : "opacity-0"
                              )}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border/75 bg-muted/30 px-4 py-2 font-mono text-[11px] text-muted-foreground">
            <span>↑↓ Navigate · ↵ Open</span>
            <span>Neon Live Search</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
