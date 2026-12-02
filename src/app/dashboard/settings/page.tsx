"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, Check, Download, Loader2, Settings as SettingsIcon, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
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
import { TwoFactorCard } from "@/components/settings/TwoFactorCard";
import { PasswordCard } from "@/components/settings/PasswordCard";
import { BillingCard } from "@/components/settings/BillingCard";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/providers/AuthProvider";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

type Focus = "scholarship" | "grant" | "job" | "admission";

type Settings = {
  profile: {
    name?: string;
    email?: string;
    company?: string;
    headline?: string;
    location?: string;
    website?: string;
  };
  appearance: { theme?: "light" | "dark" | "system" };
  onboarding: { focus?: Focus[] };
  notifications: { deadlineReminders?: boolean };
};

const DEFAULTS: Settings = {
  profile: { name: "", email: "", company: "", headline: "", location: "", website: "" },
  appearance: { theme: "system" },
  onboarding: { focus: [] },
  notifications: { deadlineReminders: true },
};

const FOCUS_OPTIONS: { value: Focus; label: string }[] = [
  { value: "scholarship", label: "Scholarships" },
  { value: "grant", label: "Grants" },
  { value: "job", label: "Jobs" },
  { value: "admission", label: "Admissions" },
];

function normalizeSettings(input: unknown): Settings {
  const source = (input || {}) as Partial<Settings>;
  return {
    profile: { ...DEFAULTS.profile, ...(source.profile || {}) },
    appearance: { ...DEFAULTS.appearance, ...(source.appearance || {}) },
    onboarding: { focus: Array.isArray(source.onboarding?.focus) ? source.onboarding.focus : [] },
    notifications: { ...DEFAULTS.notifications, ...(source.notifications || {}) },
  };
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, refreshSession } = useAuth();
  const { setTheme } = useTheme();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Account deletion dialog state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload?.error || "Failed to load settings");
        setSettings(normalizeSettings(payload?.data ?? payload));
      } catch (error) {
        console.error(error);
        toast.error("Could not load settings");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const update = <K extends keyof Settings, T extends keyof Settings[K]>(
    section: K,
    key: T,
    value: Settings[K][T]
  ) => {
    setSettings((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: value,
      },
    }));
  };

  const toggleFocus = (value: Focus) => {
    const current = settings.onboarding.focus || [];
    update(
      "onboarding",
      "focus",
      current.includes(value) ? current.filter((f) => f !== value) : [...current, value]
    );
  };

  const save = async () => {
    setSaving(true);
    try {
      const nextName = settings.profile.name?.trim();
      if (nextName && nextName !== user?.name) {
        await authClient.updateUser({ name: nextName }).catch(() => {});
      }

      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Failed to update settings");
      const next = normalizeSettings(payload?.data ?? payload);
      setSettings(next);
      if (next.appearance.theme) setTheme(next.appearance.theme);
      await refreshSession().catch(() => {});
      toast.success("Settings updated");
    } catch (error) {
      console.error(error);
      toast.error("Unable to save settings");
    } finally {
      setSaving(false);
    }
  };

  const exportWorkspace = async () => {
    setExporting(true);
    try {
      const res = await fetch("/api/account/export", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to export workspace data");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `launchpath-workspace-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Workspace JSON downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export workspace");
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      toast.error("Enter your password to confirm account deletion");
      return;
    }
    setDeleting(true);
    try {
      const { error } = await authClient.deleteUser({ password: deletePassword });
      if (error) {
        throw new Error(error.message || "Could not delete account");
      }
      toast.success("Account deleted");
      setDeleteOpen(false);
      router.push("/");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete account");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-14 w-72" />
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        icon={SettingsIcon}
        title="Settings"
        description="Manage your profile, focus tracks, Better Auth security, billing, and data portability."
        action={
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving..." : "Save changes"}
          </Button>
        }
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              Used across generated cover letters, recommender emails, and your workspace header.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full name</Label>
                <Input
                  id="profile-name"
                  placeholder="Full name"
                  value={settings.profile.name || ""}
                  onChange={(e) => update("profile", "name", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-email">Contact email</Label>
                <Input
                  id="profile-email"
                  placeholder="Email"
                  type="email"
                  value={settings.profile.email || user?.email || ""}
                  onChange={(e) => update("profile", "email", e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-headline">Headline / Target track</Label>
              <Input
                id="profile-headline"
                placeholder="e.g. 2027 MSc AI Fellow · Senior Full-Stack Engineer"
                value={settings.profile.headline || ""}
                onChange={(e) => update("profile", "headline", e.target.value)}
              />
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="profile-company">School or organization</Label>
                <Input
                  id="profile-company"
                  placeholder="University or company"
                  value={settings.profile.company || ""}
                  onChange={(e) => update("profile", "company", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-location">Location</Label>
                <Input
                  id="profile-location"
                  placeholder="e.g. Lagos, London, Remote"
                  value={settings.profile.location || ""}
                  onChange={(e) => update("profile", "location", e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-website">Portfolio / LinkedIn URL</Label>
              <Input
                id="profile-website"
                type="url"
                placeholder="https://..."
                value={settings.profile.website || ""}
                onChange={(e) => update("profile", "website", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Focus Tracks</CardTitle>
              <CardDescription>
                What you are working toward. Leads your Overview and opportunity matching.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2.5">
                {FOCUS_OPTIONS.map((option) => {
                  const selected = (settings.onboarding.focus || []).includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleFocus(option.value)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-3 text-xs font-semibold scale-100 active:scale-[0.97] transition-[border-color,background-color,color,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
                        selected
                          ? "border-primary/35 bg-primary/10 text-primary"
                          : "border-border/80 bg-background/45 text-muted-foreground hover:border-primary/25 hover:text-foreground"
                      )}
                    >
                      <span>{option.label}</span>
                      {selected && <Check className="size-3.5 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Appearance &amp; Reminders</CardTitle>
              <CardDescription>Workspace theme and automated deadline digests.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Theme</Label>
                <Select
                  value={settings.appearance.theme}
                  onValueChange={(val) => {
                    const theme = val as Settings["appearance"]["theme"];
                    update("appearance", "theme", theme);
                    if (theme) setTheme(theme);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose theme" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-start justify-between gap-4 rounded-xl border border-border/75 bg-background/45 p-3.5">
                <div className="space-y-1">
                  <Label htmlFor="deadline-reminders" className="cursor-pointer font-semibold">
                    Deadline reminders
                  </Label>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Email alerts when an open application is 7, 3, and 1 days from its deadline,
                    plus due-day notice.
                  </p>
                </div>
                <Switch
                  id="deadline-reminders"
                  checked={settings.notifications.deadlineReminders !== false}
                  onCheckedChange={(checked) => update("notifications", "deadlineReminders", checked)}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <TwoFactorCard />
        <PasswordCard />
        <Suspense fallback={null}>
          <BillingCard />
        </Suspense>

        <Card className="border-border/80">
          <CardHeader>
            <CardTitle>Data Portability &amp; Account Control</CardTitle>
            <CardDescription>
              Download a full JSON archive of your Neon workspace or permanently close your account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-border/75 bg-background/45 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold">Export workspace archive</p>
                <p className="text-xs text-muted-foreground">
                  Includes applications, resumes, essays, cover letters, interviews, recommenders,
                  and bookmarks.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={exportWorkspace} disabled={exporting}>
                {exporting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Download className="size-3.5" />
                )}
                Export JSON
              </Button>
            </div>

            {user?.role !== "superadmin" ? (
              <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-destructive">Delete account</p>
                  <p className="text-xs text-muted-foreground">
                    Permanently deletes your Better Auth credentials and all Neon workspace records.
                  </p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setDeletePassword("");
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 className="size-3.5" />
                  Delete account
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs text-muted-foreground">
                Protected <span className="font-semibold text-foreground">Superadmin</span> account
                — self-service deletion is disabled in the UI to prevent accidental workspace loss.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" />
              Delete your LaunchPath account?
            </DialogTitle>
            <DialogDescription>
              This action cannot be undone. Every application, resume, essay, cover letter, and
              saved opportunity tied to your account will be permanently erased from Neon Postgres.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="confirm-delete-password">Confirm your password</Label>
            <Input
              id="confirm-delete-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your current password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteAccount} disabled={deleting}>
              {deleting ? "Deleting..." : "Permanently delete account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
