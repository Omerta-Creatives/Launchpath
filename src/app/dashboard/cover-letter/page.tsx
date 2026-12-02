"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, FileStack, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/providers/AuthProvider";
import CoverLetterForm, { type CoverLetterFormPayload, type ResumeOption } from "@/components/cover-letter/CoverLetterForm";
import GeneratedLetterPreview from "@/components/cover-letter/GeneratedLetterPreview";
import { saveLetter } from "@/utils/coverLetterHelpers";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/button";
import { handlePlanLimit } from "@/lib/plan-limit";

type Meta = { company?: string; position?: string; tone?: string; description?: string; resumeId?: string | null };

function CoverLetterGenerate() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const applicationId = searchParams.get("applicationId") || "";
  const initialValues = useMemo(
    () => ({
      company: searchParams.get("company") || "",
      position: searchParams.get("position") || "",
      description: searchParams.get("description") || "",
    }),
    [searchParams]
  );

  const [generated, setGenerated] = useState<string>("");
  const [meta, setMeta] = useState<Meta>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [resumes, setResumes] = useState<ResumeOption[]>([]);
  const [resumesLoading, setResumesLoading] = useState(true);
  const [savedCount, setSavedCount] = useState<number>(0);

  useEffect(() => {
    if (!user) {
      setResumesLoading(false);
      return;
    }
    let cancelled = false;

    Promise.all([
      fetch("/api/resumes", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      fetch("/api/cover-letters", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
    ]).then(([resumesPayload, lettersPayload]) => {
      if (cancelled) return;
      const resumeRows = Array.isArray(resumesPayload?.data) ? resumesPayload.data : [];
      const letterRows = Array.isArray(lettersPayload?.data) ? lettersPayload.data : [];
      setResumes(resumeRows.map((r: { id: string; title: string }) => ({ id: r.id, title: r.title })));
      setSavedCount(letterRows.length);
      setResumesLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleGenerate = async (payload: CoverLetterFormPayload) => {
    if (!user) {
      toast.error("Please sign in to generate cover letters.");
      return;
    }

    setLoading(true);
    setGenerated("");
    setSource(null);
    setMeta({
      company: payload.company,
      position: payload.position,
      tone: payload.tone,
      description: payload.description,
      resumeId: payload.resumeId,
    });

    try {
      const res = await fetch("/api/ai/generate-cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: payload.company,
          position: payload.position,
          description: payload.description || "",
          tone: payload.tone || "professional",
          resumeId: payload.resumeId || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (!handlePlanLimit(res.status, data)) toast.error(data.error || "AI generation failed");
        return;
      }

      const result = (data?.data || data) as { content?: string; letter?: string; source?: string };
      const content = result.content || result.letter || "";
      setSource(result.source || null);
      setGenerated(content);
      if (result.source && result.source !== "openai") {
        toast.info("Generated using structured template. Add OPENAI_API_KEY for live GPT drafting.");
      } else {
        toast.success("Cover letter generated");
      }
    } catch (err) {
      console.error(err);
      toast.error("Generation failed (network/server)");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!user) {
      toast.error("You must be signed in to save");
      return;
    }
    if (!generated.trim()) {
      toast.error("Nothing to save");
      return;
    }

    setSaving(true);
    try {
      const { error, data, planLimited } = await saveLetter({
        company_name: meta.company || "",
        position: meta.position || "",
        tone: meta.tone || "professional",
        description: meta.description || "",
        content: generated,
        source: source && source !== "openai" ? source : source || "manual",
      });
      if (error) {
        if (!planLimited) toast.error(error);
        return;
      }

      setSavedCount((c) => c + 1);

      if (applicationId && data?.id) {
        const res = await fetch(`/api/applications/${applicationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            coverLetterId: data.id,
            ...(meta.resumeId ? { resumeId: meta.resumeId } : {}),
          }),
        }).catch(() => null);

        if (res?.ok) {
          toast.success("Saved and attached to your application");
          router.push("/dashboard/applications");
          return;
        }
      }

      toast.success("Cover letter saved");
      if (data?.id) {
        router.push(`/dashboard/cover-letter/${data.id}`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader
        icon={Sparkles}
        title="AI Cover Letter Studio"
        description="Pick a resume, add the role details, and generate a citation-backed cover letter."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {applicationId && (
              <Button variant="outline" asChild>
                <Link href="/dashboard/applications">
                  <ArrowLeft className="size-4" />
                  Back to applications
                </Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href="/dashboard/cover-letter/history">
                <FileStack className="size-4" />
                Saved letters
                {savedCount > 0 && (
                  <span className="ml-1 rounded-md bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                    {savedCount}
                  </span>
                )}
              </Link>
            </Button>
          </div>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface-panel p-6 sm:p-8"
      >
        <CoverLetterForm
          onGenerate={handleGenerate}
          loading={loading}
          resumes={resumes}
          resumesLoading={resumesLoading}
          initialValues={initialValues}
        />
      </motion.div>

      {generated && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <GeneratedLetterPreview
            content={generated}
            onChange={setGenerated}
            meta={{ company: meta.company || "", position: meta.position || "", tone: meta.tone || "" }}
            source={source || undefined}
            saving={saving}
            onSave={handleSave}
          />
        </motion.div>
      )}
    </div>
  );
}

export default function CoverLetterGeneratePage() {
  return (
    <Suspense fallback={null}>
      <CoverLetterGenerate />
    </Suspense>
  );
}
