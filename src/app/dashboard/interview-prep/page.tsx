"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Briefcase,
  CalendarClock,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { DeadlineBadge } from "@/components/dashboard/DeadlineBadge";
import { handlePlanLimit } from "@/lib/plan-limit";
import {
  INTERVIEW_ROUND_TYPES,
  type InterviewPrepQuestion,
  type InterviewRoundType,
} from "@/lib/server/interviews";

interface Interview {
  id: string;
  candidate: string;
  position: string;
  date: string;
  status: string;
  round_type?: InterviewRoundType;
  interviewer?: string;
  prep_questions?: InterviewPrepQuestion[];
  application_id: string | null;
  notes: string;
  location: string;
}

type ApplicationOption = { id: string; program: string; status: string };

const STATUS_OPTIONS = ["Scheduled", "Completed", "Pending"] as const;
const EARLY_PIPELINE_STATUSES = new Set(["Draft", "Pending Review", "In Review"]);
const NONE = "__none__";

export default function InterviewPage() {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);

  const [applications, setApplications] = useState<ApplicationOption[]>([]);

  // Add form
  const [saving, setSaving] = useState(false);
  const [company, setCompany] = useState("");
  const [position, setPosition] = useState("");
  const [roundType, setRoundType] = useState<InterviewRoundType>("Behavioral");
  const [interviewer, setInterviewer] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]>("Scheduled");
  const [location, setLocation] = useState("");
  const [applicationId, setApplicationId] = useState<string>(NONE);

  // Per-card notes & AI prep state
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [openNotes, setOpenNotes] = useState<Set<string>>(new Set());
  const [openPrep, setOpenPrep] = useState<Set<string>>(new Set());
  const [generatingPrepId, setGeneratingPrepId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchInterviews() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "12",
        });
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (searchQuery.trim()) params.set("q", searchQuery.trim());

        const res = await fetch(`/api/interview?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load interviews");

        const rows = Array.isArray(data?.data) ? data.data : [];
        setInterviews(rows);
        setTotalPages(Number(data?.meta?.totalPages || 1));
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : "Failed to load interviews");
        setInterviews([]);
        setTotalPages(1);
      } finally {
        setLoading(false);
      }
    }
    fetchInterviews();
  }, [page, statusFilter, searchQuery, refreshToken]);

  useEffect(() => {
    fetch("/api/applications?limit=100", { cache: "no-store" })
      .then((res) => res.json())
      .then((payload) => {
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        setApplications(
          rows.map((r: { id: string; program: string; status: string }) => ({
            id: r.id,
            program: r.program,
            status: r.status,
          }))
        );
      })
      .catch(() => {});
  }, []);

  const applicationById = useMemo(
    () => new Map(applications.map((a) => [a.id, a])),
    [applications]
  );

  const handlePickApplication = (value: string) => {
    setApplicationId(value);
    if (value === NONE) return;
    const title = applicationById.get(value)?.program || "";
    const [pos, comp] = title.split(" @ ");
    if (comp) {
      if (!company) setCompany(comp.trim());
      if (!position) setPosition(pos.trim());
    } else if (!position) {
      setPosition(title);
    }
  };

  const patchInterview = useCallback(async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/interview/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      throw new Error(payload?.error || "Failed to update interview");
    }
    const payload = await res.json();
    return payload?.data as Interview;
  }, []);

  const updateInterviewStatus = async (id: string, nextStatus: string) => {
    setUpdatingId(id);
    const previous = interviews;
    setInterviews((prev) => prev.map((i) => (i.id === id ? { ...i, status: nextStatus } : i)));

    try {
      await patchInterview(id, { status: nextStatus });
    } catch (err) {
      console.error(err);
      setInterviews(previous);
      toast.error("Could not update status");
    } finally {
      setUpdatingId(null);
    }
  };

  const saveNotes = async (id: string) => {
    const draft = notesDraft[id];
    const current = interviews.find((i) => i.id === id);
    if (draft === undefined || !current || draft === current.notes) return;

    try {
      const updated = await patchInterview(id, { notes: draft });
      setInterviews((prev) => prev.map((i) => (i.id === id ? { ...i, notes: updated.notes } : i)));
      toast.success("Notes saved");
    } catch (err) {
      console.error(err);
      toast.error("Could not save notes");
    }
  };

  const generatePrepKit = async (interview: Interview) => {
    setGeneratingPrepId(interview.id);
    setOpenPrep((prev) => new Set(prev).add(interview.id));
    try {
      const res = await fetch("/api/ai/interview-prep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId: interview.id,
          company: interview.candidate,
          position: interview.position,
          roundType: interview.round_type || "Behavioral",
          notes: notesDraft[interview.id] ?? interview.notes ?? "",
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Could not generate prep kit");
      const questions = Array.isArray(payload?.data?.prepQuestions)
        ? (payload.data.prepQuestions as InterviewPrepQuestion[])
        : [];
      setInterviews((prev) =>
        prev.map((item) =>
          item.id === interview.id ? { ...item, prep_questions: questions } : item
        )
      );
      toast.success("Interview prep kit ready");
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Failed to generate prep kit");
    } finally {
      setGeneratingPrepId(null);
    }
  };

  const deleteInterview = async (id: string) => {
    const previous = interviews;
    setInterviews((prev) => prev.filter((i) => i.id !== id));

    try {
      const res = await fetch(`/api/interview/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete interview");
      toast.success("Interview removed");
    } catch (err) {
      console.error(err);
      setInterviews(previous);
      toast.error("Could not delete interview");
    }
  };

  const addInterview = async () => {
    if (!company.trim() || !position.trim()) {
      toast.error("Company/organisation and role are required");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidate: company.trim(),
          position: position.trim(),
          roundType,
          interviewer: interviewer.trim(),
          date,
          status,
          location: location.trim(),
          applicationId: applicationId === NONE ? undefined : applicationId,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        if (handlePlanLimit(res.status, payload)) return;
        throw new Error(payload?.error || "Failed to create interview");
      }

      // Only advance linked application to "Interviewing" if it is in an early pre-interview stage.
      const linkedApp = applicationId !== NONE ? applicationById.get(applicationId) : undefined;
      if (linkedApp && EARLY_PIPELINE_STATUSES.has(linkedApp.status)) {
        fetch(`/api/applications/${applicationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "Interviewing" }),
        }).catch(() => {});
      }

      toast.success("Interview scheduled");
      setCompany("");
      setPosition("");
      setInterviewer("");
      setLocation("");
      setApplicationId(NONE);
      setRoundType("Behavioral");
      setStatus("Scheduled");
      setDate(new Date().toISOString().slice(0, 10));
      setPage(1);
      setRefreshToken((v) => v + 1);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not create interview");
    } finally {
      setSaving(false);
    }
  };

  const toggleNotes = (interview: Interview) => {
    setOpenNotes((prev) => {
      const next = new Set(prev);
      if (next.has(interview.id)) {
        next.delete(interview.id);
      } else {
        next.add(interview.id);
        setNotesDraft((d) => (interview.id in d ? d : { ...d, [interview.id]: interview.notes || "" }));
      }
      return next;
    });
  };

  const togglePrep = (interview: Interview) => {
    const hasQuestions = (interview.prep_questions?.length || 0) > 0;
    if (!hasQuestions) {
      generatePrepKit(interview);
      return;
    }
    setOpenPrep((prev) => {
      const next = new Set(prev);
      if (next.has(interview.id)) next.delete(interview.id);
      else next.add(interview.id);
      return next;
    });
  };

  return (
    <div className="space-y-8">
      <PageHeader
        icon={CalendarClock}
        title="Interview Prep Studio"
        description="Log every job or scholarship panel round, link it to your pipeline, and generate tailored STAR prep kits."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Schedule interview or panel</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_150px_150px_auto]">
            <Input
              placeholder="Organisation / scholarship board"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
            <Input
              placeholder="Role / programme track"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
            />
            <Select
              value={roundType}
              onValueChange={(v) => setRoundType(v as InterviewRoundType)}
            >
              <SelectTrigger aria-label="Round type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INTERVIEW_ROUND_TYPES.map((round) => (
                  <SelectItem key={round} value={round}>
                    {round}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Button onClick={addInterview} disabled={saving}>
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : "Add"}
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="int-application" className="text-xs text-muted-foreground">
                Linked application
              </Label>
              <Select value={applicationId} onValueChange={handlePickApplication}>
                <SelectTrigger id="int-application">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not linked</SelectItem>
                  {applications.map((app) => (
                    <SelectItem key={app.id} value={app.id}>
                      {app.program}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="int-interviewer" className="text-xs text-muted-foreground">
                Interviewer / Chair (optional)
              </Label>
              <Input
                id="int-interviewer"
                placeholder="e.g. Dr. Patel, Hiring Lead"
                value={interviewer}
                onChange={(e) => setInterviewer(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="int-location" className="text-xs text-muted-foreground">
                Location or link (optional)
              </Label>
              <Input
                id="int-location"
                placeholder="Zoom, Google Meet, campus..."
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="int-status" className="text-xs text-muted-foreground">
                Status
              </Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as (typeof STATUS_OPTIONS)[number])}
              >
                <SelectTrigger id="int-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={statusFilter}
          onValueChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
        >
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="Scheduled">Scheduled</TabsTrigger>
            <TabsTrigger value="Pending">Pending</TabsTrigger>
            <TabsTrigger value="Completed">Completed</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Filter interviews by organisation"
            placeholder="Search organisation..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : error ? (
        <EmptyState icon={CalendarClock} title="Couldn't load interviews" description={error} />
      ) : interviews.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No interviews matching view"
          description="Schedule an upcoming job or scholarship interview above to generate a tailored AI Prep Kit."
          tips={[
            "Click 'AI Prep Kit' on any card to generate tailored Behavioral, Technical, and Panel questions.",
            "Linking an early-stage application moves it into Interviewing automatically.",
          ]}
        />
      ) : (
        <div className="grid gap-4">
          {interviews.map((interview, i) => {
            const notesOpen = openNotes.has(interview.id);
            const prepOpen = openPrep.has(interview.id);
            const prepList = interview.prep_questions || [];
            const linkedTitle = interview.application_id
              ? applicationById.get(interview.application_id)?.program
              : null;

            return (
              <motion.div
                key={interview.id}
                initial={{ opacity: 0, y: 6, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.24,
                  delay: Math.min(i * 0.035, 0.24),
                  ease: [0.23, 1, 0.32, 1],
                }}
              >
                <Card className="hover-card">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{interview.candidate}</h3>
                          <Badge variant="outline" className="text-[10px]">
                            {interview.round_type || "Behavioral"}
                          </Badge>
                          <StatusBadge status={interview.status} />
                          {interview.status !== "Completed" && <DeadlineBadge value={interview.date} />}
                        </div>
                        <p className="text-sm text-muted-foreground">{interview.position}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="font-mono tabular-nums">Date: {interview.date}</span>
                          {interview.interviewer && (
                            <span className="inline-flex items-center gap-1">
                              <UserRound className="h-3 w-3" />
                              {interview.interviewer}
                            </span>
                          )}
                          {interview.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {interview.location}
                            </span>
                          )}
                          {linkedTitle && (
                            <Link
                              href="/dashboard/applications"
                              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                              <Briefcase className="h-3 w-3" />
                              {linkedTitle}
                            </Link>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant={prepOpen ? "secondary" : "outline"}
                          disabled={generatingPrepId === interview.id}
                          onClick={() => togglePrep(interview)}
                        >
                          {generatingPrepId === interview.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-primary" />
                          )}
                          {prepList.length > 0 ? `Prep Kit (${prepList.length})` : "AI Prep Kit"}
                        </Button>
                        <Select
                          value={interview.status}
                          disabled={updatingId === interview.id}
                          onValueChange={(v) => updateInterviewStatus(interview.id, v)}
                        >
                          <SelectTrigger size="sm" aria-label="Change status" className="w-[128px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_OPTIONS.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          size="sm"
                          variant={notesOpen ? "secondary" : "ghost"}
                          onClick={() => toggleNotes(interview)}
                        >
                          <StickyNote className="h-3.5 w-3.5" />
                          {interview.notes ? "Notes" : "Add notes"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete interview"
                          onClick={() => deleteInterview(interview.id)}
                          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {!notesOpen && interview.notes ? (
                      <p className="line-clamp-2 whitespace-pre-line text-sm text-muted-foreground">
                        {interview.notes}
                      </p>
                    ) : null}

                    {notesOpen && (
                      <div className="space-y-2">
                        <Textarea
                          rows={4}
                          placeholder="Key STAR stories, panel background, questions to ask, logistics..."
                          value={notesDraft[interview.id] ?? interview.notes ?? ""}
                          onChange={(e) =>
                            setNotesDraft((d) => ({ ...d, [interview.id]: e.target.value }))
                          }
                          onBlur={() => saveNotes(interview.id)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Notes save automatically when you click away.
                        </p>
                      </div>
                    )}

                    {prepOpen && (
                      <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/[0.03] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                            <Sparkles className="size-3.5" />
                            Tailored Interview Prep Kit
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={generatingPrepId === interview.id}
                            onClick={() => generatePrepKit(interview)}
                          >
                            {generatingPrepId === interview.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              "Regenerate"
                            )}
                          </Button>
                        </div>

                        {generatingPrepId === interview.id && prepList.length === 0 ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            <Skeleton className="h-24 w-full" />
                            <Skeleton className="h-24 w-full" />
                          </div>
                        ) : (
                          <div className="grid gap-3 md:grid-cols-2">
                            {prepList.map((q, idx) => (
                              <div
                                key={`${idx}-${q.question.slice(0, 20)}`}
                                className="rounded-lg border border-border/75 bg-background/80 p-3.5 text-sm"
                              >
                                <Badge variant="secondary" className="mb-2 text-[10px]">
                                  {q.category}
                                </Badge>
                                <p className="font-medium leading-snug text-foreground">
                                  {q.question}
                                </p>
                                {q.talkingPoint && (
                                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                                    {q.talkingPoint}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            disabled={page === totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
