"use client";

import Link from "next/link";
import { ArrowRight, Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type CoverLetterItem = {
  id: string;
  company_name?: string;
  position?: string;
  tone?: string;
  content?: string;
  created_at?: string;
};

export default function LetterCard({
  letter,
  onDelete,
}: {
  letter: CoverLetterItem;
  onDelete?: (id: string) => void;
}) {
  const createdAt = letter.created_at ? new Date(letter.created_at) : null;

  const copyContent = async () => {
    if (!letter.content) return;
    await navigator.clipboard.writeText(letter.content).catch(() => {});
    toast.success("Copied letter text");
  };

  return (
    <Card className="hover-card flex h-full flex-col justify-between">
      <CardHeader className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="truncate text-base">{letter.position || "Cover Letter"}</CardTitle>
            <CardDescription className="truncate">{letter.company_name || "General application"}</CardDescription>
          </div>
          {letter.tone && (
            <Badge variant="outline" className="shrink-0 capitalize">
              {letter.tone}
            </Badge>
          )}
        </div>
        {letter.content && (
          <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
            {letter.content}
          </p>
        )}
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-2 pt-0">
        <p className="font-mono text-[11px] text-muted-foreground">
          {createdAt ? createdAt.toLocaleDateString() : "Saved draft"}
        </p>
        <div className="flex items-center gap-1.5">
          {letter.content && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Copy letter"
              title="Copy letter"
              onClick={copyContent}
            >
              <Copy className="size-3.5" />
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Delete letter"
              title="Delete letter"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(letter.id)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
          <Button asChild variant="secondary" size="sm">
            <Link href={`/dashboard/cover-letter/${letter.id}`}>
              Open
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
