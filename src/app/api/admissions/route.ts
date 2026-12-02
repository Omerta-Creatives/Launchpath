import { fetchCollegeScorecardAdmissions } from "@/lib/providers/collegeScorecardAdmissions";
import { getCache, setCache } from "@/lib/cache";
import { apiSuccess, applyRateLimit, mergeHeaders, normalizeQuery } from "@/lib/server/api";
import { loadAdmissionsFromNeonOrSeed } from "@/lib/server/opportunity-catalog";

const CACHE_KEY_PREFIX = "admissions:query:v2";

export async function GET(req: Request) {
  const rateLimit = applyRateLimit({
    request: req,
    route: "admissions:get",
    limit: 180,
    windowMs: 60 * 1000,
  });
  if (!rateLimit.ok) return rateLimit.response;

  const { searchParams } = new URL(req.url);
  const query = normalizeQuery(searchParams.get("query"), 100);
  const country = normalizeQuery(searchParams.get("country"), 80);
  const field = normalizeQuery(searchParams.get("field"), 80);
  const cacheKey = `${CACHE_KEY_PREFIX}:${query}:${country}:${field}`;

  const cached = getCache<Array<Record<string, unknown>>>(cacheKey);
  if (cached) {
    return apiSuccess(
      cached,
      { status: 200, headers: mergeHeaders(rateLimit.headers) },
      { cached: true, total: cached.length }
    );
  }

  const curatedAdmissions = await loadAdmissionsFromNeonOrSeed();

  // Scorecard only covers U.S. institutions, so only pull it in when the
  // country filter doesn't exclude the U.S. (empty filter included).
  const includesUS =
    country.length === 0 || "united states".includes(country) || country.includes("us");
  const externalAdmissions = includesUS ? await fetchCollegeScorecardAdmissions() : [];

  // Place curated 2027 funded graduate admissions first, followed by live institutional feeds.
  const allAdmissions = [...curatedAdmissions, ...externalAdmissions];

  const matchesCountry = (value: string | undefined) =>
    country.length === 0 || value?.toLowerCase().includes(country);
  const matchesField = (value: string | undefined) =>
    field.length === 0 || value?.toLowerCase().includes(field);
  const matchesQuery = (item: {
    name?: string;
    university?: string;
    country?: string;
    field?: string;
    funding?: string;
    description?: string;
  }) => {
    if (!query) return true;
    return [item.name, item.university, item.country, item.field, item.funding, item.description]
      .filter(Boolean)
      .some((v) => v!.toLowerCase().includes(query));
  };

  const filtered = allAdmissions.filter(
    (item) => matchesCountry(item.country) && matchesField(item.field) && matchesQuery(item)
  );

  setCache(cacheKey, filtered);
  return apiSuccess(
    filtered,
    { status: 200, headers: mergeHeaders(rateLimit.headers) },
    { cached: false, total: filtered.length, live: externalAdmissions.length > 0 }
  );
}
