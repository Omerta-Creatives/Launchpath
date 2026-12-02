import OpenAI from "openai";
import { logger } from "@/lib/logger";
import {
  apiError,
  apiSuccess,
  applyPreAuthRateLimit,
  applyRateLimit,
  mergeHeaders,
  requireApiUser,
} from "@/lib/server/api";
import {
  type InterviewPrepQuestion,
  type InterviewRoundType,
  sanitizeInterviewRound,
  sanitizeInterviewText,
  sanitizePrepQuestions,
} from "@/lib/server/interviews";

const apiKey = process.env.OPENAI_API_KEY;
const openai = apiKey ? new OpenAI({ apiKey }) : null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildFallbackPrepQuestions(params: {
  company: string;
  position: string;
  roundType: InterviewRoundType;
  notes?: string;
}): InterviewPrepQuestion[] {
  const { company, position, roundType, notes } = params;
  const isAcademic = /scholar|fellow|master|phd|doctoral|admission|university|research/i.test(
    `${company} ${position} ${notes || ""}`
  );

  if (isAcademic) {
    return [
      {
        category: "Behavioral",
        question: `Why are you applying to ${company} for ${position} right now, and how does it bridge your past work to your 5-year impact plan?`,
        talkingPoint:
          "Anchor on 1 concrete problem you encountered in practice, name specific faculty/modules or cohort strengths at the institution, and state the measurable post-programme outcome.",
      },
      {
        category: "Behavioral",
        question:
          "Tell the panel about a time you led an initiative or solved a resource-constrained challenge with measurable impact.",
        talkingPoint:
          "Use STAR: Situation (context & stakes), Task (your ownership), Action (2–3 decisive steps you personally drove), Result (quantified metric or community/organizational shift).",
      },
      {
        category: "Role & Technical",
        question: `What specific methodology, policy lever, or research question do you plan to investigate during ${position}?`,
        talkingPoint:
          "Frame a focused problem statement, explain why existing approaches fall short, and connect your prior quantitative or field skills to executing it.",
      },
      {
        category: "Role & Technical",
        question:
          "Describe a setback or ambiguous finding in a project and how you adapted your approach.",
        talkingPoint:
          "Highlight intellectual humility, root-cause diagnosis, stakeholder communication, and what changed in the final deliverable.",
      },
      {
        category: "Questions to Ask",
        question: `How do alumni of ${company} typically collaborate with partner organizations or research labs during the programme?`,
        talkingPoint:
          "Shows forward-looking engagement and tests practical mentorship and capstone/thesis pathways.",
      },
      {
        category: "Questions to Ask",
        question:
          "What distinguishes scholars/candidates who contribute most strongly to the cohort in their first term?",
        talkingPoint:
          "Invites the panel to picture you thriving inside the cohort and surfaces unwritten expectations.",
      },
    ];
  }

  const technicalFocus =
    roundType === "Technical"
      ? `Walk through the architecture or core trade-offs of a complex system or project relevant to ${position} at ${company}.`
      : roundType === "Case Study"
        ? `How would you structure a 30-60-90 day diagnostic and execution plan if you joined ${company} as ${position}?`
        : `Looking at ${company}'s priorities, what makes your background uniquely suited for ${position} in this ${roundType.toLowerCase()} round?`;

  return [
    {
      category: "Behavioral",
      question: `Why ${company}, and what specifically drew you to the ${position} role at this stage of your career?`,
      talkingPoint:
        "Tie 1 product/mission insight about the organization to 2 proven strengths from your recent track record.",
    },
    {
      category: "Behavioral",
      question:
        "Tell me about a high-stakes project where priorities shifted mid-flight or stakeholders disagreed. How did you align the team?",
      talkingPoint:
        "Use STAR: emphasize how you surfaced trade-offs with data, aligned decision-makers, and shipped on time.",
    },
    {
      category: "Role & Technical",
      question: technicalFocus,
      talkingPoint:
        "Start with constraints and success metrics, explain 2 alternative approaches you weighed, and quantify the outcome.",
    },
    {
      category: "Role & Technical",
      question: `What is the hardest problem you have solved that mirrors the day-to-day challenges of a ${position}?`,
      talkingPoint:
        "Focus on your individual contribution (not 'we'), the bottleneck you diagnosed, and the before/after metric.",
    },
    {
      category: "Questions to Ask",
      question: `What are the most important outcomes you want the new ${position} to deliver in the first 90 days at ${company}?`,
      talkingPoint:
        "Clarifies immediate KPIs and lets you reinforce how your past experience maps directly to those deliverables.",
    },
    {
      category: "Questions to Ask",
      question: `What is the biggest bottleneck or opportunity the ${company} team is tackling over the next two quarters?`,
      talkingPoint:
        "Demonstrates strategic ownership and opens a peer-level conversation with the interviewer.",
    },
  ];
}

export async function POST(req: Request) {
  const preAuth = applyPreAuthRateLimit(req, "ai:interview-prep");
  if (!preAuth.ok) return preAuth.response;

  const { db, user, errorResponse } = await requireApiUser();
  if (errorResponse || !user) return errorResponse;

  const rateLimit = applyRateLimit({
    request: req,
    route: "ai:interview-prep",
    userId: user.id,
    limit: 25,
    windowMs: 60 * 60 * 1000,
  });
  if (!rateLimit.ok) return rateLimit.response;

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return apiError("Invalid JSON body", { status: 400, headers: mergeHeaders(rateLimit.headers) });
  }

  const body = (payload || {}) as Record<string, unknown>;
  const interviewId =
    typeof body.interviewId === "string" && UUID_RE.test(body.interviewId) ? body.interviewId : null;
  const company = sanitizeInterviewText(body.company ?? body.candidate, 120);
  const position = sanitizeInterviewText(body.position, 120);
  const roundType = sanitizeInterviewRound(body.roundType ?? body.round_type);
  const notes = sanitizeInterviewText(body.notes, 2000);

  if (!company || !position) {
    return apiError("Company/organization and role/programme are required", {
      status: 422,
      headers: mergeHeaders(rateLimit.headers),
    });
  }

  let prepQuestions: InterviewPrepQuestion[] = [];
  let source: "openai" | "fallback" = "fallback";

  if (openai) {
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You are an executive & scholarship interview coach. Return JSON {"questions":[{"category":"Behavioral"|"Role & Technical"|"Questions to Ask","question":"...","talkingPoint":"..."}]} with exactly 6 high-signal questions tailored to the organization, role/programme, and round type. Keep talkingPoint concise (1-2 sentences with concrete STAR/framework guidance).',
          },
          {
            role: "user",
            content: JSON.stringify({
              organization: company,
              roleOrProgramme: position,
              roundType,
              candidateNotes: notes || undefined,
            }),
          },
        ],
      });

      const content = completion.choices[0]?.message?.content;
      if (content) {
        const parsed = JSON.parse(content) as { questions?: unknown };
        const cleaned = sanitizePrepQuestions(parsed.questions);
        if (cleaned.length >= 3) {
          prepQuestions = cleaned;
          source = "openai";
        }
      }
    } catch (err) {
      logger.error("OpenAI interview-prep failed, using structured fallback:", err);
    }
  }

  if (prepQuestions.length === 0) {
    prepQuestions = buildFallbackPrepQuestions({ company, position, roundType, notes });
    source = "fallback";
  }

  if (interviewId) {
    await db
      .from("interviews")
      .update({ prep_questions: prepQuestions })
      .eq("id", interviewId)
      .eq("user_id", user.id);
  }

  return apiSuccess(
    { prepQuestions, source },
    { status: 200, headers: mergeHeaders(rateLimit.headers) }
  );
}
