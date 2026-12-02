"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Briefcase, Mail, Pencil, Plus, Send, StickyNote, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { DeadlineBadge } from "@/components/dashboard/DeadlineBadge";
import { useAuth } from "@/providers/AuthProvider";
import { RECOMMENDER_STATUSES, type RecommenderStatus } from "@/lib/server/recommenders";

type Recommender = {
  id: string;
  application_id: string | null;
  name: string;
  email: string;
  relationship: string;
  status: RecommenderStatus;
  due_date: string | null;
  notes: string;
};

type ApplicationOption = { id: string; program: string };

const NONE = "__none__";

const STATUS_TONE: Record<RecommenderStatus, string> = {
  "To ask": "bg-muted text-muted-foreground",
  Requested: "bg-info/15 text-info",
  Submitted: "bg-success/15 text-success",
  Declined: "bg-destructive/15 text-destructive",
};

function requestEmailHref(rec: Recommender, program?: string, senderName?: string) {
  const subject = `Recommendation letter request${program ? `: ${program}` : ""}`;
  const signoff = senderName ? `Best regards,\n${senderName}` : "Best regards,";
  const body = [
    `Dear ${rec.name},`,
    "",
    `I hope you're well. I'm applying ${program ? `to ${program}` : "for an upcoming graduate fellowship"} and would be honoured if you could write a strong letter of recommendation on my behalf${rec.due_date ? `. The submission deadline is ${rec.due_date}` : ""}.`,
    "",
    "I'm happy to share my updated CV, statement draft, and bullet points highlighting our work together.",
    "",
    "Thank you very much for considering this.",
    "",
    signoff,
  ].join("\n");
  return `mailto:${rec.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function nudgeEmailHref(rec: Recommender, program?: string, senderName?: string) {
  const subject = `Gentle follow-up: Recommendation letter${program ? ` for ${program}` : ""}`;
  const signoff = senderName ? `Warm regards,\n${senderName}` : "Warm regards,";
  const body = [
    `Dear ${rec.name},`,
    "",
    `I hope your week is going well! I wanted to send a quick, gentle reminder regarding my recommendation letter${program ? ` for ${program}` : ""}${rec.due_date ? `, which is due on ${rec.due_date}` : ""}.`,
    "",
    "Please let me know if you need the portal link resent or any supporting notes from my end.",
    "",
    "Thank you again for your support!",
    "",
    signoff,
  ].join("\n");
  return `mailto:${rec.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export default function RecommendersPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Recommender[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applications, setApplications] = useState<ApplicationOption[]>([]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [applicationId, setApplicationId] = useState(NONE);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<Recommender | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [openNotes, setOpenNotes] = useState<Set<string>>(new Set());
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/recommenders", { cache: "no-store" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Failed to load recommenders");
      setRows(Array.isArray(payload?.data) ? payload.data : []);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Unable to load recommenders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRows();
    fetch("/api/applications?limit=100", { cache: "no-store" })
      .then((res) => res.json())
      .then((payload) => {
        const list = Array.isArray(payload?.data) ? payload.data : [];
        setApplications(
          list.map((r: { id: string; program: string }) => ({ id: r.id, program: r.program }))
        );
      })
      .catch(() => {});
  }, [fetchRows]);

  const applicationTitle = useMemo(
    () => new Map(applications.map((a) => [a.id, a.program])),
    [applications]
  );

  const patchRow = async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/recommenders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) throw new Error(payload?.error || "Failed to update");
    return payload?.data as Recommender;
  };

  const addRecommender = async () => {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/recommenders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          relationship: relationship.trim(),
          dueDate: dueDate || undefined,
          applicationId: applicationId === NONE ? undefined : applicationId,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Failed to add recommender");
      toast.success("Recommender added");
      setName("");
      setEmail("");
      setRelationship("");
      setDueDate("");
      setApplicationId(NONE);
      await fetchRows();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Could not add recommender");
    } finally {
      setSaving(false);
    }
  };

  const saveEditDialog = async () => {
    if (!editing) return;
    if (!editing.name.trim()) {
      toast.error("Name is required");
      return;
    }
    setEditSaving(true);
    try {
      const updated = await patchRow(editing.id, {
        name: editing.name.trim(),
        email: editing.email.trim(),
        relationship: editing.relationship.trim(),
        status: editing.status,
        dueDate: editing.due_date || "",
        applicationId: editing.application_id || "",
      });
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success("Recommender updated");
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update recommender");
    } finally {
      setEditSaving(false);
    }
  };

  const updateStatus = async (id: string, status: RecommenderStatus) => {
    setUpdatingId(id);
    const previous = rows;
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      await patchRow(id, { status });
    } catch (err) {
      console.error(err);
      setRows(previous);
      toast.error("Could not update status");
    } finally {
      setUpdatingId(null);
    }
  };

  const saveNotes = async (id: string) => {
    const draft = notesDraft[id];
    const current = rows.find((r) => r.id === id);
    if (draft === undefined || !current || draft === current.notes) return;
    try {
      const updated = await patchRow(id, { notes: draft });
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, notes: updated.notes } : r)));
      toast.success("Notes saved");
    } catch (err) {
      console.error(err);
      toast.error("Could not save notes");
    }
  };

  const remove = async (id: string) => {
    const previous = rows;
    setRows((prev) => prev.filter((r) => r.id !== id));
    try {
      const res = await fetch(`/api/recommenders/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      toast.success("Recommender removed");
    } catch (err) {
      console.error(err);
      setRows(previous);
      toast.error("Could not remove recommender");
    }
  };

  const toggleNotes = (rec: Recommender) => {
    setOpenNotes((prev) => {
      const next = new Set(prev);
      if (next.has(rec.id)) next.delete(rec.id);
      else {
        next.add(rec.id);
        setNotesDraft((d) => (rec.id in d ? d : { ...d, [rec.id]: rec.notes || "" }));
      }
      return next;
    });
  };

  const pending = rows.filter((r) => r.status === "To ask" || r.status === "Requested").length;

  return (
    <div className="space-y-8">
      <PageHeader
        icon={UserCheck}
        title="Recommenders"
        description="Track academic and professional referees, due dates, one-click request emails, and gentle nudges."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add recommender</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
            <Input
              placeholder="Full name (e.g. Prof. Adaora Okafor)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              type="email"
              placeholder="Email (optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              placeholder="Relationship, e.g. Thesis supervisor"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
            />
            <Button onClick={addRecommender} disabled={saving}>
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : "Add"}
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rec-application" className="text-xs text-muted-foreground">
                For application (optional)
              </Label>
              <Select value={applicationId} onValueChange={setApplicationId}>
                <SelectTrigger id="rec-application">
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
              <Label htmlFor="rec-due" className="text-xs text-muted-foreground">
                Letter due (optional)
              </Label>
              <Input
                id="rec-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {!loading && !error && rows.length > 0 && (
        <p className="font-mono text-xs tabular-nums text-muted-foreground">
          {pending} of {rows.length} reference letters still outstanding.
        </p>
      )}

      {loading ? (
        <div className="grid gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : error ? (
        <EmptyState icon={UserCheck} title="Couldn't load recommenders" description={error} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No recommenders yet"
          description="Add the professors or managers you plan to ask so nothing slips."
          tips={[
            "Ask at least three weeks before the scholarship deadline.",
            "Due dates automatically appear on your Overview Milestone Radar.",
            "Use one-click Draft request and Follow-up email templates once an email is set.",
          ]}
        />
      ) : (
        <div className="grid gap-4">
          {rows.map((rec, i) => {
            const linked = rec.application_id ? applicationTitle.get(rec.application_id) : undefined;
            const notesOpen = openNotes.has(rec.id);
            return (
              <motion.div
                key={rec.id}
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
                          <h3 className="font-semibold">{rec.name}</h3>
                          <Badge variant="secondary" className={STATUS_TONE[rec.status]}>
                            {rec.status}
                          </Badge>
                          {rec.status !== "Submitted" && rec.status !== "Declined" && (
                            <DeadlineBadge value={rec.due_date} />
                          )}
                        </div>
                        {rec.relationship && (
                          <p className="text-sm text-muted-foreground">{rec.relationship}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {rec.email && <span>{rec.email}</span>}
                          {rec.due_date && (
                            <span className="font-mono tabular-nums">Due {rec.due_date}</span>
                          )}
                          {linked && (
                            <Link
                              href="/dashboard/applications"
                              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                              <Briefcase className="h-3 w-3" />
                              {linked}
                            </Link>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Select
                          value={rec.status}
                          disabled={updatingId === rec.id}
                          onValueChange={(v) => updateStatus(rec.id, v as RecommenderStatus)}
                        >
                          <SelectTrigger size="sm" aria-label="Change status" className="w-[130px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {RECOMMENDER_STATUSES.map((s) => (
                              <SelectItem key={s} value={s}>
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        {rec.email && rec.status === "To ask" && (
                          <Button asChild size="sm" variant="outline">
                            <a href={requestEmailHref(rec, linked, user?.name)}>
                              <Mail className="h-3.5 w-3.5" />
                              Draft request
                            </a>
                          </Button>
                        )}

                        {rec.email && rec.status === "Requested" && (
                          <Button asChild size="sm" variant="outline">
                            <a href={nudgeEmailHref(rec, linked, user?.name)}>
                              <Send className="h-3.5 w-3.5" />
                              Send nudge
                            </a>
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant={notesOpen ? "secondary" : "ghost"}
                          onClick={() => toggleNotes(rec)}
                        >
                          <StickyNote className="h-3.5 w-3.5" />
                          {rec.notes ? "Notes" : "Add notes"}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Edit recommender"
                          onClick={() => setEditing({ ...rec })}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Remove recommender"
                          onClick={() => remove(rec.id)}
                          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {!notesOpen && rec.notes ? (
                      <p className="line-clamp-2 whitespace-pre-line text-sm text-muted-foreground">
                        {rec.notes}
                      </p>
                    ) : null}

                    {notesOpen && (
                      <div className="space-y-2">
                        <Textarea
                          rows={4}
                          placeholder="What you sent them, portal instructions, talking points, follow-up dates..."
                          value={notesDraft[rec.id] ?? rec.notes ?? ""}
                          onChange={(e) =>
                            setNotesDraft((d) => ({ ...d, [rec.id]: e.target.value }))
                          }
                          onBlur={() => saveNotes(rec.id)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Notes save automatically when you click away.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit recommender</DialogTitle>
            <DialogDescription>
              Update contact info, relationship, due date, or linked application.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-3 py-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Full name</Label>
                  <Input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Relationship</Label>
                  <Input
                    value={editing.relationship}
                    onChange={(e) => setEditing({ ...editing, relationship: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Due date</Label>
                  <Input
                    type="date"
                    value={editing.due_date || ""}
                    onChange={(e) =>
                      setEditing({ ...editing, due_date: e.target.value || null })
                    }
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Linked application</Label>
                <Select
                  value={editing.application_id ?? NONE}
                  onValueChange={(v) =>
                    setEditing({ ...editing, application_id: v === NONE ? null : v })
                  }
                >
                  <SelectTrigger>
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
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={editSaving}>
              Cancel
            </Button>
            <Button onClick={saveEditDialog} disabled={editSaving}>
              {editSaving ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
