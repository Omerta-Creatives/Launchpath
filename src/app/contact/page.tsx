"use client";

import { useState } from "react";
import Image from "next/image";
import { CheckCircle2, Loader2, Mail, MessageSquareText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const TOPICS = [
  "General",
  "Scholarships & Directory",
  "Campus / Cohort Partnership",
  "Billing & Plans",
  "Product Feedback",
] as const;

export default function ContactPage() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    topic: "General",
    message: "",
  });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.error || "Could not send message");
      }
      setSent(true);
      setForm({ name: "", email: "", topic: "General", message: "" });
      toast.success("Message received! Our team will follow up by email.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-10 py-2 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
      <section className="space-y-6">
        <Badge variant="outline" className="w-fit">
          <Mail className="size-3.5 text-primary" />
          Contact &amp; Partnerships
        </Badge>
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Let&apos;s talk about the workflow you want LaunchPath to support.
        </h1>
        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Share product questions, 2027 scholarship updates, university or fellowship partnerships,
          or cohort onboarding needs.
        </p>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquareText className="size-4 text-primary" />
              What to send
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
            <p>Questions about Pro or Team plans and university cohort rollouts.</p>
            <p>Additions or updates to the 2027 Master&apos;s Scholarship Directory.</p>
            <p>Ideas for custom integrations, exports, or advisor collaboration.</p>
          </CardContent>
        </Card>

        <div className="mockup-frame overflow-hidden p-2">
          <div className="overflow-hidden rounded-xl border border-slate-800/80 bg-slate-950">
            <Image
              src="/images/pipeline-analytics.svg"
              alt="LaunchPath deadline radar and velocity preview"
              width={640}
              height={440}
              className="h-auto w-full object-cover"
            />
          </div>
        </div>
      </section>

      <Card className="p-2 sm:p-4">
        <CardHeader>
          <CardTitle className="text-xl">Send a note</CardTitle>
          <CardDescription>
            Messages are saved directly to our Neon inbox queue and reviewed by the team.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="space-y-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-6 text-sm">
              <div className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-5" />
                Message delivered
              </div>
              <p className="leading-relaxed text-muted-foreground">
                Thanks for reaching out. Your note has been logged and we&apos;ll reply to the
                email address you provided.
              </p>
              <Button variant="outline" size="sm" onClick={() => setSent(false)}>
                Send another message
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="contact-name">Name</Label>
                  <Input
                    id="contact-name"
                    type="text"
                    name="name"
                    autoComplete="name"
                    placeholder="Your name"
                    value={form.name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contact-email">Email</Label>
                  <Input
                    id="contact-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    name="email"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contact-topic">Topic</Label>
                <Select
                  value={form.topic}
                  onValueChange={(value) => setForm({ ...form, topic: value })}
                >
                  <SelectTrigger id="contact-topic">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TOPICS.map((topic) => (
                      <SelectItem key={topic} value={topic}>
                        {topic}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contact-message">Message</Label>
                <Textarea
                  id="contact-message"
                  name="message"
                  rows={5}
                  placeholder="Tell us what you're trying to improve, launch, or simplify."
                  value={form.message}
                  onChange={handleChange}
                  required
                />
              </div>

              <Button type="submit" size="lg" disabled={sending} className="w-full sm:w-auto">
                {sending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                {sending ? "Sending..." : "Send Message"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
