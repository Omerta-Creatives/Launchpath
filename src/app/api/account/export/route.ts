import { apiError, apiSuccess, applyPreAuthRateLimit, applyRateLimit, requireApiUser } from "@/lib/server/api";

export async function GET(req: Request) {
  const preAuth = applyPreAuthRateLimit(req, "account:export");
  if (!preAuth.ok) return preAuth.response;

  const { db, user, errorResponse } = await requireApiUser();
  if (errorResponse || !user) return errorResponse;

  const rateLimit = applyRateLimit({
    request: req,
    route: "account:export",
    limit: 10,
    windowMs: 60 * 60 * 1000,
    userId: user.id,
  });
  if (!rateLimit.ok) return rateLimit.response;

  try {
    const [
      settingsRes,
      resumesRes,
      coverLettersRes,
      applicationsRes,
      interviewsRes,
      essaysRes,
      recommendersRes,
      bookmarksRes,
    ] = await Promise.all([
      db.from("user_settings").select("*").eq("user_id", user.id).maybeSingle(),
      db.from("resumes").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }),
      db.from("cover_letters").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      db.from("applications").select("*").eq("user_id", user.id).order("date", { ascending: false }),
      db.from("interviews").select("*").eq("user_id", user.id).order("date", { ascending: false }),
      db.from("essays").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }),
      db.from("recommenders").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      db.from("saved_opportunities").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);

    return apiSuccess(
      {
        exportedAt: new Date().toISOString(),
        account: {
          id: user.id,
          email: user.email,
          role: user.role,
          created_at: user.created_at,
          user_metadata: user.user_metadata,
        },
        settings: settingsRes.data || null,
        resumes: resumesRes.data || [],
        coverLetters: coverLettersRes.data || [],
        applications: applicationsRes.data || [],
        interviews: interviewsRes.data || [],
        essays: essaysRes.data || [],
        recommenders: recommendersRes.data || [],
        savedOpportunities: bookmarksRes.data || [],
      },
      { status: 200, headers: rateLimit.headers }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to export workspace data";
    return apiError(message, { status: 500, headers: rateLimit.headers });
  }
}
