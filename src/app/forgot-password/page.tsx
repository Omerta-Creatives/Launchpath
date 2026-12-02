"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/AuthShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await authClient.requestPasswordReset({
        email: email.trim().toLowerCase(),
        redirectTo: "/reset-password",
      });

      if (error) {
        toast.error(error.message || "Could not send password reset link");
        return;
      }

      setSubmitted(true);
      toast.success("If an account exists for that email, a reset link is on the way.");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Password support"
      title="Reset your password"
      description="Enter the email tied to your LaunchPath account and we will send a secure reset link."
      footer={
        <>
          Remembered it?{" "}
          <Link href="/login" className="font-medium text-foreground hover:text-primary">
            Back to login
          </Link>
        </>
      }
    >
      {submitted ? (
        <div className="space-y-4 rounded-xl border border-success/30 bg-success/10 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <CheckCircle2 className="size-4 text-success" />
            Check your inbox
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            We generated a password reset link for <span className="font-medium text-foreground">{email}</span>.
            In local development without SMTP configured, check your server terminal output for the direct link.
          </p>
          <Button variant="outline" size="sm" onClick={() => setSubmitted(false)}>
            Try another email
          </Button>
        </div>
      ) : (
        <form onSubmit={handlePasswordReset} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="forgot-email">Email</Label>
            <Input
              id="forgot-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
