import type { ScholarshipSeedItem } from "@/data/opportunities";
import { getCache, setCache } from "@/lib/cache";
import { apiSuccess, applyRateLimit, mergeHeaders, normalizeQuery } from "@/lib/server/api";
import { loadScholarshipsFromNeonOrSeed } from "@/lib/server/opportunity-catalog";

const CACHE_KEY_PREFIX = "scholarships:v2";
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function GET(req: Request) {
  const rateLimit = applyRateLimit({
    request: req,
    route: "scholarships:get",
    limit: 180,
    windowMs: 60 * 1000,
  });
  if (!rateLimit.ok) return rateLimit.response;

  const { searchParams } = new URL(req.url);
  const query = normalizeQuery(searchParams.get("query"), 80);
  const cacheKey = `${CACHE_KEY_PREFIX}:${query}`;

  const cached = getCache<ScholarshipSeedItem[]>(cacheKey);
  if (cached) {
    return apiSuccess(
      cached,
      { status: 200, headers: mergeHeaders(rateLimit.headers) },
      { cached: true, total: cached.length }
    );
  }

  const allScholarships = await loadScholarshipsFromNeonOrSeed();
  const matches = (value: string | undefined) => value?.toLowerCase().includes(query);

  const results =
    query.length === 0
      ? allScholarships
      : allScholarships.filter(
          (item) =>
            matches(item.title) ||
            matches(item.provider) ||
            matches(item.country) ||
            matches(item.amount) ||
            matches(item.coverage) ||
            matches(item.description) ||
            item.fields?.some((f) => matches(f))
        );

  setCache(cacheKey, results, CACHE_TTL_MS);
  return apiSuccess(
    results,
    { status: 200, headers: mergeHeaders(rateLimit.headers) },
    { cached: false, total: results.length }
  );
}
