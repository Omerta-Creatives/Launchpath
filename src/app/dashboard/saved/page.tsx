"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bookmark, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { OpportunityCard, OpportunityGridSkeleton } from "@/components/opportunities/OpportunityCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOpportunityActions } from "@/lib/hooks/useOpportunityActions";
import type { OpportunityType, SavedOpportunityRow } from "@/lib/types";
import { opportunityDetailHref } from "@/lib/opportunity-links";

const FILTERS: { value: OpportunityType | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "scholarship", label: "Scholarships" },
  { value: "grant", label: "Grants" },
  { value: "job", label: "Jobs" },
  { value: "admission", label: "Admissions" },
];

const LINK_LABEL: Record<OpportunityType, string> = {
  scholarship: "Apply / Portal",
  grant: "View details",
  job: "View job",
  admission: "Visit website",
};

function metaRowsFor(row: SavedOpportunityRow) {
  const m = row.meta || {};
  switch (row.opportunity_type) {
    case "job":
      return [
        { label: "Company", value: m.company || "—" },
        { label: "Location", value: m.location || "—" },
        { label: "Type", value: m.type || "—" },
      ];
    case "scholarship":
      return [
        { label: "Provider", value: m.provider || "—" },
        { label: "Country", value: m.country || "—" },
        ...(m.amount ? [{ label: "Funding", value: m.amount }] : []),
      ];
    case "grant":
      return [
        { label: "Organization", value: m.organization || "—" },
        ...(m.amount ? [{ label: "Amount", value: m.amount }] : []),
        { label: "Country", value: m.country || "—" },
      ];
    case "admission":
      return [
        { label: "Country", value: m.country || "—" },
        { label: "Field", value: m.field || "—" },
      ];
    default:
      return [];
  }
}

export default function SavedOpportunitiesPage() {
  const [rows, setRows] = useState<SavedOpportunityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<OpportunityType | "all">("all");
  const [query, setQuery] = useState("");
  const { isApplied, isPending, applyToOpportunity, toggleSave } = useOpportunityActions();

  const fetchSaved = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/bookmarks?limit=100", { cache: "no-store" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || "Failed to load saved opportunities");
      setRows(Array.isArray(payload?.data) ? payload.data : []);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Unable to load saved opportunities");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSaved();
  }, [fetchSaved]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: rows.length };
    for (const r of rows) {
      map[r.opportunity_type] = (map[r.opportunity_type] || 0) + 1;
    }
    return map;
  }, [rows]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && row.opportunity_type !== filter) return false;
      if (q) {
        const metaText = Object.values(row.meta || {}).join(" ");
        if (!`${row.title} ${metaText}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [rows, filter, query]);

  const handleUnsave = async (row: SavedOpportunityRow) => {
    await toggleSave({
      opportunityId: row.opportunity_id,
      opportunityType: row.opportunity_type,
      title: row.title,
    });
    setRows((prev) => prev.filter((r) => r.id !== row.id));
  };

  return (
    <div className="space-y-8">
      <PageHeader
        icon={Bookmark}
        title="Saved Opportunities"
        description="Scholarships, grants, jobs, and graduate admissions you've bookmarked to revisit or apply to."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as OpportunityType | "all")}
          className="w-full"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <TabsList className="flex-wrap">
              {FILTERS.map((f) => (
                <TabsTrigger key={f.value} value={f.value}>
                  {f.label}
                  {counts[f.value] ? (
                    <span className="ml-1.5 font-mono text-[11px] opacity-75">
                      {counts[f.value]}
                    </span>
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>

            {rows.length > 0 && (
              <div className="relative sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  aria-label="Filter saved opportunities"
                  placeholder="Filter saved items..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            )}
          </div>

          <TabsContent value={filter} className="mt-6">
            {loading ? (
              <OpportunityGridSkeleton />
            ) : error ? (
              <EmptyState icon={Bookmark} title="Couldn't load saved opportunities" description={error} />
            ) : visibleRows.length === 0 ? (
              <EmptyState
                icon={Bookmark}
                title={query.trim() ? "No matching bookmarks" : "Nothing saved yet"}
                description={
                  query.trim()
                    ? "Try clearing your search filter or switching tabs."
                    : "Tap the bookmark icon on any opportunity card to save it here."
                }
                tips={
                  query.trim()
                    ? undefined
                    : [
                        "Saved opportunities stay here until you apply or remove them.",
                        "You can apply straight from a saved card — no need to leave this page.",
                      ]
                }
              />
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {visibleRows.map((row, i) => (
                  <OpportunityCard
                    key={row.id}
                    index={i}
                    title={row.title}
                    href={row.meta?.href || undefined}
                    linkLabel={LINK_LABEL[row.opportunity_type]}
                    detailHref={opportunityDetailHref(row.opportunity_type, row.opportunity_id)}
                    deadline={row.meta?.deadline}
                    meta={metaRowsFor(row)}
                    saved
                    applied={isApplied(row.opportunity_id, row.opportunity_type)}
                    pending={isPending(row.opportunity_id, row.opportunity_type)}
                    onToggleSave={() => handleUnsave(row)}
                    onApply={() =>
                      applyToOpportunity({
                        opportunityId: row.opportunity_id,
                        opportunityType: row.opportunity_type,
                        title: row.title,
                        deadline: row.meta?.deadline,
                        url: row.meta?.href,
                      })
                    }
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
