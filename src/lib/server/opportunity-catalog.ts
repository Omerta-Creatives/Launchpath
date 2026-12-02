import {
  admissionData,
  type AdmissionSeedItem,
  type ExtraOpportunityLink,
  grantData,
  jobData,
  scholarshipData,
  type ScholarshipSeedItem,
} from "@/data/opportunities";
import { fetchRemotiveJobs } from "@/lib/providers/remotiveJobs";
import { fetchGrantsGovGrants } from "@/lib/providers/grantsGovGrants";
import { fetchCollegeScorecardAdmissions } from "@/lib/providers/collegeScorecardAdmissions";
import { isNeonConfigured, rawQuery } from "@/lib/server/neon-db";
import type { OpportunityType } from "@/lib/server/opportunities";

export type OpportunityDetail = {
  id: string;
  type: OpportunityType;
  title: string;
  subtitle: string;
  href: string;
  country?: string;
  deadline?: string;
  amount?: string;
  coverage?: string;
  level?: string;
  duration?: string;
  eligibility?: string;
  requirements?: string;
  fields?: string[];
  extraLinks?: ExtraOpportunityLink[];
  description?: string;
  source: string;
  meta: { label: string; value: string }[];
  bookmarkMeta: Record<string, string>;
};

type Grant = (typeof grantData)[number] & { sector?: string; description?: string; deadline?: string };
type Job = (typeof jobData)[number] & { source?: string };
type Admission = AdmissionSeedItem & { source?: string };

type CatalogDbRow = {
  id: string;
  opportunity_type: OpportunityType;
  title: string;
  subtitle: string;
  country: string;
  deadline: string | null;
  amount: string | null;
  coverage: string | null;
  level: string | null;
  duration: string | null;
  eligibility: string | null;
  requirements: string | null;
  description: string;
  link: string;
  fields: string[] | null;
  extra_links: ExtraOpportunityLink[] | null;
};

export async function loadScholarshipsFromNeonOrSeed(): Promise<ScholarshipSeedItem[]> {
  if (!isNeonConfigured()) return scholarshipData;
  try {
    const rows = await rawQuery<CatalogDbRow>(
      `SELECT * FROM public.opportunity_catalog
       WHERE opportunity_type = 'scholarship'
       ORDER BY COALESCE(NULLIF(deadline, 'Rolling'), '9999-12-31') ASC, title ASC`
    );
    if (rows.length === 0) return scholarshipData;
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      provider: r.subtitle,
      country: r.country,
      deadline: r.deadline || "Rolling",
      link: r.link,
      amount: r.amount || "",
      coverage:
        r.coverage === "Full Funding" || r.coverage === "Tuition Waiver"
          ? r.coverage
          : "Partial / Stipend",
      level: r.level || "Master's",
      duration: r.duration || undefined,
      eligibility: r.eligibility || undefined,
      requirements: r.requirements || undefined,
      fields: Array.isArray(r.fields) ? r.fields : [],
      extraLinks: Array.isArray(r.extra_links) ? r.extra_links : undefined,
      description: r.description || "",
    }));
  } catch {
    return scholarshipData;
  }
}

export async function loadAdmissionsFromNeonOrSeed(): Promise<AdmissionSeedItem[]> {
  if (!isNeonConfigured()) return admissionData;
  try {
    const rows = await rawQuery<CatalogDbRow>(
      `SELECT * FROM public.opportunity_catalog
       WHERE opportunity_type = 'admission'
       ORDER BY COALESCE(deadline, '9999-12-31') ASC, title ASC`
    );
    if (rows.length === 0) return admissionData;
    return rows.map((r) => ({
      id: r.id,
      name: r.title,
      university: r.subtitle || undefined,
      country: r.country,
      field: Array.isArray(r.fields) && r.fields[0] ? r.fields[0] : "Graduate Studies",
      website: r.link,
      funding: r.amount || undefined,
      deadline: r.deadline || undefined,
      requirements: r.requirements || undefined,
      description: r.description || undefined,
    }));
  } catch {
    return admissionData;
  }
}

function scholarshipDetail(item: ScholarshipSeedItem, source = "2027 Directory · Neon"): OpportunityDetail {
  return {
    id: item.id,
    type: "scholarship",
    title: item.title,
    subtitle: item.provider,
    href: item.link,
    country: item.country,
    deadline: item.deadline,
    amount: item.amount,
    coverage: item.coverage,
    level: item.level,
    duration: item.duration,
    eligibility: item.eligibility,
    requirements: item.requirements,
    fields: item.fields,
    extraLinks: item.extraLinks,
    description: item.description,
    source,
    meta: [
      { label: "Provider", value: item.provider },
      { label: "Country / Region", value: item.country },
      ...(item.coverage ? [{ label: "Coverage", value: item.coverage }] : []),
      ...(item.amount ? [{ label: "Funding Package", value: item.amount }] : []),
      ...(item.level ? [{ label: "Degree Level", value: item.level }] : []),
      ...(item.duration ? [{ label: "Duration", value: item.duration }] : []),
    ],
    bookmarkMeta: {
      provider: item.provider,
      country: item.country,
      amount: item.amount || "",
      deadline: item.deadline || "",
      href: item.link,
    },
  };
}

function grantDetail(item: Grant, source: string): OpportunityDetail {
  return {
    id: item.id,
    type: "grant",
    title: item.title,
    subtitle: item.organization,
    href: item.link,
    country: item.country,
    deadline: item.deadline,
    amount: item.amount,
    fields: item.sector ? [item.sector] : undefined,
    description: item.description,
    source,
    meta: [
      { label: "Organization", value: item.organization },
      { label: "Country", value: item.country },
      ...(item.amount ? [{ label: "Grant Amount", value: item.amount }] : []),
      ...(item.sector ? [{ label: "Sector", value: item.sector }] : []),
    ],
    bookmarkMeta: {
      organization: item.organization,
      amount: item.amount || "",
      country: item.country,
      deadline: item.deadline || "",
      href: item.link,
    },
  };
}

function jobDetail(item: Job): OpportunityDetail {
  return {
    id: item.id,
    type: "job",
    title: item.title,
    subtitle: item.company,
    href: item.link,
    country: item.location,
    source: item.source || "Curated",
    meta: [
      { label: "Company", value: item.company },
      { label: "Location", value: item.location },
      { label: "Role Type", value: item.type },
    ],
    bookmarkMeta: {
      company: item.company,
      location: item.location,
      type: item.type,
      href: item.link,
    },
  };
}

function admissionDetail(item: Admission, source: string): OpportunityDetail {
  return {
    id: item.id,
    type: "admission",
    title: item.name,
    subtitle: item.university || item.field,
    href: item.website,
    country: item.country,
    deadline: item.deadline,
    amount: item.funding,
    requirements: item.requirements,
    description: item.description,
    fields: [item.field],
    source,
    meta: [
      ...(item.university ? [{ label: "Institution", value: item.university }] : []),
      { label: "Country", value: item.country },
      { label: "Discipline", value: item.field },
      ...(item.funding ? [{ label: "Scholarship Track", value: item.funding }] : []),
    ],
    bookmarkMeta: {
      country: item.country,
      field: item.field,
      deadline: item.deadline || "",
      href: item.website,
    },
  };
}

export async function findOpportunity(type: OpportunityType, id: string): Promise<OpportunityDetail | null> {
  switch (type) {
    case "scholarship": {
      const list = await loadScholarshipsFromNeonOrSeed();
      const item = list.find((s) => s.id === id) || scholarshipData.find((s) => s.id === id);
      return item ? scholarshipDetail(item) : null;
    }
    case "grant": {
      const local = grantData.find((g) => g.id === id);
      if (local) return grantDetail(local, "Curated");
      if (id.startsWith("grants-")) {
        const live = (await fetchGrantsGovGrants()).find((g) => g.id === id);
        return live ? grantDetail(live as Grant, "Grants.gov") : null;
      }
      return null;
    }
    case "job": {
      const local = jobData.find((j) => j.id === id);
      if (local) return jobDetail(local);
      if (id.startsWith("remotive-")) {
        const live = (await fetchRemotiveJobs()).find((j) => j.id === id);
        return live ? jobDetail(live) : null;
      }
      return null;
    }
    case "admission": {
      const list = await loadAdmissionsFromNeonOrSeed();
      const local = list.find((a) => a.id === id) || admissionData.find((a) => a.id === id);
      if (local) return admissionDetail(local, "2027 Directory · Neon");
      if (id.startsWith("scorecard-")) {
        const live = (await fetchCollegeScorecardAdmissions()).find((a) => a.id === id);
        return live ? admissionDetail(live as Admission, "College Scorecard") : null;
      }
      return null;
    }
    default:
      return null;
  }
}
