"use client";

import { Check, Circle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { scoreResumeData } from "@/components/dashboard/ResumeScoreCard";
import { cn } from "@/lib/utils";
import type { PersonalInfo, Education, Experience, Achievement, ResumeFormData } from "@/types/resume";

interface ResumePreviewProps {
  title?: string;
  personalInfo?: PersonalInfo;
  education?: Education[];
  workExperience?: Experience[];
  skills?: string[];
  achievements?: Achievement[];
}

export default function ResumePreview({
  title,
  personalInfo = { name: "", email: "", phone: "" },
  education = [],
  workExperience = [],
  skills = [],
  achievements = [],
}: ResumePreviewProps) {
  const fullData: ResumeFormData = {
    title,
    personalInfo,
    education,
    experience: workExperience,
    skills,
    achievements,
  };

  const score = scoreResumeData(fullData);
  const checks = [
    { label: "Contact", ok: Boolean(personalInfo?.name && personalInfo?.email) },
    { label: "Summary", ok: Boolean(personalInfo?.summary && personalInfo.summary.trim().length >= 25) },
    { label: "Education", ok: education.length > 0 },
    { label: "Experience", ok: workExperience.length > 0 },
    { label: "3+ Skills", ok: skills.length >= 3 },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border/80 bg-card/85 p-4 shadow-xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Live ATS Readiness
            </span>
            <Badge variant={score >= 80 ? "success" : "outline"} className="font-mono text-[11px]">
              {score}%
            </Badge>
          </div>
          {title && (
            <span className="truncate font-mono text-[11px] text-muted-foreground">{title}</span>
          )}
        </div>
        <Progress value={score} className="h-1.5" />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {checks.map((item) => (
            <span
              key={item.label}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px]",
                item.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-border/70 bg-background/50 text-muted-foreground"
              )}
            >
              {item.ok ? <Check className="size-2.5" /> : <Circle className="size-2" />}
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <article
        aria-label="Live resume preview"
        className="rounded-2xl border border-border/85 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 sm:p-7"
      >
        <header className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
            {personalInfo.name?.trim() || "Your Full Name"}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span>{personalInfo.email?.trim() || "email@domain.com"}</span>
            {personalInfo.phone?.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span>{personalInfo.phone.trim()}</span>
              </>
            )}
          </div>
        </header>

        <div className="mt-4 space-y-4 text-xs leading-relaxed">
          {personalInfo.summary?.trim() ? (
            <section className="space-y-1">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Professional Summary
              </h3>
              <p className="text-slate-700 dark:text-slate-300">{personalInfo.summary.trim()}</p>
            </section>
          ) : null}

          <section className="space-y-2">
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Experience
            </h3>
            {workExperience.length === 0 ? (
              <p className="italic text-slate-400 dark:text-slate-600">
                Add internships, research, or work experience in Step 04.
              </p>
            ) : (
              <div className="space-y-2.5">
                {workExperience.map((exp, i) => (
                  <div key={i} className="space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {exp.role || "Role"}
                        {exp.company ? ` · ${exp.company}` : ""}
                      </p>
                      {exp.duration && (
                        <span className="shrink-0 font-mono text-[11px] text-slate-500">
                          {exp.duration}
                        </span>
                      )}
                    </div>
                    {exp.description && (
                      <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">
                        {exp.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Education
            </h3>
            {education.length === 0 ? (
              <p className="italic text-slate-400 dark:text-slate-600">
                Add degrees, universities, and graduation years in Step 02.
              </p>
            ) : (
              <div className="space-y-1.5">
                {education.map((edu, i) => (
                  <div key={i} className="flex items-baseline justify-between gap-2">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      <span className="font-semibold">{edu.school || "Institution"}</span>
                      {edu.degree ? ` — ${edu.degree}` : ""}
                    </p>
                    {edu.year && (
                      <span className="shrink-0 font-mono text-[11px] text-slate-500">
                        {edu.year}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-1.5">
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Core Skills
            </h3>
            {skills.length === 0 ? (
              <p className="italic text-slate-400 dark:text-slate-600">
                Add at least 3 technical, research, or domain skills in Step 03.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((s, i) => (
                  <span
                    key={i}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}
          </section>

          {achievements.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Honours &amp; Achievements
              </h3>
              <div className="space-y-1.5">
                {achievements.map((ach, i) => (
                  <div key={i}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {ach.title}
                      </p>
                      {ach.date && (
                        <span className="shrink-0 font-mono text-[11px] text-slate-500">
                          {ach.date}
                        </span>
                      )}
                    </div>
                    {ach.description && (
                      <p className="text-slate-700 dark:text-slate-300">{ach.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}
