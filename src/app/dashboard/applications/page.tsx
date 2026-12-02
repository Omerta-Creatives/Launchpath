"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Briefcase,
  Download,
  ExternalLink,
  FileText,
  KanbanSquare,
  LayoutGrid,
  ListFilter,
  Mail,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { DeadlineBadge } from "@/components/dashboard/DeadlineBadge";
import { ApplicationsBoard } from "@/components/applications/ApplicationsBoard";
import { useAuth } from "@/providers/AuthProvider";
import { handlePlanLimit } from "@/lib/plan-limit";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/server/applications";
import type { OpportunityType } from "@/lib/types";

type Application = {
  id: string;
  program: string;
  status: ApplicationStatus;
  date: string;
  deadline: string | null;
  notes: string;
  url: string;
  resume_id: string | null;
  cover_letter_id: string | null;
  opportunity_id: string | null;
  opportunity_type: string | null;
};

type DocOption = { id: string; title: string };
type SortKey = "date" | "deadline";
type ViewMode = "grid" | "board";

const NONE = "__none__";
const VIEW_STORAGE_KEY = "launchpath:applications:view";
const PAGE_SIZE = 12;

const TRACK_OPTIONS: { value: OpportunityType | "all"; label: string }[] = [
  { value: "all", label: "All tracks" },
  { value: "scholarship", label: "Scholarships" },
  { value: "grant", label: "Grants" },
  { value: "job", label: "Jobs" },
  { value: "admission", label: "Admissions" },
];

function coverLetterHref(app: Application) {
  if (app.cover_letter_id) return `/dashboard/cover-letter/${app.cover_letter_id}`;
  const params = new URLSearchParams({ applicationId: app.id });
  const [position, company] = app.program.split(" @ ");
  if (company) {
    params.set("company", company.trim());
    params.set("position", position.trim());
  } else {
    params.set("position", app.program);
  }
  return `/dashboard/cover-letter?${params.toString()}`;
}

function escapeCsvCell(val: string | null | undefined) {
  const s = (val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export default function ApplicationsPage() {
  const { user } = useAuth();

  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "all">("all");
  const [trackFilter, setTrackFilter] = useState<OpportunityType | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("date");

  const [view, setView] = useState<ViewMode>("grid");
  const [boardApps, setBoardApps] = useState<Application[]>([]);
  const [boardLoading, setBoardLoading] = useState(false);

  // Add form
  const [program, setProgram] = useState("");
  const [status, setStatus] = useState<ApplicationStatus>("Pending Review");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadline, setDeadline] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  // Attachable documents
  const [resumes, setResumes] = useState<DocOption[]>([]);
  const [letters, setLetters] = useState<DocOption[]>([]);

  // Detail dialog
  const [editing, setEditing] = useState<Application | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchApplications = useCallback(
    async (pageNumber = 1) => {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(pageNumber),
          limit: String(PAGE_SIZE),
          sort,
        });
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (trackFilter !== "all") params.set("type", trackFilter);
        if (debouncedQuery) params.set("q", debouncedQuery);

        const res = await fetch(`/api/applications?${params.toString()}`, { cache: "no-store" });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload?.error || "Failed to load applications");

        const rows = Array.isArray(payload?.data) ? payload.data : payload?.results;
        setApplications(Array.isArray(rows) ? rows : []);
        setTotalPages(Number(payload?.meta?.totalPages || 1));
        setTotal(Number(payload?.meta?.total || 0));
        setPage(pageNumber);
      } catch (err) {
        console.error(err);
        const message = err instanceof Error ? err.message : "Unable to load applications";
        setError(message);
        setApplications([]);
        setTotalPages(1);
      } finally {
        setLoading(false);
      }
    },
    [sort, statusFilter, trackFilter, debouncedQuery]
  );

  useEffect(() => {
    fetchApplications(1);
  }, [fetchApplications]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (stored === "board" || stored === "grid") setView(stored);
    } catch {
      // ignore
    }
  }, []);

  const switchView = (next: ViewMode) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const fetchBoard = useCallback(async () => {
    setBoardLoading(true);
    try {
      const params = new URLSearchParams({ limit: "250", sort: "deadline" });
      if (trackFilter !== "all") params.set("type", trackFilter);
      if (debouncedQuery) params.set("q", debouncedQuery);
      const res = await fetch(`/api/applications?${params.toString()}`, { cache: "no-store" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Failed to load board");
      setBoardApps(Array.isArray(payload?.data) ? payload.data : []);
    } catch (err) {
      console.error(err);
      toast.error("Could not load the board");
    } finally {
      setBoardLoading(false);
    }
  }, [trackFilter, debouncedQuery]);

  useEffect(() => {
    if (view === "board") fetchBoard();
  }, [view, fetchBoard]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    Promise.all([
      fetch("/api/resumes", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/cover-letters", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
    ]).then(([resumeRes, letterRes]) => {
      if (cancelled) return;
      const rRows = Array.isArray(resumeRes?.data) ? resumeRes.data : [];
      const lRows = Array.isArray(letterRes?.data) ? letterRes.data : [];
      setResumes(rRows.map((r: { id: string; title: string }) => ({ id: r.id, title: r.title })));
      setLetters(
        lRows.map((l: { id: string; company_name: string; position: string }) => ({
          id: l.id,
          title: [l.position, l.company_name].filter(Boolean).join(" @ ") || "Untitled letter",
        }))
      );
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const resumeTitle = useMemo(() => new Map(resumes.map((r) => [r.id, r.title])), [resumes]);
  const letterTitle = useMemo(() => new Map(letters.map((l) => [l.id, l.title])), [letters]);

  const patchApplication = async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) throw new Error(payload?.error || "Failed to update application");
    return payload?.data as Application;
  };

  const updateStatus = async (id: string, nextStatus: ApplicationStatus) => {
    setUpdatingId(id);
    const previous = applications;
    const previousBoard = boardApps;
    setApplications((prev) => prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a)));
    setBoardApps((prev) => prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a)));

    try {
      await patchApplication(id, { status: nextStatus });
    } catch (err) {
      console.error(err);
      setApplications(previous);
      setBoardApps(previousBoard);
      toast.error("Could not update status");
    } finally {
      setUpdatingId(null);
    }
  };

  const deleteApplication = async (id: string) => {
    const previous = applications;
    const previousBoard = boardApps;
    setApplications((prev) => prev.filter((a) => a.id !== id));
    setBoardApps((prev) => prev.filter((a) => a.id !== id));
    if (editing?.id === id) setEditing(null);

    try {
      const res = await fetch(`/api/applications/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete application");
      toast.success("Application removed");
      setTotal((t) => Math.max(0, t - 1));
    } catch (err) {
      console.error(err);
      setApplications(previous);
      setBoardApps(previousBoard);
      toast.error("Could not delete application");
    }
  };

  const addApplication = async () => {
    if (!program.trim()) {
      toast.error("Program or role name is required");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program: program.trim(),
          status,
          date,
          deadline: deadline || undefined,
          url: url.trim() || undefined,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        if (handlePlanLimit(res.status, payload)) return;
        throw new Error(payload?.error || "Failed to add application");
      }

      toast.success("Application added");
      setProgram("");
      setStatus("Pending Review");
      setDate(new Date().toISOString().slice(0, 10));
      setDeadline("");
      setUrl("");
      await fetchApplications(1);
      if (view === "board") fetchBoard();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not add application");
    } finally {
      setSaving(false);
    }
  };

  const saveEditing = async () => {
    if (!editing) return;
    if (!editing.program.trim()) {
      toast.error("Program is required");
      return;
    }

    setEditSaving(true);
    try {
      const updated = await patchApplication(editing.id, {
        program: editing.program.trim(),
        status: editing.status,
        date: editing.date,
        deadline: editing.deadline || "",
        url: editing.url,
        notes: editing.notes,
        resumeId: editing.resume_id || "",
        coverLetterId: editing.cover_letter_id || "",
      });
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setBoardApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setEditing(null);
      toast.success("Application updated");
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not save changes");
    } finally {
      setEditSaving(false);
    }
  };

  const exportCsv = async () => {
    try {
      const res = await fetch("/api/applications?limit=500&sort=date", { cache: "no-store" });
      const payload = await res.json();
      const rows = (Array.isArray(payload?.data) ? payload.data : applications) as Application[];
      if (rows.length === 0) {
        toast.info("No applications to export yet");
        return;
      }

      const header = ["Program", "Status", "Track", "Applied Date", "Deadline", "URL", "Notes"];
      const csvLines = [
        header.join(","),
        ...rows.map((r) =>
          [
            escapeCsvCell(r.program),
            escapeCsvCell(r.status),
            escapeCsvCell(r.opportunity_type || "manual"),
            escapeCsvCell(r.date),
            escapeCsvCell(r.deadline || ""),
            escapeCsvCell(r.url),
            escapeCsvCell(r.notes),
          ].join(",")
        ),
      ];
      const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `launchpath-applications-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(blobUrl);
      toast.success(`Exported ${rows.length} applications to CSV`);
    } catch {
      toast.error("Could not export CSV");
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        icon={Briefcase}
        title="Applications Pipeline"
        description="Track every scholarship, grant, admission, and job submission alongside its deadline and materials."
        action={
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-4" />
            Export CSV
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add application</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
            <Input
              aria-label="Program or role name"
              value={program}
              onChange={(e) => setProgram(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addApplication()}
              placeholder="e.g. ETH Zurich ESOP Scholarship or Software Engineer @ Linear"
            />
            <Select value={status} onValueChange={(v) => setStatus(v as ApplicationStatus)}>
              <SelectTrigger aria-label="Initial status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {APPLICATION_STATUSES.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={addApplication} disabled={saving}>
              <Plus className="size-4" />
              {saving ? "Saving..." : "Add"}
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="app-date" className="text-xs text-muted-foreground">
                Applied on
              </Label>
              <Input id="app-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-deadline" className="text-xs text-muted-foreground">
                Deadline (optional)
              </Label>
              <Input
                id="app-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-url" className="text-xs text-muted-foreground">
                Portal / Link (optional)
              </Label>
              <Input
                id="app-url"
                type="url"
                placeholder="https://..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={view} onValueChange={(v) => switchView(v as ViewMode)}>
            <TabsList className="h-9">
              <TabsTrigger value="grid" className="gap-1.5 px-2.5 text-xs">
                <LayoutGrid className="size-3.5" />
                Cards
              </TabsTrigger>
              <TabsTrigger value="board" className="gap-1.5 px-2.5 text-xs">
                <KanbanSquare className="size-3.5" />
                Board
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search applications"
              placeholder="Search applications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 pl-8 text-xs"
            />
          </div>

          <ListFilter className="hidden size-4 text-muted-foreground sm:block" />

          <Select
            value={trackFilter}
            onValueChange={(v) => setTrackFilter(v as OpportunityType | "all")}
          >
            <SelectTrigger size="sm" aria-label="Filter by track" className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRACK_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {view === "grid" && (
            <>
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as ApplicationStatus | "all")}
              >
                <SelectTrigger size="sm" aria-label="Filter by status" className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {APPLICATION_STATUSES.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                <SelectTrigger size="sm" aria-label="Sort" className="w-[152px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">Newest first</SelectItem>
                  <SelectItem value="deadline">Deadline soonest</SelectItem>
                </SelectContent>
              </Select>
            </>
          )}
        </div>

        {view === "board" ? (
          <p className="text-xs text-muted-foreground">
            Drag cards or use stage arrows to move applications.
          </p>
        ) : !loading && !error ? (
          <p className="font-mono text-xs tabular-nums text-muted-foreground">
            {total} {total === 1 ? "application" : "applications"}
          </p>
        ) : null}
      </div>

      {view === "board" ? (
        boardLoading && boardApps.length === 0 ? (
          <Skeleton className="h-72 w-full" />
        ) : boardApps.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No applications match"
            description="Add an application above or clear your filters to see the pipeline board."
          />
        ) : (
          <ApplicationsBoard
            applications={boardApps}
            movingId={updatingId}
            onMove={(id, nextStatus) => updateStatus(id, nextStatus)}
            onEdit={(app) => {
              const full = boardApps.find((a) => a.id === app.id);
              if (full) setEditing(full);
            }}
          />
        )
      ) : loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : error ? (
        <EmptyState icon={Briefcase} title="Couldn't load applications" description={error} />
      ) : applications.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={
            statusFilter === "all" && trackFilter === "all" && !debouncedQuery
              ? "No applications yet"
              : "No applications match your filters"
          }
          description={
            statusFilter === "all" && trackFilter === "all" && !debouncedQuery
              ? "Add your first one above or click Apply & Track on any scholarship, grant, or job."
              : "Try clearing search or switching status/track filters."
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {applications.map((app, i) => (
            <motion.div
              key={app.id}
              initial={{ opacity: 0, y: 6, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.22, delay: Math.min(i * 0.03, 0.2), ease: [0.23, 1, 0.32, 1] }}
            >
              <Card className="flex h-full flex-col">
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                  <div className="min-w-0 space-y-2">
                    <CardTitle className="text-base leading-snug">{app.program}</CardTitle>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={app.status} />
                      <DeadlineBadge value={app.deadline} />
                      {app.opportunity_type && (
                        <Badge variant="outline" className="capitalize">
                          {app.opportunity_type}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${app.program}`}
                      onClick={() => setEditing(app)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${app.program}`}
                      onClick={() => deleteApplication(app.id)}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <p className="font-mono text-xs tabular-nums text-muted-foreground">Applied {app.date}</p>

                  {app.notes ? (
                    <p className="line-clamp-2 text-sm text-muted-foreground">{app.notes}</p>
                  ) : null}

                  <div className="flex flex-wrap gap-1.5">
                    {app.resume_id && (
                      <Badge variant="outline" className="gap-1 normal-case tracking-normal">
                        <FileText className="size-3" />
                        {resumeTitle.get(app.resume_id) || "Resume"}
                      </Badge>
                    )}
                    {app.cover_letter_id && (
                      <Badge variant="outline" className="gap-1 normal-case tracking-normal">
                        <Mail className="size-3" />
                        Cover letter
                      </Badge>
                    )}
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                    <Select
                      value={app.status}
                      disabled={updatingId === app.id}
                      onValueChange={(v) => updateStatus(app.id, v as ApplicationStatus)}
                    >
                      <SelectTrigger size="sm" aria-label="Change status" className="w-[148px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {APPLICATION_STATUSES.map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button asChild size="sm" variant="ghost">
                      <Link href={coverLetterHref(app)}>
                        <Mail className="size-3.5" />
                        {app.cover_letter_id ? "Open letter" : "Write letter"}
                      </Link>
                    </Button>
                    {app.url && (
                      <a
                        href={app.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Portal
                        <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      {view === "grid" && totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="outline" disabled={page <= 1 || loading} onClick={() => fetchApplications(page - 1)}>
            Previous
          </Button>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            disabled={page >= totalPages || loading}
            onClick={() => fetchApplications(page + 1)}
          >
            Next
          </Button>
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Application details</DialogTitle>
            <DialogDescription>
              Keep the status, deadline, portal link, notes, and submitted documents together.
            </DialogDescription>
          </DialogHeader>

          {editing && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-program">Program or role</Label>
                <Input
                  id="edit-program"
                  value={editing.program}
                  onChange={(e) => setEditing({ ...editing, program: e.target.value })}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-status">Status</Label>
                  <Select
                    value={editing.status}
                    onValueChange={(v) => setEditing({ ...editing, status: v as ApplicationStatus })}
                  >
                    <SelectTrigger id="edit-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {APPLICATION_STATUSES.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-date">Applied on</Label>
                  <Input
                    id="edit-date"
                    type="date"
                    value={editing.date}
                    onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-deadline">Deadline</Label>
                  <Input
                    id="edit-deadline"
                    type="date"
                    value={editing.deadline || ""}
                    onChange={(e) => setEditing({ ...editing, deadline: e.target.value || null })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-url">Portal / Link</Label>
                <Input
                  id="edit-url"
                  type="url"
                  placeholder="https://..."
                  value={editing.url}
                  onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-resume">Resume submitted</Label>
                  <Select
                    value={editing.resume_id || NONE}
                    onValueChange={(v) => setEditing({ ...editing, resume_id: v === NONE ? null : v })}
                  >
                    <SelectTrigger id="edit-resume">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>None</SelectItem>
                      {resumes.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.title || "Untitled Resume"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-letter">Cover letter</Label>
                  <Select
                    value={editing.cover_letter_id || NONE}
                    onValueChange={(v) =>
                      setEditing({
                        ...editing,
                        cover_letter_id: v === NONE ? null : v,
                      })
                    }
                  >
                    <SelectTrigger id="edit-letter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>None</SelectItem>
                      {letters.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {letterTitle.get(l.id)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-notes">Notes</Label>
                <Textarea
                  id="edit-notes"
                  rows={4}
                  placeholder="Requirements, contacts, documents submitted, follow-ups..."
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                />
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-row items-center justify-between sm:justify-between">
            {editing ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => deleteApplication(editing.id)}
                disabled={editSaving}
              >
                <Trash2 className="size-4" />
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(null)} disabled={editSaving}>
                Cancel
              </Button>
              <Button onClick={saveEditing} disabled={editSaving}>
                {editSaving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
