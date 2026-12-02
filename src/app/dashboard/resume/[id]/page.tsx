"use client";

import { useEffect, useState, lazy, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ResumeFormData } from "@/types/resume";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StepProgress } from "@/components/resume/StepProgress";
import ResumePreview from "@/components/resume/ResumePreview";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, FileText, Save } from "lucide-react";
import { downloadResumeAsPdf } from "@/components/resume/downloadResumePdf";

const PersonalInfoForm = lazy(() => import("@/components/resume/forms/PersonalInfoForm"));
const EducationForm = lazy(() => import("@/components/resume/forms/EducationForm"));
const SkillsForm = lazy(() => import("@/components/resume/forms/SkillsForm"));
const WorkExperienceForm = lazy(() => import("@/components/resume/forms/WorkExperienceForm"));
const AchievementsForm = lazy(() => import("@/components/resume/forms/AchievementsForm"));

export default function EditResumePage() {
  const params = useParams();
  const id =
    typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : "";
  const [step, setStep] = useState(1);
  const [resumeData, setResumeData] = useState<ResumeFormData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const fetchResume = async () => {
      if (!id) {
        setLoading(false);
        toast.error("Invalid resume ID");
        return;
      }

      try {
        const res = await fetch(`/api/resumes/${id}`, { cache: "no-store" });
        const payload = await res.json().catch(() => null);
        if (!res.ok) throw new Error(payload?.error || "Unable to load resume");

        const row = payload?.data as {
          title?: string;
          data?: ResumeFormData & { work?: ResumeFormData["experience"] };
        };
        const normalized: ResumeFormData = {
          personalInfo: row?.data?.personalInfo || { name: "", email: "", phone: "" },
          education: row?.data?.education || [],
          skills: row?.data?.skills || [],
          experience: row?.data?.experience || row?.data?.work || [],
          achievements: row?.data?.achievements || [],
          title: row?.title || row?.data?.title || "",
        };
        setResumeData(normalized);
        setLoaded(true);
      } catch (err) {
        console.error(err);
        toast.error(err instanceof Error ? err.message : "Unable to load resume");
      } finally {
        setLoading(false);
      }
    };
    fetchResume();
  }, [id]);

  const updateSection = <K extends keyof ResumeFormData>(
    key: K,
    value: ResumeFormData[K]
  ) => {
    setResumeData((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  if (loading || !resumeData) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const updateResume = async (stayOnPage = false) => {
    if (!resumeData || !id || !loaded) {
      toast.error("Nothing to save yet");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/resumes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: resumeData,
          ...(resumeData.title ? { title: resumeData.title } : {}),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || "Failed to update resume");

      toast.success("Resume saved");
      if (!stayOnPage) {
        router.push("/dashboard/resume");
      }
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Failed to update resume");
    } finally {
      setSaving(false);
    }
  };

  const totalSteps = 5;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        icon={FileText}
        title={resumeData.title || "Edit Resume"}
        description="Jump to any section, watch your ATS readiness score update live, and export to PDF."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => downloadResumeAsPdf(resumeData.title || "resume", resumeData)}
            >
              <Download className="h-4 w-4" />
              Download PDF
            </Button>
            <Button onClick={() => updateResume(true)} disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
        <div className="surface-panel space-y-6 p-6 sm:p-8">
          <div className="space-y-1.5">
            <Label htmlFor="edit-resume-title" className="text-xs text-muted-foreground">
              Resume Version Title
            </Label>
            <Input
              id="edit-resume-title"
              placeholder="e.g. Chevening & Graduate Admissions CV"
              value={resumeData.title || ""}
              onChange={(e) => updateSection("title", e.target.value)}
            />
          </div>

          <StepProgress step={step} totalSteps={totalSteps} onStepClick={setStep} />

          {step === 1 && (
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <PersonalInfoForm
                initialData={resumeData.personalInfo}
                onChange={(data) => updateSection("personalInfo", data)}
              />
            </Suspense>
          )}
          {step === 2 && (
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <EducationForm
                initialData={resumeData.education}
                onChange={(data) => updateSection("education", data)}
              />
            </Suspense>
          )}
          {step === 3 && (
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <SkillsForm
                initialData={resumeData.skills}
                onChange={(data) => updateSection("skills", data)}
              />
            </Suspense>
          )}
          {step === 4 && (
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <WorkExperienceForm
                initialData={resumeData.experience}
                onChange={(data) => updateSection("experience", data)}
              />
            </Suspense>
          )}
          {step === 5 && (
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <AchievementsForm
                initialData={resumeData.achievements}
                onChange={(data) => updateSection("achievements", data)}
              />
            </Suspense>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {step > 1 ? (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                Previous
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              {step < totalSteps && (
                <Button variant="outline" onClick={() => updateResume(true)} disabled={saving}>
                  Save changes
                </Button>
              )}
              {step < totalSteps ? (
                <Button onClick={() => setStep((prev) => Math.min(prev + 1, totalSteps))}>
                  Next section
                </Button>
              ) : (
                <Button onClick={() => updateResume(false)} disabled={saving}>
                  {saving ? "Saving..." : "Save & Done"}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:sticky lg:top-24">
          <ResumePreview
            title={resumeData.title}
            personalInfo={resumeData.personalInfo}
            education={resumeData.education}
            workExperience={resumeData.experience}
            skills={resumeData.skills}
            achievements={resumeData.achievements}
          />
        </div>
      </div>
    </div>
  );
}
