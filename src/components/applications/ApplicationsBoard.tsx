"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, FileText, GripVertical, Mail, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DeadlineBadge } from "@/components/dashboard/DeadlineBadge";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/server/applications";

export type BoardApplication = {
  id: string;
  program: string;
  status: ApplicationStatus;
  date: string;
  deadline: string | null;
  url: string;
  resume_id: string | null;
  cover_letter_id: string | null;
  opportunity_type?: string | null;
};

const COLUMN_TONE: Record<ApplicationStatus, string> = {
  Draft: "border-t-border/90",
  "Pending Review": "border-t-info/55",
  "In Review": "border-t-info/55",
  Interviewing: "border-t-warning/65",
  Offer: "border-t-success/65",
  Accepted: "border-t-success/75",
  Rejected: "border-t-destructive/50",
  Withdrawn: "border-t-border/90",
};

export function ApplicationsBoard({
  applications,
  onMove,
  onEdit,
  movingId,
}: {
  applications: BoardApplication[];
  onMove: (id: string, status: ApplicationStatus) => void;
  onEdit: (app: BoardApplication) => void;
  movingId: string | null;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<ApplicationStatus | null>(null);

  const byStatus = new Map<ApplicationStatus, BoardApplication[]>(
    APPLICATION_STATUSES.map((status) => [status, []])
  );
  for (const app of applications) {
    byStatus.get(app.status)?.push(app);
  }

  const handleDrop = (status: ApplicationStatus) => {
    if (!dragId) return;
    const app = applications.find((a) => a.id === dragId);
    if (app && app.status !== status) onMove(dragId, status);
    setDragId(null);
    setOverColumn(null);
  };

  const stepStage = (app: BoardApplication, delta: -1 | 1) => {
    const idx = APPLICATION_STATUSES.indexOf(app.status);
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < APPLICATION_STATUSES.length) {
      onMove(app.id, APPLICATION_STATUSES[nextIdx]);
    }
  };

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex min-w-max gap-3.5" role="region" aria-label="Application pipeline stages">
        {APPLICATION_STATUSES.map((status, stageIdx) => {
          const items = byStatus.get(status) || [];
          const isOver = overColumn === status;

          return (
            <section
              key={status}
              aria-label={`${status} (${items.length})`}
              onDragOver={(e) => {
                e.preventDefault();
                if (overColumn !== status) setOverColumn(status);
              }}
              onDragLeave={() => setOverColumn((c) => (c === status ? null : c))}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(status);
              }}
              className={cn(
                "flex w-[268px] shrink-0 flex-col rounded-2xl border border-border/80 border-t-[3px] bg-card/65 p-3 transition-[background-color,box-shadow,border-color] duration-160 ease-[cubic-bezier(0.23,1,0.32,1)]",
                COLUMN_TONE[status],
                isOver && "bg-primary/6 ring-2 ring-primary/35"
              )}
            >
              <header className="flex items-center justify-between px-1.5 pb-3">
                <h2 className="text-xs font-semibold tracking-tight">{status}</h2>
                <Badge variant="secondary" className="font-mono text-[10px] tabular-nums">
                  {items.length}
                </Badge>
              </header>

              <div className="flex min-h-[120px] flex-1 flex-col gap-2">
                {items.length === 0 && (
                  <p className="rounded-xl border border-dashed border-border/70 px-3 py-6 text-center text-xs text-muted-foreground">
                    Drop application here
                  </p>
                )}
                {items.map((app) => (
                  <article
                    key={app.id}
                    draggable
                    onDragStart={(e) => {
                      setDragId(app.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", app.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverColumn(null);
                    }}
                    className={cn(
                      "group cursor-grab rounded-xl border border-border/80 bg-background/85 p-3 shadow-2xs transition-[opacity,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-primary/35 active:cursor-grabbing",
                      (dragId === app.id || movingId === app.id) && "opacity-50"
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <GripVertical className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-semibold leading-snug">{app.program}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <DeadlineBadge value={app.deadline} />
                          {app.opportunity_type && (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] capitalize">
                              {app.opportunity_type}
                            </Badge>
                          )}
                          {app.resume_id && (
                            <span title="Resume attached" className="text-muted-foreground">
                              <FileText className="size-3.5" />
                            </span>
                          )}
                          {app.cover_letter_id && (
                            <span title="Cover letter attached" className="text-muted-foreground">
                              <Mail className="size-3.5" />
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-0.5 opacity-100 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Edit ${app.program}`}
                          onClick={() => onEdit(app)}
                        >
                          <Pencil className="size-3" />
                        </Button>
                        {app.url && (
                          <Button variant="ghost" size="icon-xs" asChild>
                            <a
                              href={app.url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open link for ${app.program}`}
                            >
                              <ExternalLink className="size-3" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-border/50 pt-2 opacity-100 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={stageIdx === 0 || movingId === app.id}
                        aria-label={`Move ${app.program} to ${APPLICATION_STATUSES[stageIdx - 1] || "previous stage"}`}
                        onClick={() => stepStage(app, -1)}
                      >
                        <ArrowLeft className="size-3" />
                      </Button>
                      <span className="font-mono text-[10px] text-muted-foreground">{app.date}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={stageIdx === APPLICATION_STATUSES.length - 1 || movingId === app.id}
                        aria-label={`Move ${app.program} to ${APPLICATION_STATUSES[stageIdx + 1] || "next stage"}`}
                        onClick={() => stepStage(app, 1)}
                      >
                        <ArrowRight className="size-3" />
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
