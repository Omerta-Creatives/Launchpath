"use client";

import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/AuthProvider";
import { ChevronDown, Compass, LogOut, Settings, ShieldCheck } from "lucide-react";
import { START_TOUR_EVENT } from "@/components/tour/ProductTour";

function computeInitials(name?: string, email?: string) {
  const source = (name || "").trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  return email?.[0]?.toUpperCase() || "U";
}

export function UserDropdown() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const displayName = user?.name || user?.email?.split("@")[0] || "Workspace user";
  const email = user?.email || "";
  const initials = computeInitials(user?.name, user?.email);
  const isSuperadmin =
    user?.role === "superadmin" ||
    user?.app_metadata?.role === "superadmin" ||
    user?.app_metadata?.is_superadmin === true;

  const handleLogout = async () => {
    try {
      await signOut();
      toast.success("Signed out");
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Sign out failed");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          data-tour="user-menu"
          className="h-10 gap-2.5 rounded-xl border-border/80 bg-card/75 px-2.5 py-1.5 font-normal shadow-2xs hover:bg-accent/65"
        >
          <Avatar className="size-7 ring-1 ring-border">
            <AvatarImage src={user?.image || ""} alt={displayName} />
            <AvatarFallback className="bg-primary/15 font-mono text-[11px] font-semibold text-primary">
              {initials}
            </AvatarFallback>
          </Avatar>

          <div className="hidden text-left sm:block">
            <div className="flex items-center gap-1.5">
              <p className="max-w-[140px] truncate text-xs font-semibold leading-tight text-foreground">
                {displayName}
              </p>
              {isSuperadmin && (
                <Badge variant="default" className="h-4 gap-1 px-1.5 text-[9px]">
                  <ShieldCheck className="size-2.5" />
                  Admin
                </Badge>
              )}
            </div>
            <p className="max-w-[148px] truncate text-[11px] leading-tight text-muted-foreground">
              {email || (isSuperadmin ? "Superadmin" : "Workspace")}
            </p>
          </div>

          <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[248px]">
        <DropdownMenuLabel className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold">{displayName}</p>
            {isSuperadmin && (
              <Badge variant="default" className="h-5 px-2 text-[10px]">
                Superadmin
              </Badge>
            )}
          </div>
          {email && <p className="truncate text-xs font-normal text-muted-foreground">{email}</p>}
          <p className="font-mono text-[10px] font-normal uppercase tracking-wider text-primary">
            Better Auth · Neon Postgres
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
          <Settings className="mr-2 size-4 text-muted-foreground" />
          Settings &amp; Security
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => window.dispatchEvent(new CustomEvent(START_TOUR_EVENT))}>
          <Compass className="mr-2 size-4 text-muted-foreground" />
          Take workspace tour
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
          <LogOut className="mr-2 size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
