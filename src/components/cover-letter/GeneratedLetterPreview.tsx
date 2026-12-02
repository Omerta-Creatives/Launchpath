"use client";

import { Check, Copy, Download, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { downloadDocumentPdf } from "@/lib/pdf-export";

type Props = {
  content: string;
  onChange?: (next: string) => void;
  meta?: { company?: string; position?: string; tone?: string };
  onSave: () => void;
  saving?: boolean;
  source?: string;
};

export default function GeneratedLetterPreview({
  content,
  onChange,
  meta,
  onSave,
  saving = false,
  source,
}: Props) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content).catch(() => {});
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPdf = async () => {
    await downloadDocumentPdf({
      title: meta?.position ? `Cover Letter — ${meta.position}` : "Cover Letter",
      subtitle: meta?.company || undefined,
      body: content,
      filename: `cover-letter-${meta?.company || meta?.position || "draft"}`,
    });
    toast.success("Downloaded PDF");
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle>{meta?.position || "Cover Letter"}</CardTitle>
          <CardDescription>{meta?.company || "Editable draft — refine before saving"}</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {source && (
            <Badge variant="outline">{source === "openai" ? "OpenAI" : "Template"}</Badge>
          )}
          <Button variant="outline" size="sm" onClick={handleCopy}>
            {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadPdf}>
            <Download className="size-3.5" />
            PDF
          </Button>
          <Button size="sm" onClick={onSave} disabled={saving}>
            <Save className="size-3.5" />
            {saving ? "Saving..." : "Save letter"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {onChange ? (
          <Textarea
            aria-label="Generated cover letter content"
            value={content}
            onChange={(e) => onChange(e.target.value)}
            rows={14}
            className="font-sans text-sm leading-relaxed"
          />
        ) : (
          <pre className="whitespace-pre-wrap rounded-xl border border-border/70 bg-background/60 p-4 font-sans text-sm leading-relaxed text-foreground">
            {content}
          </pre>
        )}
      </CardContent>
    </Card>
  );
}
