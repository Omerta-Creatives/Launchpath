"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Briefcase,
  Check,
  GraduationCap,
  HandCoins,
  Rocket,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/providers/AuthProvider";
import { cn } from "@/lib/utils";
import type { OnboardingFocus } from "@/lib/server/settings";

const FOCUS_OPTIONS: {
  value: OnboardingFocus;
  label: string;
  caption: string;
  icon: LucideIcon;
}[] = [
  {
    value: "scholarship",
    label: "2027 Scholarships",
    caption: "Chevening, Erasmus, Gates, DAAD",
    icon: GraduationCap,
  },
  {
    value: "admission",
    label: "Graduate Admissions",
    caption: "Master's & doctoral programmes",
    icon: Rocket,
  },
  {
    value: "job",
    label: "Career & Roles",
    caption: "Remote & global tech/policy roles",
    icon: Briefcase,
  },
  {
    value: "grant",
    label: "Grants & Seed Funding",
    caption: "Research & innovation awards",
    icon: HandCoins,
  },
];

const TOTAL_STEPS = 2;

export default function OnboardingPage() {
  const router = useRouter();
  const { user, refreshSession } = useAuth();
  const [step, setStep] = useState(1);
  const [focus, setFocus] = useState<OnboardingFocus[]>(["scholarship", "admission"]);
  const [name, setName] = useState("");
  const [headline, setHeadline] = useState("");
  const [company, setCompany] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.name && !name) {
      setName(user.name);
    }
  }, [user?.name, name]);

  const toggleFocus = (value: OnboardingFocus) => {
    setFocus((prev) =>
      prev.includes(value) ? prev.filter((f) => f !== value) : [...prev, value]
    );
  };

  const finish = async (skipProfile = false) => {
    setSaving(true);
    try {
      const trimmedName = name.trim();
      if (!skipProfile && trimmedName && trimmedName !== user?.name) {
        await authClient.updateUser({ name: trimmedName }).catch(() => {});
      }

      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          onboarding: { completed: true, focus },
          ...(!skipProfile
            ? {
                profile: {
                  ...(trimmedName ? { name: trimmedName } : {}),
                  ...(user?.email ? { email: user.email } : {}),
                  headline: headline.trim(),
                  company: company.trim(),
                },
              }
            : {}),
        }),
      });
      await refreshSession().catch(() => {});
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
      router.push("/dashboard");
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.12),transparent_28%),radial-gradient(circle_at_bottom_right,rgba(16,185,129,0.1),transparent_24%)]" />

      <Card className="relative z-10 w-full max-w-xl p-7 sm:p-10">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 rounded-full transition-[width,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
                  i + 1 === step
                    ? "w-8 bg-primary"
                    : i + 1 < step
                      ? "w-4 bg-primary/50"
                      : "w-4 bg-muted"
                )}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => finish(true)}
            disabled={saving}
            className="font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            Skip setup →
          </button>
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 6, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.985 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            >
              <Badge variant="outline" className="w-fit font-mono">
                <Sparkles className="size-3.5 text-primary" />
                Step 01 of 02 · Focus Tracks
              </Badge>
              <h1 className="mt-3.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                What are you targeting this cycle?
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Pick as many tracks as apply — LaunchPath prioritizes these across your Overview,
                Milestone Radar, and 2027 Directory recommendations.
              </p>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {FOCUS_OPTIONS.map(({ value, label, caption, icon: Icon }) => {
                  const selected = focus.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggleFocus(value)}
                      aria-pressed={selected}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-left scale-100 active:scale-[0.98] transition-[border-color,background-color,color,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
                        selected
                          ? "border-primary/40 bg-primary/10 text-foreground shadow-2xs"
                          : "border-border/80 bg-background/50 text-muted-foreground hover:border-primary/25 hover:text-foreground"
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-lg",
                          selected
                            ? "bg-primary/15 text-primary"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {selected ? <Check className="size-4" /> : <Icon className="size-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{label}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{caption}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-7 flex items-center justify-end">
                <Button onClick={() => setStep(2)} size="lg">
                  Continue
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, y: 6, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.985 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            >
              <Badge variant="outline" className="w-fit font-mono">
                Step 02 of 02 · Workspace Identity
              </Badge>
              <h1 className="mt-3.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                Personalize your studio defaults
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Used to sign your cover letters, recommender outreach emails, and AI prep kits.
              </p>

              <div className="mt-6 space-y-4 text-left">
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-name">Full name</Label>
                  <Input
                    id="onboard-name"
                    placeholder="e.g. Demola Blaze"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-headline">Target degree or role</Label>
                  <Input
                    id="onboard-headline"
                    placeholder="e.g. 2027 MSc AI & Public Policy · Senior Product Engineer"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-company">Current university or organization</Label>
                  <Input
                    id="onboard-company"
                    placeholder="e.g. University of Lagos / FinTech Lab"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between gap-2.5">
                <Button variant="outline" onClick={() => setStep(1)} disabled={saving}>
                  Back
                </Button>
                <Button onClick={() => finish(false)} disabled={saving} size="lg">
                  {saving ? "Saving workspace..." : "Open Workspace"}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </div>
  );
}
