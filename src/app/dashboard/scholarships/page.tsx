"use client";

import { useCallback, useMemo, useState } from "react";
import { GraduationCap, ListFilter, Loader2, RotateCcw, Search, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { OpportunityCard, OpportunityGridSkeleton } from "@/components/opportunities/OpportunityCard";
import { FilterSelect, facetOptions } from "@/components/opportunities/FilterSelect";
import { useOpportunitySearch } from "@/lib/hooks/useOpportunitySearch";
import { useOpportunityActions } from "@/lib/hooks/useOpportunityActions";
import { describeDeadline } from "@/lib/deadlines";
import { opportunityDetailHref } from "@/lib/opportunity-links";

interface Scholarship {
  id: string;
  title: string;
  provider: string;
  country: string;
  deadline?: string;
  amount?: string;
  coverage?: string;
  level?: string;
  duration?: string;
  eligibility?: string;
  fields?: string[];
  description?: string;
  link: string;
}

export default function ScholarshipsPage() {
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [coverage, setCoverage] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [level, setLevel] = useState("");
  const [hidePassed, setHidePassed] = useState(true);

  const buildUrl = useCallback(
    (params: Record<string, string>) => `/api/scholarships?query=${encodeURIComponent(params.query || "")}`,
    []
  );
  const { items, loading, error, search } = useOpportunitySearch<Scholarship>(buildUrl);
  const { isSaved, isApplied, isPending, toggleSave, applyToOpportunity } = useOpportunityActions();

  const countries = useMemo(() => facetOptions(items, (s) => s.country), [items]);
  const coverages = useMemo(() => facetOptions(items, (s) => s.coverage), [items]);
  const levels = useMemo(() => facetOptions(items, (s) => s.level), [items]);
  const disciplines = useMemo(() => {
    const set = new Set<string>();
    for (const s of items) {
      for (const f of s.fields ?? []) {
        if (f.trim()) set.add(f.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const normalizedQuery = query.trim().toLowerCase();

  const visible = useMemo(
    () =>
      items.filter((s) => {
        if (country && s.country !== country) return false;
        if (coverage && s.coverage !== coverage) return false;
        if (level && s.level !== level && s.level !== "All") return false;
        if (discipline && !(s.fields ?? []).includes(discipline)) return false;
        if (hidePassed && describeDeadline(s.deadline).passed) return false;
        if (normalizedQuery) {
          const haystack = [
            s.title,
            s.provider,
            s.country,
            s.amount,
            s.coverage,
            s.eligibility,
            s.description,
            ...(s.fields ?? []),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(normalizedQuery)) return false;
        }
        return true;
      }),
    [items, country, coverage, level, discipline, hidePassed, normalizedQuery]
  );

  const hiddenPassed = hidePassed ? items.filter((s) => describeDeadline(s.deadline).passed).length : 0;
  const fullFundedCount = useMemo(
    () => visible.filter((s) => s.coverage === "Full Funding").length,
    [visible]
  );

  const hasActiveFilters = Boolean(query.trim() || country || coverage || discipline || level);

  const handleSearch = () => search({ query: query.trim() });
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSearch();
  };

  const clearFilters = () => {
    setQuery("");
    setCountry("");
    setCoverage("");
    setDiscipline("");
    setLevel("");
    search({ query: "" });
  };

  return (
    <div className="space-y-8">
      <PageHeader
        icon={GraduationCap}
        title="2027 Global Scholarships"
        description="Verified 2027 Master's, Doctoral, and fellowship funding — Chevening, Gates Cambridge, Knight-Hennessy, Erasmus Mundus, DAAD EPOS, JJ/WBGSP, and more."
        action={
          !loading && items.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5 py-1">
                <Sparkles className="size-3 text-primary" />
                {visible.length} of {items.length} programmes
              </Badge>
              {fullFundedCount > 0 && (
                <Badge variant="success" className="py-1">
                  {fullFundedCount} Full Funding
                </Badge>
              )}
            </div>
          ) : null
        }
      />

      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative sm:max-w-lg sm:flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search scholarships"
              placeholder="Filter instantly by scholarship, university, country, or field..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              className="pl-10"
            />
          </div>
          <Button onClick={handleSearch} disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            Search
          </Button>
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="size-3.5" />
              Clear filters
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ListFilter className="size-4 text-muted-foreground" />
          <FilterSelect
            label="Coverage"
            value={coverage}
            onChange={setCoverage}
            options={coverages}
            allLabel="All coverage"
          />
          <FilterSelect
            label="Country"
            value={country}
            onChange={setCountry}
            options={countries}
            allLabel="All countries"
          />
          <FilterSelect
            label="Discipline"
            value={discipline}
            onChange={setDiscipline}
            options={disciplines}
            allLabel="All disciplines"
          />
          <FilterSelect
            label="Level"
            value={level}
            onChange={setLevel}
            options={levels}
            allLabel="All levels"
          />
          <div className="flex items-center gap-2 rounded-lg border border-border/75 bg-card/60 px-3 py-1.5">
            <Switch
              id="hide-passed-deadlines"
              checked={hidePassed}
              onCheckedChange={setHidePassed}
            />
            <Label
              htmlFor="hide-passed-deadlines"
              className="cursor-pointer text-xs font-normal text-muted-foreground"
            >
              Hide passed deadlines
              {hiddenPassed > 0 && (
                <span className="ml-1 font-mono text-[11px] text-muted-foreground/75">
                  ({hiddenPassed} hidden)
                </span>
              )}
            </Label>
          </div>
        </div>
      </div>

      {loading ? (
        <OpportunityGridSkeleton />
      ) : error ? (
        <EmptyState icon={GraduationCap} title="Couldn't load scholarships" description={error} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No scholarships match"
          description={
            hiddenPassed > 0 && !hasActiveFilters
              ? "Every match has a passed deadline. Toggle off the filter to see them; most reopen annually."
              : "Try broadening your search, coverage, country, or discipline filters."
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                <RotateCcw className="size-4" />
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((sch, i) => (
            <OpportunityCard
              key={sch.id}
              index={i}
              title={sch.title}
              href={sch.link}
              linkLabel="Apply / Portal"
              detailHref={opportunityDetailHref("scholarship", sch.id)}
              deadline={sch.deadline}
              badge={sch.coverage}
              meta={[
                { label: "Provider", value: sch.provider },
                { label: "Country", value: sch.country },
                ...(sch.amount ? [{ label: "Funding", value: sch.amount }] : []),
                ...(sch.level ? [{ label: "Level", value: sch.level }] : []),
              ]}
              saved={isSaved(sch.id, "scholarship")}
              applied={isApplied(sch.id, "scholarship")}
              pending={isPending(sch.id, "scholarship")}
              onToggleSave={() =>
                toggleSave({
                  opportunityId: sch.id,
                  opportunityType: "scholarship",
                  title: sch.title,
                  meta: {
                    provider: sch.provider,
                    country: sch.country,
                    amount: sch.amount || "",
                    deadline: sch.deadline || "",
                    href: sch.link,
                  },
                })
              }
              onApply={() =>
                applyToOpportunity({
                  opportunityId: sch.id,
                  opportunityType: "scholarship",
                  title: sch.title,
                  deadline: sch.deadline,
                  url: sch.link,
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
