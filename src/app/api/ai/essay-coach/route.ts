import OpenAI from "openai";
import {
  apiError,
  apiSuccess,
  applyPreAuthRateLimit,
  applyRateLimit,
  mergeHeaders,
  requireApiUser,
} from "@/lib/server/api";
import { countWords } from "@/lib/server/essays";

export type EssayCoachMode = "outline" | "critique" | "tighten";

export type EssayCoachResponse = {
  mode: EssayCoachMode;
  headline: string;
  suggestions: string[];
  draftOutput?: string;
  suggestion: string;
  wordCount: number;
  source: "ai" | "smart-coach";
};

function withFormattedSuggestion(
  base: Omit<EssayCoachResponse, "suggestion" | "wordCount">
): EssayCoachResponse {
  const suggestion = base.draftOutput
    ? base.draftOutput
    : `${base.headline}\n\n${base.suggestions.map((s) => `• ${s}`).join("\n")}`;
  return {
    ...base,
    suggestion,
    wordCount: countWords(suggestion),
  };
}

function deterministicEssayCoach({
  mode,
  title,
  prompt,
  content,
  wordLimit,
}: {
  mode: EssayCoachMode;
  title: string;
  prompt: string;
  content: string;
  wordLimit: number | null;
}): EssayCoachResponse {
  const words = countWords(content);
  const target = wordLimit && wordLimit > 0 ? wordLimit : 500;
  const p20 = Math.round(target * 0.18);
  const p35 = Math.round(target * 0.34);
  const p30 = Math.round(target * 0.3);
  const p15 = Math.max(50, target - p20 - p35 - p30);

  if (mode === "outline") {
    const promptSubject = prompt
      ? prompt.slice(0, 140).trim()
      : title || "your scholarship or graduate programme goals";

    const blueprint = [
      `[Hook & Inflection Point — ~${p20} words]\nOpen with the concrete real-world problem, project, or turning point that shaped your commitment to ${title || "this field"}. Avoid generic definitions; ground the reader in a specific setting and decision.`,
      `[Evidence of Leadership & Impact — ~${p35} words]\nDetail 1–2 high-ownership initiatives directly addressing "${promptSubject}". Quantify your baseline challenge, the action you personally led, and the measurable result.`,
      `[Why This Programme Now — ~${p30} words]\nBridge what you have built so far to the specific gaps this programme fills: name concrete modules, labs, policy tracks, or cohort strengths.`,
      `[Post-Award Trajectory — ~${p15} words]\nState your 1-year and 5-year implementation plan upon graduation, naming the exact sector, community, or institution that will benefit.`,
    ].join("\n\n");

    return withFormattedSuggestion({
      mode: "outline",
      headline: `4-Part Blueprint calibrated for ${target} words`,
      suggestions: [
        "Replace abstract passion claims with one vivid scene in your first 3 sentences.",
        "Answer every clause of the prompt explicitly by the end of paragraph two.",
        "Pair every accomplishment with a concrete metric, beneficiaries reached, or system changed.",
      ],
      draftOutput: blueprint,
      source: "smart-coach",
    });
  }

  if (mode === "tighten") {
    if (!content.trim()) {
      return withFormattedSuggestion({
        mode: "tighten",
        headline: "Write a rough draft first so Essay Coach can tighten it",
        suggestions: [
          "Use 'Build Outline' first if you want a structured scaffold to draft inside.",
        ],
        source: "smart-coach",
      });
    }

    const fillerReplacements: Array<[RegExp, string]> = [
      [/\bin order to\b/gi, "to"],
      [/\bdue to the fact that\b/gi, "because"],
      [/\bat this point in time\b/gi, "now"],
      [/\bhas the ability to\b/gi, "can"],
      [/\bin the event that\b/gi, "if"],
      [/\ba large number of\b/gi, "many"],
      [/\bplay a pivotal role in\b/gi, "drive"],
      [/\bi am passionate about\b/gi, "I focus on"],
      [/\bit is important to note that\s*/gi, ""],
      [/\bthere is no doubt that\s*/gi, ""],
      [/\bvery\s+/gi, ""],
      [/\breally\s+/gi, ""],
    ];

    let tightened = content.trim();
    for (const [pattern, replacement] of fillerReplacements) {
      tightened = tightened.replace(pattern, replacement);
    }
    tightened = tightened.replace(/[ \t]{2,}/g, " ");

    const afterWords = countWords(tightened);
    const delta = words - afterWords;
    const overBy = wordLimit && afterWords > wordLimit ? afterWords - wordLimit : 0;

    return withFormattedSuggestion({
      mode: "tighten",
      headline:
        delta > 0
          ? `Trimmed ${delta} filler words (${words} → ${afterWords} words)`
          : `Cleaned phrasing (${afterWords} words)`,
      suggestions: [
        overBy > 0
          ? `Still ${overBy} words over your ${wordLimit}-word ceiling — cut background throat-clearing in paragraph 1 or merge overlapping examples.`
          : wordLimit
            ? `Within your ${wordLimit}-word budget (${wordLimit - afterWords} words of headroom remaining).`
            : "Convert passive constructions ('was implemented by') into active first-person ownership ('I led').",
        "Check that each paragraph introduces one distinct claim rather than repeating your resume.",
      ],
      draftOutput: tightened,
      source: "smart-coach",
    });
  }

  // Critique mode
  const suggestions: string[] = [];
  if (words < 80) {
    suggestions.push(
      `Your draft is currently ${words} words — expand with a concrete STAR example showing measurable outcomes before polishing prose.`
    );
  } else if (wordLimit && words > wordLimit) {
    suggestions.push(
      `You are ${words - wordLimit} words over the ${wordLimit}-word limit. Trim throat-clearing clauses in the opening and merge redundant adjectives.`
    );
  } else if (wordLimit && words < wordLimit * 0.65) {
    suggestions.push(
      `At ${words}/${wordLimit} words (${Math.round((words / wordLimit) * 100)}%), you have room to add specific metrics or name exact modules/faculty.`
    );
  } else {
    suggestions.push(
      `Strong pacing (${words}${wordLimit ? `/${wordLimit}` : ""} words). Keep paragraphs balanced so your future impact conclusion isn't rushed.`
    );
  }

  const hasNumbers = /\d/.test(content);
  if (!hasNumbers) {
    suggestions.push(
      "No quantified metrics detected — add at least 1–2 concrete numbers (team size, users served, latency/cost improvement, or cohort reach)."
    );
  } else {
    suggestions.push(
      "Good use of quantified evidence — ensure every metric is tied to the specific decision you drove."
    );
  }

  if (/passionate|since i was a child|always dreamed/i.test(content)) {
    suggestions.push(
      "Replace cliché openings ('passionate', 'always dreamed') with a recent professional or research turning point."
    );
  }

  if (prompt.trim()) {
    const promptKeywords = Array.from(
      new Set(
        prompt
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length >= 6 && !["explain", "describe", "discuss", "should", "within", "through"].includes(w))
      )
    ).slice(0, 6);
    const missing = promptKeywords.filter((kw) => !content.toLowerCase().includes(kw));
    if (missing.length > 0) {
      suggestions.push(
        `Echo key themes from the prompt more directly — consider addressing: ${missing.slice(0, 4).join(", ")}.`
      );
    }
  }

  return withFormattedSuggestion({
    mode: "critique",
    headline: "Editorial Diagnostic & Selection-Committee Review",
    suggestions,
    source: "smart-coach",
  });
}

export async function POST(req: Request) {
  const preAuth = applyPreAuthRateLimit(req, "ai:essay-coach");
  if (!preAuth.ok) return preAuth.response;

  const { user, errorResponse } = await requireApiUser();
  if (errorResponse || !user) return errorResponse;

  const rateLimit = applyRateLimit({
    request: req,
    route: "ai:essay-coach",
    userId: user.id,
    limit: 30,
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
  const rawMode = typeof body.mode === "string" ? body.mode : "critique";
  const mode: EssayCoachMode =
    rawMode === "outline" || rawMode === "tighten" ? rawMode : "critique";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 2500) : "";
  const content = typeof body.content === "string" ? body.content.slice(0, 16000) : "";
  const wordLimit =
    typeof body.wordLimit === "number" && Number.isFinite(body.wordLimit) && body.wordLimit > 0
      ? Math.round(body.wordLimit)
      : null;

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (apiKey) {
    try {
      const openai = new OpenAI({ apiKey });
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0.45,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You are a fellowship & graduate admissions essay coach (Chevening, Rhodes, Knight-Hennessy, Gates Cambridge). Return JSON: {"headline": string, "suggestions": string[], "draftOutput"?: string}. Keep feedback concrete, candid, and cliché-free.',
          },
          {
            role: "user",
            content: `Mode: ${mode}\nTitle: ${title || "Untitled"}\nWord limit: ${wordLimit || "None"}\nPrompt: ${prompt || "Not specified"}\nCurrent draft (${countWords(content)} words):\n${content || "(empty)"}`,
          },
        ],
      });

      const parsed = JSON.parse(completion.choices[0]?.message?.content || "{}") as {
        headline?: unknown;
        suggestions?: unknown;
        draftOutput?: unknown;
      };
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions.filter((s): s is string => typeof s === "string" && s.trim().length > 0).slice(0, 5)
        : [];
      if (typeof parsed.headline === "string" && suggestions.length > 0) {
        return apiSuccess(
          withFormattedSuggestion({
            mode,
            headline: parsed.headline.slice(0, 180),
            suggestions,
            draftOutput: typeof parsed.draftOutput === "string" ? parsed.draftOutput : undefined,
            source: "ai",
          }),
          { status: 200, headers: mergeHeaders(rateLimit.headers) }
        );
      }
    } catch {
      // Fall back cleanly to deterministic coach
    }
  }

  const fallback = deterministicEssayCoach({ mode, title, prompt, content, wordLimit });
  return apiSuccess(fallback, { status: 200, headers: mergeHeaders(rateLimit.headers) });
}
