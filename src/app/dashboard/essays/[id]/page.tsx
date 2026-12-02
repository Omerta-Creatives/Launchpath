"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Copy,
  Download,
  Loader2,
  PenLine,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { cn } from "@/lib/utils";
import { downloadDocumentPdf } from "@/lib/pdf-export";
import { ESSAY_STATUSES, type EssayStatus, countWords } from "@/lib/server/essays";
import type { EssayCoachMode } from "@/app/api/ai/essay-coach/route";

type Essay = {
  id: string;
  application_id: string | null;
  title: string;
  prompt: string;
  content: string;
  word_limit: number | null;
  status: EssayStatus;
  updated_at: string;
};

type ApplicationOption = { id: string; program: string };

const NONE = "__none__";
const AUTOSAVE_MS = 1400;

export default function EssayEditorPage() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params.id === "string" ? params.id : "";

  const [essay, setEssay] = useState<Essay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applications, setApplications] = useState<ApplicationOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // AI Essay Coach state
  const [coachLoading, setCoachLoading] = useState<EssayCoachMode | null>(null);
  const [coachMode, setCoachMode] = useState<EssayCoachMode | null>(null);
  const [coachOutput, setCoachOutput] = useState<string>("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    Promise.all([
      fetch(`/api/essays/${id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/applications?limit=100", { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null),
    ])
      .then(([essayPayload, appsPayload]) => {
        if (cancelled) return;
        if (!essayPayload?.success) throw new Error(essayPayload?.error || "Essay not found");
        setEssay(essayPayload.data as Essay);
        const rows = Array.isArray(appsPayload?.data) ? appsPayload.data : [];
        setApplications(
          rows.map((r: { id: string; program: string }) => ({ id: r.id, program: r.program }))
        );
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : "Could not load essay"))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [id]);

  const persist = useCallback(async (next: Essay) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/essays/${next.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: next.title,
          prompt: next.prompt,
          content: next.content,
          wordLimit: next.word_limit ?? "",
          status: next.status,
          applicationId: next.application_id ?? "",
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || "Save failed");
      setDirty(false);
      setLastSaved(new Date());
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }, []);

  const update = (patch: Partial<Essay>) => {
    setEssay((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      setDirty(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => persist(next), AUTOSAVE_MS);
      return next;
    });
  };

  const saveNow = async () => {
    if (!essay) return;
    if (timer.current) clearTimeout(timer.current);
    await persist(essay);
  };

  const handleDone = async () => {
    if (essay && dirty) {
      if (timer.current) clearTimeout(timer.current);
      await persist(essay);
    }
    router.push("/dashboard/essays");
  };

  const handleDelete = async () => {
    if (!essay) return;
    try {
      const res = await fetch(`/api/essays/${essay.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete essay");
      toast.success("Essay deleted");
      router.push("/dashboard/essays");
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete essay");
    }
  };

  const runCoach = async (mode: EssayCoachMode) => {
    if (!essay) return;
    setCoachLoading(mode);
    try {
      const res = await fetch("/api/ai/essay-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          title: essay.title,
          prompt: essay.prompt,
          content: essay.content,
          wordLimit: essay.word_limit,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Essay Coach failed");
      setCoachMode(mode);
      setCoachOutput(payload?.data?.suggestion || "");
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Essay Coach unavailable");
    } finally {
      setCoachLoading(null);
    }
  };

  const applyCoachToDraft = (replace: boolean) => {
    if (!essay || !coachOutput) return;
    const nextContent = replace
      ? coachOutput
      : essay.content.trim()
        ? `${essay.content.trim()}\n\n${coachOutput}`
        : coachOutput;
    update({ content: nextContent, status: essay.status === "Not started" ? "Drafting" : essay.status });
    toast.success(replace ? "Draft updated from Essay Coach" : "Appended to draft");
  };

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const words = useMemo(() => countWords(essay?.content || ""), [essay?.content]);
  const limit = essay?.word_limit ?? null;
  const pct = limit ? Math.min(100, Math.round((words / limit) * 100)) : null;
  const over = limit ? words > limit : false;

  const copyText = async () => {
    if (!essay) return;
    try {
      await navigator.clipboard.writeText(essay.content);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  };

  const downloadPdf = async () => {
    if (!essay) return;
    await downloadDocumentPdf({
      title: essay.title || "Personal Statement",
      subtitle: essay.prompt ? `Prompt: ${essay.prompt}` : `${words} words`,
      body: essay.content || "",
      filename: essay.title || "essay",
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-[480px] w-full" />
      </div>
    );
  }

  if (error || !essay) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <Button variant="ghost" asChild className="px-0">
          <Link href="/dashboard/essays">
            <ArrowLeft className="h-4 w-4" />
            Back to essays
          </Link>
        </Button>
        <EmptyState
          icon={PenLine}
          title="Essay not found"
          description={error || "It may have been deleted."}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Button variant="ghost" onClick={handleDone} className="px-0">
        <ArrowLeft className="h-4 w-4" />
        Back to essays
      </Button>

      <PageHeader
        icon={PenLine}
        title={essay.title || "Untitled essay"}
        description={
          saving
            ? "Saving..."
            : dirty
              ? "Unsaved changes"
              : lastSaved
                ? `Saved ${lastSaved.toLocaleTimeString()}`
                : "All changes saved"
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={copyText}>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
            <Button variant="outline" size="sm" onClick={downloadPdf}>
              <Download className="h-3.5 w-3.5" />
              PDF
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
            <Button size="sm" onClick={saveNow} disabled={saving || !dirty}>
              <Save className="h-3.5 w-3.5" />
              Save
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="space-y-1.5">
              <Label htmlFor="essay-title">Title</Label>
              <Input
                id="essay-title"
                value={essay.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="essay-prompt">Prompt</Label>
              <Textarea
                id="essay-prompt"
                rows={3}
                placeholder="Paste the exact scholarship or graduate school prompt..."
                value={essay.prompt}
                onChange={(e) => update({ prompt: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="essay-content">Your essay</Label>
                <span
                  className={cn(
                    "font-mono text-xs tabular-nums",
                    over ? "font-semibold text-destructive" : "text-muted-foreground"
                  )}
                >
                  {words} {limit ? `/ ${limit}` : ""} words{over ? " (over limit)" : ""}
                </span>
              </div>
              <Textarea
                id="essay-content"
                rows={22}
                placeholder="Start with the moment that made this matter to you..."
                value={essay.content}
                onChange={(e) => update({ content: e.target.value })}
                className="font-[inherit] leading-relaxed"
              />
              {pct !== null && (
                <Progress value={pct} className={cn("h-1.5", over && "[&>div]:bg-destructive")} />
              )}
            </div>
          </CardContent>
        </Card>

        <aside className="space-y-4">
          <Card className="border-primary/20 bg-primary/[0.03]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Sparkles className="size-4 text-primary" />
                AI Essay Coach
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Generate a prompt-aligned blueprint, committee critique, or tightened draft.
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  size="sm"
                  variant={coachMode === "outline" ? "default" : "outline"}
                  disabled={coachLoading !== null}
                  onClick={() => runCoach("outline")}
                  className="px-2 text-xs"
                >
                  {coachLoading === "outline" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    "Outline"
                  )}
                </Button>
                <Button
                  size="sm"
                  variant={coachMode === "critique" ? "default" : "outline"}
                  disabled={coachLoading !== null}
                  onClick={() => runCoach("critique")}
                  className="px-2 text-xs"
                >
                  {coachLoading === "critique" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    "Critique"
                  )}
                </Button>
                <Button
                  size="sm"
                  variant={coachMode === "tighten" ? "default" : "outline"}
                  disabled={coachLoading !== null}
                  onClick={() => runCoach("tighten")}
                  className="px-2 text-xs"
                >
                  {coachLoading === "tighten" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="size-3" />
                  )}
                  Tighten
                </Button>
              </div>

              {coachOutput && (
                <div className="space-y-2.5 rounded-xl border border-border/80 bg-background/90 p-3 text-xs leading-relaxed">
                  <div className="max-h-64 overflow-y-auto whitespace-pre-wrap text-foreground/90">
                    {coachOutput}
                  </div>
                  <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                    {coachMode === "tighten" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => applyCoachToDraft(true)}
                        className="h-7 text-[11px]"
                      >
                        Replace draft
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => applyCoachToDraft(false)}
                        className="h-7 text-[11px]"
                      >
                        Insert into draft
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        navigator.clipboard.writeText(coachOutput);
                        toast.success("Coach notes copied");
                      }}
                      className="h-7 text-[11px]"
                    >
                      Copy
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="space-y-1.5">
                <Label htmlFor="essay-status">Status</Label>
                <Select
                  value={essay.status}
                  onValueChange={(v) => update({ status: v as EssayStatus })}
                >
                  <SelectTrigger id="essay-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ESSAY_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="essay-limit">Word limit</Label>
                <Input
                  id="essay-limit"
                  type="number"
                  min={1}
                  placeholder="No limit"
                  value={essay.word_limit ?? ""}
                  onChange={(e) =>
                    update({ word_limit: e.target.value ? Number(e.target.value) : null })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="essay-application">Linked application</Label>
                <Select
                  value={essay.application_id ?? NONE}
                  onValueChange={(v) => update({ application_id: v === NONE ? null : v })}
                >
                  <SelectTrigger id="essay-application">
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
            </CardContent>
          </Card>

          <Button variant="outline" className="w-full" onClick={handleDone}>
            Done & return to essays
          </Button>
        </aside>
      </div>
    </div>
  );
}
