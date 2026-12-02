"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { ArrowLeft, Copy, Download, Save, Sparkles, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { updateLetter } from "@/utils/coverLetterHelpers";
import { downloadDocumentPdf } from "@/lib/pdf-export";
import { handlePlanLimit } from "@/lib/plan-limit";
import { useAuth } from "@/providers/AuthProvider";

const TONE_OPTIONS = [
  { value: "professional", label: "Professional" },
  { value: "confident", label: "Confident" },
  { value: "warm", label: "Warm & personable" },
  { value: "concise", label: "Concise & direct" },
];

export default function EditCoverLetterPage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [form, setForm] = useState({
    company_name: "",
    position: "",
    tone: "professional",
    description: "",
    content: "",
  });

  useEffect(() => {
    if (!user || !id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch(`/api/cover-letters/${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((payload) => {
        if (cancelled) return;
        const data = payload?.data;
        if (!payload?.success || !data) {
          toast.error(payload?.error || "Failed to load cover letter");
          return;
        }
        setForm({
          company_name: data.company_name || "",
          position: data.position || "",
          tone: data.tone || "professional",
          description: data.description || "",
          content: data.content || "",
        });
      })
      .catch(() => {
        if (!cancelled) toast.error("Failed to load cover letter");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, user]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((s) => ({ ...s, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user || !id) return;

    setSaving(true);
    try {
      const { error } = await updateLetter(id, {
        company_name: form.company_name,
        position: form.position,
        tone: form.tone,
        description: form.description,
        content: form.content,
      });

      if (error) {
        toast.error(error);
      } else {
        toast.success("Changes saved");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (!form.position || !form.company_name) {
      toast.error("Add company and position before regenerating");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/ai/generate-cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: form.company_name,
          position: form.position,
          description: form.description || "",
          tone: form.tone || "professional",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (!handlePlanLimit(res.status, data)) toast.error(data.error || "AI regeneration failed");
        return;
      }
      const result = (data?.data || data) as { content?: string; letter?: string };
      setForm((f) => ({ ...f, content: result.content || result.letter || "" }));
      toast.success("Regenerated draft — click Save to persist");
    } catch {
      toast.error("AI regeneration failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    try {
      const res = await fetch(`/api/cover-letters/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      toast.success("Cover letter deleted");
      router.push("/dashboard/cover-letter/history");
    } catch {
      toast.error("Could not delete cover letter");
    }
  };

  const handleDownloadPdf = async () => {
    await downloadDocumentPdf({
      title: `Cover Letter — ${form.position || "Application"}`,
      subtitle: form.company_name || undefined,
      body: form.content || "No content",
      filename: `cover-letter-${form.company_name || form.position || "draft"}`,
    });
    toast.success("Downloaded PDF");
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(form.content || "").catch(() => {});
    toast.success("Copied to clipboard");
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button variant="ghost" asChild className="px-0">
        <Link href="/dashboard/cover-letter/history">
          <ArrowLeft className="size-4" />
          Back to saved letters
        </Link>
      </Button>

      <PageHeader
        icon={Sparkles}
        title={form.position ? `${form.position}${form.company_name ? ` — ${form.company_name}` : ""}` : "Edit Cover Letter"}
        description="Fine-tune your draft, adjust tone, or export a multi-page PDF."
        action={
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={handleDelete}>
            <Trash2 className="size-4" />
            Delete
          </Button>
        }
      />

      <motion.form
        onSubmit={handleSave}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface-panel space-y-4 p-6 sm:p-8"
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="company_name">Company / Institution</Label>
            <Input
              id="company_name"
              name="company_name"
              value={form.company_name}
              onChange={handleChange}
              placeholder="Organization name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="position">Role / Programme</Label>
            <Input
              id="position"
              name="position"
              value={form.position}
              onChange={handleChange}
              placeholder="Target role or scholarship"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tone">Tone</Label>
            <Select
              value={TONE_OPTIONS.some((t) => t.value === form.tone) ? form.tone : "professional"}
              onValueChange={(value) => setForm((s) => ({ ...s, tone: value }))}
            >
              <SelectTrigger id="tone">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TONE_OPTIONS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Role / Prompt context (optional)</Label>
          <Textarea
            id="description"
            name="description"
            value={form.description}
            onChange={handleChange}
            rows={3}
            placeholder="Key requirements or job description..."
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="content">Letter content</Label>
          <Textarea
            id="content"
            name="content"
            value={form.content}
            onChange={handleChange}
            rows={14}
            placeholder="Your cover letter content..."
          />
        </div>

        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <Button type="button" variant="outline" onClick={handleCopy}>
            <Copy className="size-4" />
            Copy
          </Button>
          <Button type="button" variant="outline" onClick={handleRegenerate} disabled={generating}>
            <Sparkles className="size-4" />
            {generating ? "Regenerating..." : "AI Regenerate"}
          </Button>
          <Button type="button" variant="outline" onClick={handleDownloadPdf}>
            <Download className="size-4" />
            Download PDF
          </Button>
          <Button type="submit" disabled={saving}>
            <Save className="size-4" />
            {saving ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </motion.form>
    </div>
  );
}
