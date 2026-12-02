export type InterviewStatus = "Scheduled" | "Completed" | "Pending";
export type InterviewRoundType =
  | "Phone Screen"
  | "Behavioral"
  | "Technical"
  | "Case Study"
  | "Panel"
  | "Final";

export type InterviewPrepQuestion = {
  category: "Behavioral" | "Role & Technical" | "Questions to Ask";
  question: string;
  talkingPoint: string;
};

export type InterviewRow = {
  id: string;
  user_id: string;
  candidate: string;
  position: string;
  date: string;
  status: InterviewStatus;
  application_id: string | null;
  notes: string;
  location: string;
  interviewer: string;
  round_type: InterviewRoundType;
  prep_questions: InterviewPrepQuestion[];
};

export const INTERVIEW_SELECT_COLUMNS =
  "id, user_id, candidate, position, date, status, application_id, notes, location, interviewer, round_type, prep_questions";

export const INTERVIEW_ALLOWED_STATUS = new Set<InterviewStatus>(["Scheduled", "Completed", "Pending"]);
export const INTERVIEW_ROUND_TYPES: InterviewRoundType[] = [
  "Phone Screen",
  "Behavioral",
  "Technical",
  "Case Study",
  "Panel",
  "Final",
];
export const INTERVIEW_ALLOWED_ROUND = new Set<InterviewRoundType>(INTERVIEW_ROUND_TYPES);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function sanitizeInterviewText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

export function sanitizeInterviewStatus(value: unknown): InterviewStatus {
  if (typeof value !== "string") return "Pending";
  const status = value.trim() as InterviewStatus;
  return INTERVIEW_ALLOWED_STATUS.has(status) ? status : "Pending";
}

export function sanitizeInterviewRound(value: unknown): InterviewRoundType {
  if (typeof value !== "string") return "Behavioral";
  const round = value.trim() as InterviewRoundType;
  return INTERVIEW_ALLOWED_ROUND.has(round) ? round : "Behavioral";
}

export function sanitizeInterviewDate(value: unknown) {
  if (typeof value !== "string") return new Date().toISOString().slice(0, 10);
  const trimmed = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : new Date().toISOString().slice(0, 10);
}

export function sanitizeInterviewApplicationRef(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return UUID_RE.test(trimmed) ? trimmed : null;
}

export function sanitizePrepQuestions(value: unknown): InterviewPrepQuestion[] {
  if (!Array.isArray(value)) return [];
  const validCategories = new Set(["Behavioral", "Role & Technical", "Questions to Ask"]);
  const out: InterviewPrepQuestion[] = [];
  for (const item of value.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const cat =
      typeof rec.category === "string" && validCategories.has(rec.category)
        ? (rec.category as InterviewPrepQuestion["category"])
        : "Behavioral";
    const question = sanitizeInterviewText(rec.question, 320);
    const talkingPoint = sanitizeInterviewText(rec.talkingPoint, 600);
    if (question) {
      out.push({ category: cat, question, talkingPoint });
    }
  }
  return out;
}
