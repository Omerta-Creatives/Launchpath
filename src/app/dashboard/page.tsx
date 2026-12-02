"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Command,
  GraduationCap,
  HandCoins,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { ResumeScoreCard } from "@/components/dashboard/ResumeScoreCard";
import { RecommendedJobs } from "@/components/dashboard/RecommendedJobs";
import { RecentApplications } from "@/components/dashboard/RecentApplications";
import { UpcomingDeadlines } from "@/components/dashboard/UpcomingDeadlines";
import { PipelineStats } from "@/components/dashboard/PipelineStats";
import { DeadlineBadge } from "@/components/dashboard/DeadlineBadge";
import { InfoTooltip } from "@/components/ui/info-tooltip";
import { openCommandPalette } from "@/components/topbar/CommandPalette";
import { useAuth } from "@/providers/AuthProvider";
import { describeDeadline } from "@/lib/deadlines";
import { opportunityDetailHref } from "@/lib/opportunity-links";
import { scholarshipData, grantData, jobData, admissionData } from "@/data/opportunities";
import type { OpportunityType } from "@/lib/types";

type UsagePayload = {
  plan: string;
  limits: {
    coverLettersPerMonth: number;
    resumes: number;
    applications: number;
    interviews: number;
  };
  usage: {
    coverLetters: number;
    resumes: number;
    applications: number;
    interviews: number;
  };
  usagePct: {
    coverLetters: number;
    resumes: number;
    applications: number;
    interviews: number;
  };
};

type ResourceCard = {
  type: OpportunityType;
  code: string;
  title: string;
  href: string;
  note: string;
  icon: LucideIcon;
};

type OpportunityCounts = Record<OpportunityType, number>;

const EMPTY_USAGE: UsagePayload = {
  plan: "starter",
  limits: {
    coverLettersPerMonth: 20,
    resumes: 5,
    applications: 50,
    interviews: 20,
  },
  usage: {
    coverLetters: 0,
    resumes: 0,
    applications: 0,
    interviews: 0,
  },
  usagePct: {
    coverLetters: 0,
    resumes: 0,
    applications: 0,
    interviews: 0,
  },
};

const STATIC_COUNTS: OpportunityCounts = {
  scholarship: scholarshipData.length,
  grant: grantData.length,
  job: jobData.length,
  admission: admissionData.length,
};

const RESOURCE_CARDS: ResourceCard[] = [
  {
    type: "scholarship",
    code: "TRK-01",
    title: "2027 Scholarships",
    href: "/dashboard/scholarships",
    note: "Verified full-funding & fellowship programmes.",
    icon: GraduationCap,
  },
  {
    type: "admission",
    code: "TRK-02",
    title: "Graduate Admissions",
    href: "/dashboard/admissions",
    note: "Scholarship-linked Master's & doctoral tracks.",
    icon: Users,
  },
  {
    type: "grant",
    code: "TRK-03",
    title: "Grants & Fellowships",
    href: "/dashboard/grants",
    note: "Open research, innovation, and project grants.",
    icon: HandCoins,
  },
  {
    type: "job",
    code: "TRK-04",
    title: "Jobs available",
    href: "/dashboard/jobs",
    note: "Curated remote & global roles worth reviewing.",
    icon: BriefcaseBusiness,
  },
];

const QUICK_ACTIONS = [
  {
    code: "ACT-01",
    title: "Polish your resume",
    body: "Build or tailor role-specific CV versions with live ATS readiness scoring.",
    href: "/dashboard/resume",
  },
  {
    code: "ACT-02",
    title: "Draft an essay or cover letter",
    body: "Use AI Essay Coach or Cover Letter Studio to ship persuasive drafts faster.",
    href: "/dashboard/essays",
  },
  {
    code: "ACT-03",
    title: "Review application pipeline",
    body: "Filter by track, export CSV, and advance upcoming submissions.",
    href: "/dashboard/applications",
  },
];

function formatPlanLabel(plan: string) {
  if (!plan) return "Starter";
  return `${plan.charAt(0).toUpperCase()}${plan.slice(1)}`;
}

async function countFrom(url: string, signal: AbortSignal): Promise<number | null> {
  try {
    const res = await fetch(url, { cache: "no-store", signal });
    const payload = await res.json();
    if (!res.ok) return null;
    const total = Number(payload?.meta?.total);
    if (Number.isFinite(total)) return total;
    return Array.isArray(payload?.data) ? payload.data.length : null;
  } catch {
    return null;
  }
}

function UsageRow({
  label,
  used,
  limit,
  pct,
  hint,
}: {
  label: string;
  used: number;
  limit: number;
  pct: number;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
          {label}
          {hint && <InfoTooltip text={hint} />}
        </span>
        <span className="font-mono font-semibold tabular-nums text-foreground">
          {used} <span className="text-muted-foreground">/ {limit}</span>
        </span>
      </div>
      <Progress value={pct} />
    </div>
  );
}

export default function OverviewPage() {
  const { user } = useAuth();
  const [usage, setUsage] = useState<UsagePayload>(EMPTY_USAGE);
  const [usageLoading, setUsageLoading] = useState(true);
  const [counts, setCounts] = useState<OpportunityCounts>(STATIC_COUNTS);
  const [countsLoading, setCountsLoading] = useState(true);
  const [focus, setFocus] = useState<OpportunityType[]>([]);

  const featuredScholarships = useMemo(() => {
    return scholarshipData
      .filter((s) => s.coverage === "Full Funding" && !describeDeadline(s.deadline).passed)
      .sort((a, b) => {
        const da = a.deadline === "Rolling" ? "9999-12-31" : a.deadline;
        const db = b.deadline === "Rolling" ? "9999-12-31" : b.deadline;
        return da.localeCompare(db);
      })
      .slice(0, 3);
  }, []);

  const fullFundedTotal = useMemo(
    () => scholarshipData.filter((s) => s.coverage === "Full Funding").length,
    []
  );

  useEffect(() => {
    const controller = new AbortController();

    async function loadUsage() {
      setUsageLoading(true);
      try {
        const res = await fetch("/api/billing/usage", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload?.error || "Failed to load usage");
        setUsage(payload?.data || EMPTY_USAGE);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);
        setUsage(EMPTY_USAGE);
      } finally {
        if (!controller.signal.aborted) setUsageLoading(false);
      }
    }

    async function loadCounts() {
      const [scholarship, grant, job, admission] = await Promise.all([
        countFrom("/api/scholarships?query=", controller.signal),
        countFrom("/api/grants?query=", controller.signal),
        countFrom("/api/jobs?query=", controller.signal),
        countFrom("/api/admissions?country=&field=", controller.signal),
      ]);
      if (controller.signal.aborted) return;

      setCounts({
        scholarship: scholarship ?? STATIC_COUNTS.scholarship,
        grant: grant ?? STATIC_COUNTS.grant,
        job: job ?? STATIC_COUNTS.job,
        admission: admission ?? STATIC_COUNTS.admission,
      });
      setCountsLoading(false);
    }

    async function loadFocus() {
      try {
        const res = await fetch("/api/settings", { cache: "no-store", signal: controller.signal });
        const payload = await res.json();
        const stored = payload?.data?.onboarding?.focus;
        if (Array.isArray(stored)) setFocus(stored as OpportunityType[]);
      } catch {
        // Focus is optional
      }
    }

    loadUsage();
    loadCounts();
    loadFocus();

    return () => controller.abort();
  }, []);

  const resourceCards = useMemo(() => {
    if (focus.length === 0) return RESOURCE_CARDS;
    const rank = new Map(focus.map((type, i) => [type, i]));
    return [...RESOURCE_CARDS].sort((a, b) => {
      const ra = rank.has(a.type) ? (rank.get(a.type) as number) : 99;
      const rb = rank.has(b.type) ? (rank.get(b.type) as number) : 99;
      return ra - rb;
    });
  }, [focus]);

  const usageSummary = [
    {
      label: "Resumes",
      used: usage.usage.resumes,
      limit: usage.limits.resumes,
      pct: usage.usagePct.resumes,
      hint: "Total resumes saved to your Neon workspace on your current plan.",
    },
    {
      label: "Applications",
      used: usage.usage.applications,
      limit: usage.limits.applications,
      pct: usage.usagePct.applications,
      hint: "Total applications you're tracking across scholarships, admissions, grants, and jobs.",
    },
    {
      label: "Interviews",
      used: usage.usage.interviews,
      limit: usage.limits.interviews,
      pct: usage.usagePct.interviews,
      hint: "Total interviews logged in Interview Prep Studio.",
    },
    {
      label: "Cover letters",
      used: usage.usage.coverLetters,
      limit: usage.limits.coverLettersPerMonth,
      pct: usage.usagePct.coverLetters,
      hint: "AI cover letter generations this month. Resets monthly.",
    },
  ];

  const countValue = (value: number) =>
    countsLoading ? (
      <span className="inline-block h-7 w-14 animate-pulse rounded-md bg-muted/70" />
    ) : (
      <span className="font-mono tabular-nums">{value}</span>
    );

  const planBadgeText =
    user?.role === "superadmin"
      ? "SUPERADMIN"
      : usage.plan === "team"
        ? "TEAM"
        : usage.plan === "pro"
          ? "PRO"
          : "FREE";

  return (
    <div className="space-y-8 pb-8">
      <Card className="relative overflow-hidden p-7 sm:p-9 lg:p-10">
        <div className="pointer-events-none absolute right-0 top-0 size-60 rounded-full bg-primary/8 blur-3xl" />

        <div className="relative grid gap-8 xl:grid-cols-[1.15fr_0.85fr] xl:items-center">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="w-fit">
                <Sparkles className="size-3.5 text-primary" />
                Command Center
              </Badge>
              {user?.role === "superadmin" && (
                <Badge variant="success" className="gap-1">
                  <ShieldCheck className="size-3" />
                  Superadmin Workspace
                </Badge>
              )}
            </div>

            <div className="space-y-2.5">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl lg:leading-[1.12]">
                {user?.name
                  ? `Welcome back, ${user.name.split(" ")[0]}.`
                  : "Keep every opportunity moving with less friction."}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Your Neon-synced pipeline, 2027 Master&apos;s Scholarship Directory, and AI writing
                studios — ready from one workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild>
                <Link href="/dashboard/scholarships">
                  Explore 2027 Directory
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button variant="outline" onClick={openCommandPalette}>
                <Command className="size-3.5" />
                Quick jump
                <kbd className="ml-1 rounded border border-border/80 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  ⌘K
                </kbd>
              </Button>
            </div>

            <div className="grid divide-y divide-border/75 overflow-hidden rounded-xl border border-border/80 bg-background/55 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Active tier
                </p>
                <p className="mt-1.5 font-display text-xl font-semibold">
                  {formatPlanLabel(usage.plan)}
                </p>
              </div>
              <div className="px-4 py-3.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Pipeline tracked
                </p>
                <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
                  {usageLoading ? "—" : usage.usage.applications}
                </p>
              </div>
              <div className="px-4 py-3.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  2027 Full-Funded
                </p>
                <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-primary">
                  {fullFundedTotal}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/85 bg-background/70 p-5 shadow-sm">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                  2027 Directory Radar
                </p>
                <h2 className="mt-0.5 text-sm font-semibold">Next Full-Funding Windows</h2>
              </div>
              <Badge variant="success" className="text-[10px]">
                Live Catalog
              </Badge>
            </div>

            <div className="space-y-2.5">
              {featuredScholarships.map((sch) => (
                <Link
                  key={sch.id}
                  href={opportunityDetailHref("scholarship", sch.id)}
                  className="group flex items-start justify-between gap-3 rounded-xl border border-border/75 bg-card/85 p-3 transition-colors hover:border-primary/35"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold group-hover:text-primary">
                      {sch.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {sch.provider} · {sch.country}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <DeadlineBadge value={sch.deadline} />
                    <ArrowUpRight className="size-3.5 text-muted-foreground group-hover:text-primary" />
                  </div>
                </Link>
              ))}
            </div>

            <div className="mt-3.5 flex items-center justify-between border-t border-border/70 pt-3 text-xs">
              <span className="text-muted-foreground">
                {counts.scholarship} scholarships · {counts.admission} admissions
              </span>
              <Link
                href="/dashboard/scholarships"
                className="font-semibold text-primary hover:underline"
              >
                View all →
              </Link>
            </div>
          </div>
        </div>
      </Card>

      <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {resourceCards.map((card) => {
          const Icon = card.icon;
          const isFocus = focus.includes(card.type);

          return (
            <Link key={card.type} href={card.href} className="group outline-none">
              <Card className="hover-card h-full py-5">
                <CardContent className="flex h-full flex-col justify-between gap-5 px-5">
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <span className="flex items-center gap-2">
                      {isFocus ? (
                        <Badge variant="default" className="text-[10px]">
                          Focus
                        </Badge>
                      ) : (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {card.code}
                        </span>
                      )}
                      <ArrowRight className="size-4 translate-x-0 text-muted-foreground transition-transform duration-160 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-1 group-hover:text-primary" />
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{card.title}</p>
                    <p className="mt-1.5 text-3xl font-semibold tracking-tight">
                      {countValue(counts[card.type])}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {card.note}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="grid gap-6 lg:grid-cols-2">
          <UpcomingDeadlines />
          <ResumeScoreCard />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Plan Quota</CardTitle>
            <CardDescription>
              Resource utilization across your current billing cycle.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {usageLoading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="space-y-2">
                    <div className="h-3.5 w-28 animate-pulse rounded-md bg-muted/80" />
                    <div className="h-2 w-full animate-pulse rounded-full bg-muted/70" />
                  </div>
                ))}
              </div>
            ) : (
              usageSummary.map((item) => <UsageRow key={item.label} {...item} />)
            )}

            <div className="rounded-xl border border-border/80 bg-background/50 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">
                  Active Tier: {formatPlanLabel(usage.plan)}
                </p>
                <Badge
                  variant={planBadgeText === "SUPERADMIN" ? "success" : "outline"}
                  className="font-mono text-[10px]"
                >
                  {planBadgeText}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {usage.plan === "starter"
                  ? "Upgrade when you want higher saved resume limits, more AI studio runs, or cohort capacity."
                  : "Full high-volume workspace limits and automated deadline alerts are active."}
              </p>
              <Button variant="outline" size="sm" className="mt-3.5 w-full" asChild>
                <Link href="/dashboard/settings#billing">
                  {usage.plan === "starter" ? "Upgrade to Pro" : "Manage billing & plan"}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <PipelineStats />
        <RecentApplications />
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <RecommendedJobs />
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">High-Leverage Next Actions</CardTitle>
            <CardDescription>
              Keep your pipeline moving with focused, compound updates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {QUICK_ACTIONS.map((action) => (
              <div
                key={action.title}
                className="flex items-center justify-between gap-4 rounded-xl border border-border/80 bg-background/50 p-4 transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-border"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      {action.code}
                    </span>
                    <p className="text-sm font-semibold">{action.title}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{action.body}</p>
                </div>
                <Button variant="outline" size="sm" className="shrink-0" asChild>
                  <Link href={action.href}>
                    Open
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
