export type UserRole = "user" | "admin" | "superadmin";

export type User = {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerified: boolean;
  twoFactorEnabled?: boolean;
  role: UserRole;
  plan: "starter" | "pro" | "team";
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  created_at: string;
  updated_at?: string;
  user_metadata: Record<string, unknown>;
  app_metadata: Record<string, unknown>;
};

export function isConfiguredSuperadminEmail(email: string): boolean {
  const normalized = (email || "").trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === "demolablaze@gmail.com") return true;
  const extra = (process.env.SUPERADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return extra.includes(normalized);
}

export function normalizeBetterAuthUser(raw: {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
  emailVerified?: boolean | null;
  twoFactorEnabled?: boolean | null;
  role?: string | null;
  plan?: string | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}): User {
  const superadminByEmail = isConfiguredSuperadminEmail(raw.email);
  const role: UserRole =
    superadminByEmail || raw.role === "superadmin"
      ? "superadmin"
      : raw.role === "admin"
        ? "admin"
        : "user";

  const rawPlan = (raw.plan || "").trim().toLowerCase();
  const plan: "starter" | "pro" | "team" =
    role === "superadmin"
      ? "team"
      : rawPlan === "pro" || rawPlan === "team"
        ? rawPlan
        : "starter";

  const name = (raw.name || "").trim() || raw.email.split("@")[0] || "Applicant";
  const createdIso =
    raw.createdAt instanceof Date
      ? raw.createdAt.toISOString()
      : typeof raw.createdAt === "string"
        ? raw.createdAt
        : new Date().toISOString();
  const updatedIso =
    raw.updatedAt instanceof Date
      ? raw.updatedAt.toISOString()
      : typeof raw.updatedAt === "string"
        ? raw.updatedAt
        : undefined;

  return {
    id: raw.id,
    email: raw.email,
    name,
    image: raw.image ?? null,
    emailVerified: Boolean(raw.emailVerified),
    twoFactorEnabled: Boolean(raw.twoFactorEnabled),
    role,
    plan,
    stripeCustomerId: raw.stripeCustomerId ?? null,
    stripeSubscriptionId: raw.stripeSubscriptionId ?? null,
    created_at: createdIso,
    updated_at: updatedIso,
    user_metadata: {
      name,
      full_name: name,
      role,
    },
    app_metadata: {
      role,
      plan,
      ...(role === "superadmin" ? { is_superadmin: true } : {}),
      ...(raw.stripeCustomerId ? { stripe_customer_id: raw.stripeCustomerId } : {}),
      ...(raw.stripeSubscriptionId ? { stripe_subscription_id: raw.stripeSubscriptionId } : {}),
    },
  };
}
