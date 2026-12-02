import crypto from "crypto";
import { betterAuth } from "better-auth";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { Pool } from "pg";
import { isConfiguredSuperadminEmail } from "@/lib/auth-types";
import { escapeHtml, isEmailConfigured, sendEmail } from "@/lib/server/email";
import { getDatabaseUrl, rawQuery } from "@/lib/server/neon-db";

const globalForPg = globalThis as unknown as {
  __launchpathPgPool?: Pool;
  __launchpathPgUrl?: string;
};

function getPgPool(): Pool {
  const connectionString = getDatabaseUrl();
  if (
    globalForPg.__launchpathPgPool &&
    globalForPg.__launchpathPgUrl === connectionString
  ) {
    return globalForPg.__launchpathPgPool;
  }
  const pool = new Pool({
    connectionString: connectionString || undefined,
    max: 10,
  });
  globalForPg.__launchpathPgPool = pool;
  globalForPg.__launchpathPgUrl = connectionString;
  return pool;
}

function getAuthSecret(): string {
  const configured =
    process.env.BETTER_AUTH_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.ENCRYPTION_KEY;
  if (configured && configured.length >= 16) return configured;
  if (configured) {
    return crypto.createHash("sha256").update(configured).digest("hex");
  }
  return "launchpath-better-auth-local-dev-secret-key-2026";
}

/**
 * Verifies legacy `scrypt:<salt>:<hash>` passwords migrated from the pre-Better-Auth
 * `public.users` table so existing accounts can sign in without resetting passwords.
 */
function verifyLegacyScryptPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = (stored || "").split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function resolveBaseUrl(): string | undefined {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.NEXT_PUBLIC_BASE_URL) return process.env.NEXT_PUBLIC_BASE_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return undefined;
}

function resolveTrustedOrigins(): string[] {
  const origins = new Set<string>(["http://localhost:3000", "http://127.0.0.1:3000"]);
  for (const candidate of [
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_BASE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ]) {
    if (candidate?.trim()) origins.add(candidate.trim().replace(/\/$/, ""));
  }
  return Array.from(origins);
}

export const auth = betterAuth({
  appName: "LaunchPath",
  secret: getAuthSecret(),
  baseURL: resolveBaseUrl(),
  trustedOrigins: resolveTrustedOrigins(),
  database: getPgPool(),
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    password: {
      async hash(password) {
        return hashPassword(password);
      },
      async verify({ hash, password }) {
        if (hash.startsWith("scrypt:")) {
          return verifyLegacyScryptPassword(password, hash);
        }
        return verifyPassword({ hash, password });
      },
    },
    async sendResetPassword({ user, url }) {
      if (isEmailConfigured()) {
        await sendEmail({
          to: user.email,
          subject: "Reset your LaunchPath password",
          text: `Use this link to reset your LaunchPath password: ${url}`,
          html: `<p>Click below to reset your LaunchPath password:</p><p><a href="${escapeHtml(url)}">Reset Password</a></p>`,
        });
      } else if (process.env.NODE_ENV !== "production") {
        console.info(`[LaunchPath Better Auth] Password reset link for ${user.email}: ${url}`);
      }
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: false,
      },
      plan: {
        type: "string",
        required: false,
        defaultValue: "starter",
        input: false,
      },
      stripeCustomerId: {
        type: "string",
        required: false,
        input: false,
      },
      stripeSubscriptionId: {
        type: "string",
        required: false,
        input: false,
      },
    },
    deleteUser: {
      enabled: true,
    },
  },
  databaseHooks: {
    user: {
      create: {
        async before(user) {
          const isSuperadmin = isConfiguredSuperadminEmail(user.email);
          return {
            data: {
              ...user,
              email: user.email.trim().toLowerCase(),
              role: isSuperadmin ? "superadmin" : "user",
              plan: isSuperadmin ? "team" : "starter",
            },
          };
        },
        async after(user) {
          try {
            await rawQuery(
              `INSERT INTO public.user_settings (user_id, data)
               VALUES ($1, $2::jsonb)
               ON CONFLICT (user_id) DO NOTHING`,
              [
                user.id,
                JSON.stringify({
                  profile: {
                    name: user.name || "",
                    email: user.email || "",
                    company: "",
                    headline: "",
                    location: "",
                    website: "",
                    bio: "",
                  },
                  appearance: { theme: "system" },
                  onboarding: { completed: false, focus: [] },
                  notifications: { deadlineReminders: true },
                }),
              ]
            );
          } catch {
            // Non-blocking if user_settings is not yet initialized
          }
        },
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14, // 14 days
    updateAge: 60 * 60 * 24, // refresh daily
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // 5 minutes signed cookie cache
    },
  },
  plugins: [
    twoFactor({
      issuer: "LaunchPath",
    }),
    nextCookies(), // Must remain last so Server Actions can set cookies
  ],
});
