import {
  apiSuccess,
  applyPreAuthRateLimit,
  applyRateLimit,
  mergeHeaders,
  requireApiUser,
} from "@/lib/server/api";
import { grantData, jobData } from "@/data/opportunities";
import {
  loadAdmissionsFromNeonOrSeed,
  loadScholarshipsFromNeonOrSeed,
} from "@/lib/server/opportunity-catalog";
import { opportunityDetailHref } from "@/lib/opportunity-links";

export type SearchResultItem = {
  id: string;
  title: string;
  subtitle: string;
  category:
    | "Application"
    | "Resume"
    | "Essay"
    | "Cover Letter"
    | "Interview"
    | "Recommender"
    | "Scholarship"
    | "Admission"
    | "Grant"
    | "Job";
  href: string;
  badge?: string;
};

export async function GET(req: Request) {
  const preAuth = applyPreAuthRateLimit(req, "search:get");
  if (!preAuth.ok) return preAuth.response;

  const { db, user, errorResponse } = await requireApiUser();
  if (errorResponse || !user) return errorResponse;

  const rateLimit = applyRateLimit({
    request: req,
    route: "search:get",
    userId: user.id,
    limit: 120,
    windowMs: 60 * 1000,
  });
  if (!rateLimit.ok) return rateLimit.response;

  const { searchParams } = new URL(req.url);
  const rawQuery = (searchParams.get("q") || "").trim().slice(0, 100);
  const q = rawQuery.toLowerCase();

  if (!q) {
    return apiSuccess(
      { workspace: [] as SearchResultItem[], opportunities: [] as SearchResultItem[] },
      { status: 200, headers: mergeHeaders(rateLimit.headers) }
    );
  }

  const pattern = `%${rawQuery.replace(/[%_\\]/g, "\\$&")}%`;

  const [appsRes, resumesRes, essaysRes, lettersRes, interviewsRes, recsRes, scholarships, admissions] =
    await Promise.all([
      db
        .from("applications")
        .select("id, program, status, opportunity_type")
        .eq("user_id", user.id)
        .ilike("program", pattern)
        .limit(5),
      db
        .from("resumes")
        .select("id, title, updated_at")
        .eq("user_id", user.id)
        .ilike("title", pattern)
        .limit(4),
      db
        .from("essays")
        .select("id, title, status")
        .eq("user_id", user.id)
        .ilike("title", pattern)
        .limit(4),
      db
        .from("cover_letters")
        .select("id, position, company")
        .eq("user_id", user.id)
        .ilike("position", pattern)
        .limit(4),
      db
        .from("interviews")
        .select("id, candidate, position, status")
        .eq("user_id", user.id)
        .ilike("candidate", pattern)
        .limit(4),
      db
        .from("recommenders")
        .select("id, name, organization, status")
        .eq("user_id", user.id)
        .ilike("name", pattern)
        .limit(3),
      loadScholarshipsFromNeonOrSeed(),
      loadAdmissionsFromNeonOrSeed(),
    ]);

  const workspace: SearchResultItem[] = [];

  for (const app of (appsRes.data || []) as Array<{
    id: string;
    program: string;
    status: string;
    opportunity_type: string | null;
  }>) {
    workspace.push({
      id: `app-${app.id}`,
      title: app.program,
      subtitle: app.opportunity_type ? `Tracked ${app.opportunity_type}` : "Application pipeline",
      category: "Application",
      href: `/dashboard/applications?q=${encodeURIComponent(app.program)}`,
      badge: app.status,
    });
  }

  for (const r of (resumesRes.data || []) as Array<{ id: string; title: string }>) {
    workspace.push({
      id: `res-${r.id}`,
      title: r.title,
      subtitle: "Resume Builder",
      category: "Resume",
      href: `/dashboard/resume/${r.id}`,
    });
  }

  for (const e of (essaysRes.data || []) as Array<{ id: string; title: string; status: string }>) {
    workspace.push({
      id: `essay-${e.id}`,
      title: e.title,
      subtitle: "Essays & Statements",
      category: "Essay",
      href: `/dashboard/essays/${e.id}`,
      badge: e.status,
    });
  }

  for (const l of (lettersRes.data || []) as Array<{
    id: string;
    position: string;
    company: string | null;
  }>) {
    workspace.push({
      id: `cl-${l.id}`,
      title: l.company ? `${l.position} @ ${l.company}` : l.position,
      subtitle: "Cover Letter Studio",
      category: "Cover Letter",
      href: `/dashboard/cover-letter/${l.id}`,
    });
  }

  for (const iv of (interviewsRes.data || []) as Array<{
    id: string;
    candidate: string;
    position: string;
    status: string;
  }>) {
    workspace.push({
      id: `int-${iv.id}`,
      title: `${iv.position} — ${iv.candidate}`,
      subtitle: "Interview Prep",
      category: "Interview",
      href: "/dashboard/interview-prep",
      badge: iv.status,
    });
  }

  for (const rec of (recsRes.data || []) as Array<{
    id: string;
    name: string;
    organization: string;
    status: string;
  }>) {
    workspace.push({
      id: `rec-${rec.id}`,
      title: rec.name,
      subtitle: rec.organization || "Recommender",
      category: "Recommender",
      href: "/dashboard/recommenders",
      badge: rec.status,
    });
  }

  const opportunities: SearchResultItem[] = [];

  for (const s of scholarships) {
    const hay = `${s.title} ${s.provider} ${s.country} ${(s.fields || []).join(" ")}`.toLowerCase();
    if (hay.includes(q)) {
      opportunities.push({
        id: `sch-${s.id}`,
        title: s.title,
        subtitle: `${s.provider} · ${s.country}`,
        category: "Scholarship",
        href: opportunityDetailHref("scholarship", s.id),
        badge: s.coverage,
      });
      if (opportunities.length >= 6) break;
    }
  }

  for (const a of admissions) {
    if (opportunities.length >= 9) break;
    const hay = `${a.name} ${a.university || ""} ${a.country} ${a.field}`.toLowerCase();
    if (hay.includes(q)) {
      opportunities.push({
        id: `adm-${a.id}`,
        title: a.name,
        subtitle: `${a.university || a.field} · ${a.country}`,
        category: "Admission",
        href: opportunityDetailHref("admission", a.id),
      });
    }
  }

  for (const g of grantData) {
    if (opportunities.length >= 11) break;
    const hay = `${g.title} ${g.organization} ${g.country}`.toLowerCase();
    if (hay.includes(q)) {
      opportunities.push({
        id: `grant-${g.id}`,
        title: g.title,
        subtitle: `${g.organization} · ${g.country}`,
        category: "Grant",
        href: opportunityDetailHref("grant", g.id),
        badge: g.amount,
      });
    }
  }

  for (const j of jobData) {
    if (opportunities.length >= 13) break;
    const hay = `${j.title} ${j.company} ${j.location}`.toLowerCase();
    if (hay.includes(q)) {
      opportunities.push({
        id: `job-${j.id}`,
        title: j.title,
        subtitle: `${j.company} · ${j.location}`,
        category: "Job",
        href: opportunityDetailHref("job", j.id),
        badge: j.type,
      });
    }
  }

  return apiSuccess(
    { workspace, opportunities },
    { status: 200, headers: mergeHeaders(rateLimit.headers) }
  );
}
