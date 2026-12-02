"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/providers/AuthProvider";

function safeRedirect(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export default function MfaChallengeForm() {
  const { refreshSession, signOut } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeRedirect(searchParams.get("redirectedFrom"));

  const [code, setCode] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [trustDevice, setTrustDevice] = useState(true);
  const [verifying, setVerifying] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim().replace(/\s+/g, "");
    if (!trimmed) {
      toast.error(useBackupCode ? "Enter a backup recovery code" : "Enter the 6-digit code");
      return;
    }

    setVerifying(true);
    try {
      const result = useBackupCode
        ? await authClient.twoFactor.verifyBackupCode({ code: trimmed, trustDevice })
        : await authClient.twoFactor.verifyTotp({ code: trimmed, trustDevice });

      if (result.error) {
        toast.error(result.error.message || "Invalid verification code");
        return;
      }

      await refreshSession();
      toast.success("Two-factor verification complete");
      router.replace(redirectTo);
      router.refresh();
    } catch {
      toast.error("Verification failed. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  const handleUseDifferentAccount = async () => {
    await signOut();
    router.replace("/login");
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="mfa-challenge-code">
            {useBackupCode ? "Backup recovery code" : "Authenticator code"}
          </Label>
          <button
            type="button"
            onClick={() => {
              setUseBackupCode((prev) => !prev);
              setCode("");
            }}
            className="text-xs font-medium text-primary hover:underline"
          >
            {useBackupCode ? "Use authenticator app" : "Use backup code"}
          </button>
        </div>
        <Input
          id="mfa-challenge-code"
          inputMode={useBackupCode ? "text" : "numeric"}
          autoComplete="one-time-code"
          placeholder={useBackupCode ? "XXXXX-XXXXX" : "123 456"}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
          required
        />
      </div>

      <div className="flex items-center justify-between rounded-xl border border-border/75 bg-background/50 px-3.5 py-2.5">
        <Label htmlFor="trust-device" className="cursor-pointer text-xs font-normal text-muted-foreground">
          Trust this browser for 30 days
        </Label>
        <Switch id="trust-device" checked={trustDevice} onCheckedChange={setTrustDevice} />
      </div>

      <div className="flex flex-col gap-2.5">
        <Button type="submit" className="w-full" size="lg" disabled={verifying}>
          {useBackupCode ? <KeyRound className="size-4" /> : <ShieldCheck className="size-4" />}
          {verifying ? "Verifying..." : "Verify & continue"}
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={handleUseDifferentAccount}>
          Use a different account
        </Button>
      </div>
    </form>
  );
}
