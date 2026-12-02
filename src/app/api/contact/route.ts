import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import {
  apiError,
  apiSuccess,
  applyPreAuthRateLimit,
  mergeHeaders,
} from "@/lib/server/api";
import { getNeonAdminClient } from "@/lib/server/neon-db";
import { sendEmail } from "@/lib/server/email";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_TOPICS = new Set([
  "General",
  "Scholarships & Directory",
  "Campus / Cohort Partnership",
  "Billing & Plans",
  "Product Feedback",
]);

export async function POST(req: Request) {
  const preAuth = applyPreAuthRateLimit(req, "contact:post");
  if (!preAuth.ok) return preAuth.response;

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return apiError("Invalid JSON body", { status: 400, headers: mergeHeaders(preAuth.headers) });
  }

  const body = (payload || {}) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 160) : "";
  const rawTopic = typeof body.topic === "string" ? body.topic.trim() : "General";
  const topic = ALLOWED_TOPICS.has(rawTopic) ? rawTopic : "General";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";

  if (name.length < 2) {
    return apiError("Please enter your name.", {
      status: 422,
      headers: mergeHeaders(preAuth.headers),
    });
  }
  if (!EMAIL_RE.test(email)) {
    return apiError("Please enter a valid email address.", {
      status: 422,
      headers: mergeHeaders(preAuth.headers),
    });
  }
  if (message.length < 10) {
    return apiError("Message must be at least 10 characters.", {
      status: 422,
      headers: mergeHeaders(preAuth.headers),
    });
  }

  let userId: string | null = null;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session?.user?.id) userId = session.user.id;
  } catch {
    // Public endpoint — unauthenticated visitors are welcome
  }

  const db = getNeonAdminClient();
  if (db) {
    const { error } = await db.from("contact_messages").insert({
      name,
      email,
      topic,
      message,
      user_id: userId,
    });
    if (error) {
      return apiError(
        "Unable to store message right now. Please try again shortly.",
        { status: 500, headers: mergeHeaders(preAuth.headers) },
        error.message
      );
    }
  }

  const inbox = process.env.CONTACT_INBOX_EMAIL?.trim();
  if (inbox) {
    await sendEmail({
      to: inbox,
      subject: `[LaunchPath Contact · ${topic}] ${name}`,
      text: `From: ${name} <${email}>\nTopic: ${topic}\n\n${message}`,
      html: `<p><strong>From:</strong> ${name} (${email})</p><p><strong>Topic:</strong> ${topic}</p><p>${message.replace(/\n/g, "<br/>")}</p>`,
    }).catch(() => {});
  }

  return apiSuccess(
    { received: true },
    { status: 201, headers: mergeHeaders(preAuth.headers) }
  );
}
