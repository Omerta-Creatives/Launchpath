"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { InfoTooltip } from "@/components/ui/info-tooltip";
import { useAuth } from "@/providers/AuthProvider";
import type { ResumeFormData } from "@/types/resume";

export function scoreResumeData(data: ResumeFormData | null | undefined) {
  if (!data) return 0;

  const checks = [
    Boolean(data.personalInfo?.name && data.personalInfo?.email),
    Boolean(data.personalInfo?.summary && data.personalInfo.summary.trim().length >= 25),
    Boolean(data.education && data.education.length > 0),
    Boolean(data.experience && data.experience.length > 0),
    Boolean(data.skills && data.skills.length >= 3),
  ];

  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}

export function ResumeScoreCard() {
  const { user } = useAuth();
  const [score, setScore] = useState<number | null>(null);
  const [hasResume, setHasResume] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch("/api/resumes", { cache: "no-store" });
        const payload = await res.json().catch(() => null);
        if (cancelled) return;

        const rows = Array.isArray(payload?.data) ? payload.data : [];
        if (!res.ok || rows.length === 0) {
          setScore(0);
          setHasResume(false);
          return;
        }

        setHasResume(true);
        setScore(scoreResumeData(rows[0].data as ResumeFormData));
      } catch {
        if (!cancelled) {
          setScore(0);
          setHasResume(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-semibold">
          <FileText className="size-5 text-primary" />
          Resume Readiness
          <InfoTooltip text="Checks whether your latest resume has contact info, a strong summary, education, experience, and 3+ skills." />
        </CardTitle>
        <CardDescription>
          Completeness index based on your most recently updated resume.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {score === null ? (
          <div className="space-y-3">
            <div className="h-9 w-16 animate-pulse rounded-md bg-muted/70" />
            <div className="h-2 w-full animate-pulse rounded-full bg-muted/60" />
          </div>
        ) : !hasResume ? (
          <p className="text-sm text-muted-foreground">
            No resume yet.{" "}
            <Link href="/dashboard/resume/new" className="font-medium text-primary hover:underline">
              Create one
            </Link>{" "}
            to unlock ATS scoring and AI tailoring.
          </p>
        ) : (
          <>
            <div className="mb-3 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-bold tabular-nums tracking-tight text-primary">
                {score}%
              </span>
              <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">
                ATS Baseline
              </span>
            </div>
            <Progress value={score} className="h-2" />
            <p className="mt-3.5 text-xs leading-relaxed text-muted-foreground">
              Quantified outcomes, clear section structure, and role-specific keywords increase interview conversion.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
