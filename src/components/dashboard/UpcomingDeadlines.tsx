"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarClock, FolderKanban, UserCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DeadlineBadge } from "@/components/dashboard/DeadlineBadge";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { describeDeadline } from "@/lib/deadlines";

type MilestoneItem = {
  id: string;
  kind: "Application" | "Reference" | "Interview";
  title: string;
  status: string;
  date: string;
  href: string;
};

export function UpcomingDeadlines() {
  const [items, setItems] = useState<MilestoneItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const opts = { cache: "no-store" as const, signal: controller.signal };

    Promise.all([
      fetch("/api/applications?upcoming=1&limit=5", opts).then((r) => r.json()).catch(() => null),
      fetch("/api/recommenders", opts).then((r) => r.json()).catch(() => null),
      fetch("/api/interview?upcoming=1&limit=5", opts).then((r) => r.json()).catch(() => null),
    ])
      .then(([appsPayload, recsPayload, intPayload]) => {
        if (!appsPayload?.success && !recsPayload?.success && !intPayload?.success) {
          throw new Error("Failed");
        }

        const merged: MilestoneItem[] = [];

        const apps = Array.isArray(appsPayload?.data) ? appsPayload.data : [];
        for (const app of apps as Array<{
          id: string;
          program: string;
          status: string;
          deadline: string | null;
        }>) {
          if (app.deadline && !describeDeadline(app.deadline).passed) {
            merged.push({
              id: `app-${app.id}`,
              kind: "Application",
              title: app.program,
              status: app.status,
              date: app.deadline,
              href: "/dashboard/applications",
            });
          }
        }

        const recs = Array.isArray(recsPayload?.data) ? recsPayload.data : [];
        for (const rec of recs as Array<{
          id: string;
          name: string;
          status: string;
          due_date: string | null;
        }>) {
          if (
            rec.due_date &&
            (rec.status === "To ask" || rec.status === "Requested") &&
            !describeDeadline(rec.due_date).passed
          ) {
            merged.push({
              id: `rec-${rec.id}`,
              kind: "Reference",
              title: `Ref letter · ${rec.name}`,
              status: rec.status,
              date: rec.due_date,
              href: "/dashboard/recommenders",
            });
          }
        }

        const interviews = Array.isArray(intPayload?.data) ? intPayload.data : [];
        for (const iv of interviews as Array<{
          id: string;
          candidate: string;
          position: string;
          status: string;
          date: string;
        }>) {
          if (iv.date && iv.status !== "Completed" && !describeDeadline(iv.date).passed) {
            merged.push({
              id: `int-${iv.id}`,
              kind: "Interview",
              title: `${iv.candidate} · ${iv.position}`,
              status: iv.status,
              date: iv.date,
              href: "/dashboard/interview-prep",
            });
          }
        }

        merged.sort((a, b) => a.date.localeCompare(b.date));
        setItems(merged.slice(0, 6));
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error(err);
        setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-semibold">
          <CalendarClock className="size-5 text-primary" />
          Milestone Radar
        </CardTitle>
        <CardDescription>
          Nearest application deadlines, reference due dates, and scheduled interviews.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {loading ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-14 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </div>
        ) : error ? (
          <p className="text-sm text-muted-foreground">Couldn&apos;t load milestones right now.</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing urgent due. Add deadlines to your applications, recommenders, or interviews to track
            them here.{" "}
            <Link href="/dashboard/applications" className="font-medium text-primary hover:underline">
              Open pipeline
            </Link>
            .
          </p>
        ) : (
          <>
            {items.map((item) => {
              const KindIcon =
                item.kind === "Reference"
                  ? UserCheck
                  : item.kind === "Interview"
                    ? CalendarClock
                    : FolderKanban;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border/80 bg-background/50 p-3.5 transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-primary/35 hover:bg-background/80"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <KindIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      <h4 className="truncate text-sm font-semibold">{item.title}</h4>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        {item.kind}
                      </Badge>
                      <StatusBadge status={item.status} />
                    </div>
                  </div>
                  <DeadlineBadge value={item.date} className="shrink-0" />
                </Link>
              );
            })}
            <Button variant="ghost" size="sm" className="mt-1 px-0" asChild>
              <Link href="/dashboard/applications">
                View full pipeline
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
