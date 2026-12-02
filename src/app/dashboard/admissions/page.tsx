"use client";

import { useCallback, useMemo, useState } from "react";
import { ListFilter, Loader2, RotateCcw, Search, Sparkles, Users } from "lucide-react";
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
import { opportunityDetailHref } from "@/lib/opportunity-links";

interface Admission {
  id: string;
  name: string;
  university?: string;
  country: string;
  field: string;
  funding?: string;
  deadline?: string;
  description?: string;
  website: string;
}

const PAGE_SIZE = 24;

export default function AdmissionsPage() {
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [field, setField] = useState("");
  const [fundedOnly, setFundedOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const buildUrl = useCallback(
    (params: Record<string, string>) =>
      `/api/admissions?query=${encodeURIComponent(params.query || "")}&country=${encodeURIComponent(params.country || "")}&field=${encodeURIComponent(params.field || "")}`,
    []
  );
  const { items, loading, error, search } = useOpportunitySearch<Admission>(buildUrl);
  const { isSaved, isApplied, isPending, toggleSave, applyToOpportunity } = useOpportunityActions();

  const countries = useMemo(() => facetOptions(items, (u) => u.country), [items]);
  const fields = useMemo(() => facetOptions(items, (u) => u.field), [items]);

  const normalizedQuery = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      items.filter((u) => {
        if (country && u.country !== country) return false;
        if (field && u.field !== field) return false;
        if (fundedOnly && !u.funding) return false;
        if (normalizedQuery) {
          const haystack = [u.name, u.university, u.country, u.field, u.funding, u.description]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(normalizedQuery)) return false;
        }
        return true;
      }),
    [items, country, field, fundedOnly, normalizedQuery]
  );

  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const fundedCount = useMemo(() => items.filter((u) => Boolean(u.funding)).length, [items]);
  const hasActiveFilters = Boolean(query.trim() || country || field || fundedOnly);

  const handleSearch = () => {
    setVisibleCount(PAGE_SIZE);
    search({ query: query.trim(), country, field });
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSearch();
  };

  const clearFilters = () => {
    setQuery("");
    setCountry("");
    setField("");
    setFundedOnly(false);
    setVisibleCount(PAGE_SIZE);
    search({ query: "", country: "", field: "" });
  };

  return (
    <div className="space-y-8">
      <PageHeader
        icon={Users}
        title="Graduate Admissions Finder"
        description="2027 funded graduate admissions, JJ/WBGSP partner degrees, and international university programmes."
        action={
          !loading && items.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5 py-1">
                <Sparkles className="size-3 text-primary" />
                {filtered.length} programmes
              </Badge>
              {fundedCount > 0 && (
                <Badge variant="success" className="py-1">
                  {fundedCount} scholarship-eligible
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
              type="search"
              aria-label="Search graduate admissions"
              placeholder="Search by programme, university, country, or funding track..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              autoComplete="off"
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
            label="Country"
            value={country}
            onChange={(val) => {
              setCountry(val);
              setVisibleCount(PAGE_SIZE);
            }}
            options={countries}
            allLabel="All countries"
          />
          <FilterSelect
            label="Field of study"
            value={field}
            onChange={(val) => {
              setField(val);
              setVisibleCount(PAGE_SIZE);
            }}
            options={fields}
            allLabel="All fields"
          />
          <div className="flex items-center gap-2 rounded-lg border border-border/75 bg-card/60 px-3 py-1.5">
            <Switch
              id="funded-admissions-only"
              checked={fundedOnly}
              onCheckedChange={(checked) => {
                setFundedOnly(checked);
                setVisibleCount(PAGE_SIZE);
              }}
            />
            <Label
              htmlFor="funded-admissions-only"
              className="cursor-pointer text-xs font-normal text-muted-foreground"
            >
              Scholarship-linked only
            </Label>
          </div>
        </div>
      </div>

      {loading ? (
        <OpportunityGridSkeleton />
      ) : error ? (
        <EmptyState icon={Users} title="Couldn't load admissions" description={error} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No admissions found"
          description="Try broadening your search, country, or discipline filters."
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
        <div className="space-y-6">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((u, i) => (
              <OpportunityCard
                key={u.id}
                index={i}
                title={u.name}
                href={u.website}
                linkLabel="Programme site"
                detailHref={opportunityDetailHref("admission", u.id)}
                deadline={u.deadline}
                badge={u.funding ? "Scholarship Track" : undefined}
                meta={[
                  ...(u.university ? [{ label: "Institution", value: u.university }] : []),
                  { label: "Country", value: u.country },
                  { label: "Field", value: u.field },
                  ...(u.funding ? [{ label: "Funding", value: u.funding }] : []),
                ]}
                saved={isSaved(u.id, "admission")}
                applied={isApplied(u.id, "admission")}
                pending={isPending(u.id, "admission")}
                onToggleSave={() =>
                  toggleSave({
                    opportunityId: u.id,
                    opportunityType: "admission",
                    title: u.name,
                    meta: {
                      country: u.country,
                      field: u.field,
                      deadline: u.deadline || "",
                      href: u.website,
                    },
                  })
                }
                onApply={() =>
                  applyToOpportunity({
                    opportunityId: u.id,
                    opportunityType: "admission",
                    title: u.name,
                    deadline: u.deadline,
                    url: u.website,
                  })
                }
              />
            ))}
          </div>

          {visible.length < filtered.length && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <p className="text-xs text-muted-foreground">
                Showing {visible.length} of {filtered.length} programmes
              </p>
              <Button
                variant="outline"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              >
                Show more programmes
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
