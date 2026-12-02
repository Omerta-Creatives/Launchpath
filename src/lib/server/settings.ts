export const SETTINGS_COOKIE_KEY = "launchpath_settings";
export const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export type OnboardingFocus = "scholarship" | "grant" | "job" | "admission";

export type Settings = {
  profile: {
    name?: string;
    email?: string;
    company?: string;
    headline?: string;
    location?: string;
    website?: string;
    bio?: string;
  };
  appearance: {
    theme?: "light" | "dark" | "system";
  };
  onboarding: {
    completed?: boolean;
    focus?: OnboardingFocus[];
    tourCompletedAt?: string;
  };
  notifications: {
    /** Daily email when an open application is 7/3/1/0 days from its deadline. Defaults on. */
    deadlineReminders?: boolean;
  };
};

export const DEFAULT_SETTINGS: Settings = {
  profile: {
    name: "",
    email: "",
    company: "",
    headline: "",
    location: "",
    website: "",
    bio: "",
  },
  appearance: { theme: "system" },
  onboarding: { completed: false, focus: [] },
  notifications: { deadlineReminders: true },
};

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

const VALID_THEMES = new Set(["light", "dark", "system"]);
const VALID_FOCUS = new Set<OnboardingFocus>(["scholarship", "grant", "job", "admission"]);

function normalizeText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

export function deepMerge<T extends Record<string, unknown>>(base: T, patch: DeepPartial<T>): T {
  const output: Record<string, unknown> = { ...base };

  for (const key of Object.keys(patch) as (keyof T)[]) {
    const value = patch[key];

    if (value && typeof value === "object" && !Array.isArray(value)) {
      const nestedBase = (base as Record<string, unknown>)[key as string] as Record<string, unknown> | undefined;
      output[key as string] = deepMerge(nestedBase || {}, value as Record<string, unknown>);
      continue;
    }

    if (value !== undefined) {
      output[key as string] = value as unknown;
    }
  }

  return output as T;
}

/**
 * Normalizes stored JSONB settings into the clean Settings contract,
 * migrating legacy `profile.fullName` into `profile.name` if present.
 */
export function normalizeStoredSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== "object") return structuredClone(DEFAULT_SETTINGS);
  const record = raw as Record<string, unknown>;
  const rawProfile =
    record.profile && typeof record.profile === "object"
      ? (record.profile as Record<string, unknown>)
      : {};

  const legacyFullName = typeof rawProfile.fullName === "string" ? rawProfile.fullName.trim() : "";
  const primaryName = typeof rawProfile.name === "string" ? rawProfile.name.trim() : "";

  const sanitized = sanitizeSettingsPatch({
    ...record,
    profile: {
      ...rawProfile,
      name: primaryName || legacyFullName,
    },
  });

  return deepMerge(DEFAULT_SETTINGS, sanitized || {});
}

export function sanitizeSettingsPatch(input: unknown): DeepPartial<Settings> | null {
  if (!input || typeof input !== "object") return null;
  const patch = input as Record<string, unknown>;

  const sanitized: DeepPartial<Settings> = {};

  const profile = patch.profile;
  if (profile && typeof profile === "object") {
    const profileRecord = profile as Record<string, unknown>;
    const profilePatch: Settings["profile"] = {};
    if ("name" in profileRecord) profilePatch.name = normalizeText(profileRecord.name, 120);
    else if ("fullName" in profileRecord) profilePatch.name = normalizeText(profileRecord.fullName, 120);
    if ("email" in profileRecord) profilePatch.email = normalizeText(profileRecord.email, 160);
    if ("company" in profileRecord) profilePatch.company = normalizeText(profileRecord.company, 120);
    if ("headline" in profileRecord) profilePatch.headline = normalizeText(profileRecord.headline, 140);
    if ("location" in profileRecord) profilePatch.location = normalizeText(profileRecord.location, 120);
    if ("website" in profileRecord) profilePatch.website = normalizeText(profileRecord.website, 240);
    if ("bio" in profileRecord) profilePatch.bio = normalizeText(profileRecord.bio, 600);
    if (Object.keys(profilePatch).length > 0) sanitized.profile = profilePatch;
  }

  const appearance = patch.appearance;
  if (appearance && typeof appearance === "object") {
    const appearanceRecord = appearance as Record<string, unknown>;
    const theme =
      typeof appearanceRecord.theme === "string" && VALID_THEMES.has(appearanceRecord.theme)
        ? (appearanceRecord.theme as Settings["appearance"]["theme"])
        : undefined;
    if (theme) sanitized.appearance = { theme };
  }

  const onboarding = patch.onboarding;
  if (onboarding && typeof onboarding === "object") {
    const onboardingRecord = onboarding as Record<string, unknown>;
    const onboardingPatch: Settings["onboarding"] = {};

    if ("completed" in onboardingRecord) {
      onboardingPatch.completed = Boolean(onboardingRecord.completed);
    }

    if ("focus" in onboardingRecord && Array.isArray(onboardingRecord.focus)) {
      onboardingPatch.focus = Array.from(
        new Set(
          onboardingRecord.focus.filter(
            (value): value is OnboardingFocus =>
              typeof value === "string" && VALID_FOCUS.has(value as OnboardingFocus)
          )
        )
      ).slice(0, 4);
    }

    if ("tourCompletedAt" in onboardingRecord) {
      onboardingPatch.tourCompletedAt = normalizeText(onboardingRecord.tourCompletedAt, 40) || undefined;
    }

    if (Object.keys(onboardingPatch).length > 0) sanitized.onboarding = onboardingPatch;
  }

  const notifications = patch.notifications;
  if (notifications && typeof notifications === "object") {
    const notificationsRecord = notifications as Record<string, unknown>;
    const notificationsPatch: Settings["notifications"] = {};
    if ("deadlineReminders" in notificationsRecord) {
      notificationsPatch.deadlineReminders = Boolean(notificationsRecord.deadlineReminders);
    }
    if (Object.keys(notificationsPatch).length > 0) sanitized.notifications = notificationsPatch;
  }

  return sanitized;
}

export function isLikelyMissingTable(error: unknown) {
  if (!error || typeof error !== "object") return false;

  const code = "code" in error ? (error.code as string | undefined) : undefined;
  if (code === "42P01") return true;

  const message = "message" in error ? String(error.message || "") : "";
  return message.toLowerCase().includes("relation") && message.toLowerCase().includes("does not exist");
}
