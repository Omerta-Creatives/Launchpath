"use client";

import { useState, lazy, Suspense } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { handlePlanLimit } from "@/lib/plan-limit";
import { useRouter } from "next/navigation";
import { ResumeFormData } from "@/types/resume";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StepProgress } from "@/components/resume/StepProgress";
import ResumePreview from "@/components/resume/ResumePreview";
import { Skeleton } from "@/components/ui/skeleton";
import { FileText, Save } from "lucide-react";

const PersonalInfoForm = lazy(() => import("@/components/resume/forms/PersonalInfoForm"));
const EducationForm = lazy(() => import("@/components/resume/forms/EducationForm"));
const SkillsForm = lazy(() => import("@/components/resume/forms/SkillsForm"));
const WorkExperienceForm = lazy(() => import("@/components/resume/forms/WorkExperienceForm"));
const AchievementsForm = lazy(() => import("@/components/resume/forms/AchievementsForm"));

export default function NewResumePage() {
  const [step, setStep] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<ResumeFormData>({
    personalInfo: { name: "", email: "", phone: "" },
    education: [],
    skills: [],
    experience: [],
    achievements: [],
    title: "",
  });
  const router = useRouter();

  const updateSection = <K extends keyof ResumeFormData>(
    key: K,
    value: ResumeFormData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const steps = [
    {
      id: 1,
      content: (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <PersonalInfoForm
            initialData={formData.personalInfo}
            onChange={(data) => updateSection("personalInfo", data)}
          />
        </Suspense>
      ),
    },
    {
      id: 2,
      content: (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <EducationForm
            initialData={formData.education}
            onChange={(data) => updateSection("education", data)}
          />
        </Suspense>
      ),
    },
    {
      id: 3,
      content: (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <SkillsForm
            initialData={formData.skills}
            onChange={(data) => updateSection("skills", data)}
          />
        </Suspense>
      ),
    },
    {
      id: 4,
      content: (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <WorkExperienceForm
            initialData={formData.experience}
            onChange={(data) => updateSection("experience", data)}
          />
        </Suspense>
      ),
    },
    {
      id: 5,
      content: (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <AchievementsForm
            initialData={formData.achievements}
            onChange={(data) => updateSection("achievements", data)}
          />
        </Suspense>
      ),
    },
  ];

  const saveResume = async () => {
    if (!formData.personalInfo?.name || !formData.personalInfo?.email) {
      toast.error("Please add your name and email in Step 01 before saving.");
      setStep(1);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: formData.title || undefined, data: formData }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        if (!handlePlanLimit(res.status, payload)) {
          toast.error(payload?.error || "Failed to save resume");
        }
        return;
      }

      toast.success("Resume saved");
      router.push("/dashboard/resume");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save resume");
    } finally {
      setSaving(false);
    }
  };

  const totalSteps = steps.length;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        icon={FileText}
        title="Create New Resume"
        description="Build your master or role-specific resume with live ATS readiness scoring."
        action={
          <Button onClick={saveResume} disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Resume"}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
        <div className="surface-panel space-y-6 p-6 sm:p-8">
          <div className="space-y-1.5">
            <Label htmlFor="resume-title" className="text-xs text-muted-foreground">
              Resume Version Title
            </Label>
            <Input
              id="resume-title"
              placeholder="e.g. Master Academic CV · 2027 Scholarships"
              value={formData.title || ""}
              onChange={(e) => updateSection("title", e.target.value)}
            />
          </div>

          <StepProgress step={step} totalSteps={totalSteps} onStepClick={setStep} />

          {steps[step - 1]?.content}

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
                <Button variant="outline" onClick={saveResume} disabled={saving}>
                  Save draft
                </Button>
              )}
              {step < totalSteps ? (
                <Button onClick={() => setStep((prev) => Math.min(prev + 1, totalSteps))}>
                  Next section
                </Button>
              ) : (
                <Button onClick={saveResume} disabled={saving}>
                  {saving ? "Saving..." : "Save Resume"}
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:sticky lg:top-24">
          <ResumePreview
            title={formData.title}
            personalInfo={formData.personalInfo}
            education={formData.education}
            workExperience={formData.experience}
            skills={formData.skills}
            achievements={formData.achievements}
          />
        </div>
      </div>
    </div>
  );
}
