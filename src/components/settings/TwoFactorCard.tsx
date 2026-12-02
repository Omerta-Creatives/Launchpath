"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { authClient } from "@/lib/auth-client";
import { generateQrSvgDataUri } from "@/lib/qr-svg";
import { useAuth } from "@/providers/AuthProvider";

type Enrollment = {
  totpURI: string;
  qrCode: string;
  secret: string;
  backupCodes: string[];
};

function extractSecretFromOtpauth(uri: string): string {
  try {
    const parsed = new URL(uri);
    return parsed.searchParams.get("secret") || uri;
  } catch {
    return uri;
  }
}

/**
 * TOTP Two-Factor Authentication backed natively by Better Auth `twoFactor` plugin
 * and ISO/IEC 18004 SVG QR encoding.
 */
export function TwoFactorCard() {
  const { user, refreshSession } = useAuth();
  const enabled = Boolean(user?.twoFactorEnabled);

  const [password, setPassword] = useState("");
  const [showPasswordPrompt, setShowPasswordPrompt] = useState<"enable" | "disable" | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const backupCodesBlock = useMemo(
    () => (enrollment?.backupCodes || []).join("\n"),
    [enrollment]
  );

  const handleEnableStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      toast.error("Confirm your account password to set up 2FA");
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await authClient.twoFactor.enable({
        password,
        issuer: "LaunchPath",
      });
      if (error || !data || !("totpURI" in data)) {
        toast.error(error?.message || "Could not start two-factor setup");
        return;
      }

      setEnrollment({
        totpURI: data.totpURI,
        qrCode: generateQrSvgDataUri(data.totpURI),
        secret: extractSecretFromOtpauth(data.totpURI),
        backupCodes: data.backupCodes || [],
      });
      setPassword("");
      setShowPasswordPrompt(null);
      setCode("");
    } catch {
      toast.error("Could not start two-factor setup");
    } finally {
      setBusy(false);
    }
  };

  const confirmTotp = async () => {
    const trimmed = code.replace(/\s+/g, "");
    if (trimmed.length !== 6) {
      toast.error("Enter the 6-digit code from your authenticator app");
      return;
    }

    setBusy(true);
    try {
      const { error } = await authClient.twoFactor.verifyTotp({ code: trimmed });
      if (error) {
        toast.error(error.message || "Invalid verification code");
        return;
      }

      await refreshSession();
      setEnrollment(null);
      setCode("");
      toast.success("Two-factor authentication is active");
    } catch {
      toast.error("Verification failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      toast.error("Enter your account password to disable 2FA");
      return;
    }

    setBusy(true);
    try {
      const { error } = await authClient.twoFactor.disable({ password });
      if (error) {
        toast.error(error.message || "Could not disable two-factor authentication");
        return;
      }

      await refreshSession();
      setPassword("");
      setShowPasswordPrompt(null);
      toast.success("Two-factor authentication turned off");
    } catch {
      toast.error("Could not disable two-factor authentication");
    } finally {
      setBusy(false);
    }
  };

  const copyBackupCodes = async () => {
    if (!backupCodesBlock) return;
    await navigator.clipboard.writeText(backupCodesBlock).catch(() => {});
    toast.success("Backup codes copied to clipboard");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Two-factor authentication
          <Badge variant={enabled ? "success" : "outline"} className="normal-case tracking-normal">
            {enabled ? "Active" : "Off"}
          </Badge>
        </CardTitle>
        <CardDescription>
          Protect your workspace with an authenticator app (1Password, Google Authenticator, Apple Passwords, Authy) and recovery codes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {enrollment ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={enrollment.qrCode}
                alt="Scan this TOTP QR code with your authenticator app"
                className="size-44 shrink-0 rounded-xl border border-border/80 bg-white p-2 shadow-2xs"
              />
              <div className="min-w-0 flex-1 space-y-2.5 text-sm">
                <p className="font-medium">1. Scan with your authenticator app</p>
                <p className="text-xs text-muted-foreground">
                  Or enter this setup key manually:
                </p>
                <code className="block break-all rounded-lg border border-border/80 bg-background/60 px-3 py-2 font-mono text-xs">
                  {enrollment.secret}
                </code>
                {enrollment.backupCodes.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-border/75 bg-background/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">Backup recovery codes</p>
                      <Button type="button" variant="ghost" size="xs" onClick={copyBackupCodes}>
                        <Copy className="size-3" />
                        Copy
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-1 font-mono text-[11px] text-muted-foreground">
                      {enrollment.backupCodes.map((b) => (
                        <span key={b}>{b}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="mfa-verify-code">2. Enter the 6-digit verification code</Label>
                <Input
                  id="mfa-verify-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123 456"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && confirmTotp()}
                />
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setEnrollment(null)} disabled={busy}>
                  Cancel
                </Button>
                <Button onClick={confirmTotp} disabled={busy}>
                  <ShieldCheck className="size-4" />
                  {busy ? "Verifying..." : "Verify & activate"}
                </Button>
              </div>
            </div>
          </div>
        ) : showPasswordPrompt === "enable" ? (
          <form onSubmit={handleEnableStep} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="mfa-enable-pw">Confirm your password to generate QR code</Label>
              <Input
                id="mfa-enable-pw"
                type="password"
                autoComplete="current-password"
                placeholder="Enter account password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowPasswordPrompt(null);
                  setPassword("");
                }}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !password}>
                <ShieldCheck className="size-4" />
                {busy ? "Generating..." : "Continue"}
              </Button>
            </div>
          </form>
        ) : showPasswordPrompt === "disable" ? (
          <form onSubmit={handleDisable} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="mfa-disable-pw">Confirm your password to turn off 2FA</Label>
              <Input
                id="mfa-disable-pw"
                type="password"
                autoComplete="current-password"
                placeholder="Enter account password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowPasswordPrompt(null);
                  setPassword("");
                }}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={busy || !password}>
                <ShieldOff className="size-4" />
                {busy ? "Disabling..." : "Turn off 2FA"}
              </Button>
            </div>
          </form>
        ) : enabled ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/50 p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-xl bg-success/15 text-success">
                <KeyRound className="size-4" />
              </span>
              <div>
                <p className="text-sm font-medium">Authenticator app enabled</p>
                <p className="text-xs text-muted-foreground">
                  Protected by Better Auth TOTP &amp; backup recovery codes
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => setShowPasswordPrompt("disable")}>
              <ShieldOff className="size-3.5" />
              Disable
            </Button>
          </div>
        ) : (
          <Button onClick={() => setShowPasswordPrompt("enable")}>
            <ShieldCheck className="size-4" />
            Set up two-factor auth
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
