import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import pg from "pg";
import ts from "typescript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function loadEnvLocal() {
  const envPath = path.join(rootDir, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function loadOpportunitiesSeed() {
  const tsPath = path.join(rootDir, "src/data/opportunities.ts");
  const source = fs.readFileSync(tsPath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  vm.runInNewContext(transpiled, {
    exports: exportsObj,
    module: moduleObj,
  });
  return moduleObj.exports;
}

async function main() {
  loadEnvLocal();
  const databaseUrl =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    "";

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set in environment or .env.local");
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    const migrations = [
      "0002_workspace_upgrades.sql",
      "0003_better_auth.sql",
      "0004_opportunity_catalog.sql",
    ];

    for (const file of migrations) {
      const sql = fs.readFileSync(path.join(__dirname, "migrations", file), "utf8");
      console.log(`Applying migration: ${file}...`);
      await client.query(sql);
    }

    const { scholarshipData, admissionData, grantData, jobData } = loadOpportunitiesSeed();

    const rows = [
      ...scholarshipData.map((s) => ({
        id: s.id,
        opportunity_type: "scholarship",
        title: s.title,
        subtitle: s.provider,
        country: s.country,
        deadline: s.deadline || null,
        amount: s.amount || null,
        coverage: s.coverage || null,
        level: s.level || null,
        duration: s.duration || null,
        eligibility: s.eligibility || null,
        requirements: s.requirements || null,
        description: s.description || "",
        link: s.link || "",
        fields: JSON.stringify(s.fields || []),
        extra_links: JSON.stringify(s.extraLinks || []),
      })),
      ...admissionData.map((a) => ({
        id: a.id,
        opportunity_type: "admission",
        title: a.name,
        subtitle: a.university || a.field,
        country: a.country,
        deadline: a.deadline || null,
        amount: a.funding || null,
        coverage: a.funding ? "Scholarship Track" : null,
        level: "Master's / Graduate",
        duration: null,
        eligibility: null,
        requirements: a.requirements || null,
        description: a.description || "",
        link: a.website || "",
        fields: JSON.stringify(a.field ? [a.field] : []),
        extra_links: JSON.stringify([]),
      })),
      ...grantData.map((g) => ({
        id: g.id,
        opportunity_type: "grant",
        title: g.title,
        subtitle: g.organization,
        country: g.country,
        deadline: g.deadline || null,
        amount: g.amount || null,
        coverage: null,
        level: null,
        duration: null,
        eligibility: null,
        requirements: null,
        description: g.description || "",
        link: g.link || "",
        fields: JSON.stringify(g.sector ? [g.sector] : []),
        extra_links: JSON.stringify([]),
      })),
      ...jobData.map((j) => ({
        id: j.id,
        opportunity_type: "job",
        title: j.title,
        subtitle: j.company,
        country: j.location,
        deadline: null,
        amount: null,
        coverage: j.type || null,
        level: null,
        duration: null,
        eligibility: null,
        requirements: null,
        description: "",
        link: j.link || "",
        fields: JSON.stringify([]),
        extra_links: JSON.stringify([]),
      })),
    ];

    console.log(`Seeding ${rows.length} curated opportunities into public.opportunity_catalog...`);
    for (const r of rows) {
      await client.query(
        `INSERT INTO public.opportunity_catalog (
          id, opportunity_type, title, subtitle, country, deadline, amount,
          coverage, level, duration, eligibility, requirements, description,
          link, fields, extra_links, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13,
          $14, $15::jsonb, $16::jsonb, now()
        )
        ON CONFLICT (id) DO UPDATE SET
          opportunity_type = EXCLUDED.opportunity_type,
          title = EXCLUDED.title,
          subtitle = EXCLUDED.subtitle,
          country = EXCLUDED.country,
          deadline = EXCLUDED.deadline,
          amount = EXCLUDED.amount,
          coverage = EXCLUDED.coverage,
          level = EXCLUDED.level,
          duration = EXCLUDED.duration,
          eligibility = EXCLUDED.eligibility,
          requirements = EXCLUDED.requirements,
          description = EXCLUDED.description,
          link = EXCLUDED.link,
          fields = EXCLUDED.fields,
          extra_links = EXCLUDED.extra_links,
          updated_at = now()`,
        [
          r.id,
          r.opportunity_type,
          r.title,
          r.subtitle,
          r.country,
          r.deadline,
          r.amount,
          r.coverage,
          r.level,
          r.duration,
          r.eligibility,
          r.requirements,
          r.description,
          r.link,
          r.fields,
          r.extra_links,
        ]
      );
    }

    const userSummary = await client.query(
      `SELECT id, email, role, plan FROM public."user" ORDER BY "createdAt" ASC`
    );
    const appCount = await client.query(
      `SELECT COUNT(*)::int AS total FROM public.applications`
    );
    const catalogCounts = await client.query(
      `SELECT opportunity_type, COUNT(*)::int AS total
       FROM public.opportunity_catalog
       GROUP BY opportunity_type
       ORDER BY opportunity_type`
    );

    console.log("Better Auth users:", userSummary.rows);
    console.log("Applications preserved:", appCount.rows[0]?.total ?? 0);
    console.log("Opportunity catalog counts:", catalogCounts.rows);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Neon sync failed:", err.message);
  process.exit(1);
});
