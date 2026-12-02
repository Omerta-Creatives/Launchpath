"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { FileStack, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/providers/AuthProvider";
import LetterCard, { type CoverLetterItem } from "@/components/cover-letter/LetterCard";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CoverLetterHistoryPage() {
  const { user } = useAuth();
  const [letters, setLetters] = useState<CoverLetterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const fetchLetters = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cover-letters", { cache: "no-store" });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || "Failed to load letters");
      setLetters(Array.isArray(payload?.data) ? payload.data : []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load saved letters");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    fetchLetters();
  }, [user, fetchLetters]);

  const handleDelete = async (id: string) => {
    const previous = letters;
    setLetters((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await fetch(`/api/cover-letters/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      toast.success("Cover letter deleted");
    } catch {
      setLetters(previous);
      toast.error("Could not delete cover letter");
    }
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return letters;
    return letters.filter(
      (l) =>
        (l.position || "").toLowerCase().includes(q) ||
        (l.company_name || "").toLowerCase().includes(q) ||
        (l.content || "").toLowerCase().includes(q)
    );
  }, [letters, query]);

  return (
    <div className="space-y-8">
      <PageHeader
        icon={FileStack}
        title="Saved Cover Letters"
        description="Every letter you've generated and saved, ready to reuse, edit, or export as PDF."
        action={
          <Button asChild>
            <Link href="/dashboard/cover-letter">
              <Plus className="size-4" />
              New cover letter
            </Link>
          </Button>
        }
      />

      {letters.length > 0 && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search saved cover letters"
            placeholder="Filter by role, company, or text..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={FileStack}
          title={letters.length === 0 ? "No saved letters yet" : "No letters match your search"}
          description={
            letters.length === 0
              ? "Generate a tailored cover letter and save it to build your library."
              : "Try clearing or adjusting your search query."
          }
          action={
            letters.length === 0 ? (
              <Button asChild variant="outline">
                <Link href="/dashboard/cover-letter">Generate your first letter</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((l, i) => (
            <motion.div
              key={l.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(i * 0.04, 0.3) }}
            >
              <LetterCard letter={l} onDelete={handleDelete} />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
