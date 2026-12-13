import { declaredFacts, workoutRequest } from "./context";
import { goals, profilePatchSchema, type ProfilePatch, type UserProfile } from "../profile/schema";
import { isConversationalGreeting } from "./scope";
import type { PlanScope } from "../coaching/scope";

const questions = {
  equipment: "What equipment do you have available? You can also choose bodyweight only.",
  trainingDays: "How many days per week can you train?",
  goals: "What is your main training goal?",
  experience: "What is your training experience (beginner, intermediate or advanced)?",
  sessionMinutes: "How many minutes can you train per session?",
} as const;
type SetupField = keyof typeof questions;
const fields = Object.keys(questions) as SetupField[];
type SetupPatch = Pick<ProfilePatch, SetupField>;
const prefix = "To build your workout plan, ";
const combinedPrefix = "To build your training and meal plan, ";
const confirmation = "Reply ‘yes’ to save these preferences and continue.";
const affirmative =
  /^(?:yes(?:,? (?:please|save(?: them| those| it)?))?|save(?: them| those| it)?)[.!\s]*$/i;
type HistoryEntry = {
  role: "user" | "assistant";
  content: string;
  response_mode?: string | null;
  response_status?: string | null;
};

function missingFields(profile: UserProfile) {
  return fields.filter((field) =>
    field === "goals" ? !profile.goals.length : profile[field] === null,
  );
}

function requestPrefix(scope: PlanScope) {
  return scope === "training_and_nutrition" ? combinedPrefix : prefix;
}

function extract(message: string): SetupPatch {
  if (workoutRequest(message).temporary) return {};
  const facts = declaredFacts(message, Object.values(questions).join(" "), true);
  const goal = goals.find((item) => item.replaceAll("_", " ") === facts.goals);
  return profilePatchSchema.parse({
    ...(goal ? { goals: [goal] } : {}),
    ...(facts.equipment !== undefined ? { equipment: facts.equipment } : {}),
    ...(facts.trainingFrequency !== undefined ? { trainingDays: facts.trainingFrequency } : {}),
    ...(facts.experience ? { experience: facts.experience } : {}),
    ...(facts.sessionMinutes !== undefined ? { sessionMinutes: facts.sessionMinutes } : {}),
  });
}

function summary(field: SetupField, patch: SetupPatch) {
  const value = patch[field];
  if (value === undefined || value === null) return undefined;
  return {
    equipment: () =>
      (patch.equipment?.map((item) => item.replaceAll("-", " ")).join(" + ") || "bodyweight only") +
      " (equipment)",
    trainingDays: () => `${value} days per week`,
    goals: () => String(value).replaceAll("_", " ") + " (goal)",
    experience: () => `${value} (experience)`,
    sessionMinutes: () => `${value} minutes per session`,
  }[field]();
}

export function setupQuestion(profile: UserProfile, scope: PlanScope) {
  const field = missingFields(profile)[0];
  return field ? requestPrefix(scope) + questions[field] : undefined;
}

export function setupConfirmation(profile: UserProfile, message: string, scope: PlanScope) {
  return confirmationForPatch(profile, extract(message), scope);
}

function confirmationForPatch(profile: UserProfile, patch: SetupPatch, scope: PlanScope) {
  const items = missingFields(profile)
    .map((field) => summary(field, patch))
    .filter(Boolean);
  return items.length
    ? `${requestPrefix(scope)}save these details to your profile? ${items.join("; ")}. ${confirmation}`
    : undefined;
}

export function setupContinuation(history: HistoryEntry[], message: string, profile: UserProfile) {
  if (isConversationalGreeting(message) || workoutRequest(message).profileChange) return null;
  const assistant = history.findLast(
    (row, index) =>
      row.role === "assistant" && !isConversationalGreeting(history[index - 1]?.content ?? ""),
  );
  if (
    assistant?.role !== "assistant" ||
    assistant.response_mode !== "policy" ||
    assistant.response_status !== "clarification"
  )
    return null;
  const content = assistant.content;
  const scope: PlanScope = content.startsWith(combinedPrefix)
    ? "training_and_nutrition"
    : "training_only";
  const opening = requestPrefix(scope);
  if (
    content ===
      "To build your weekly workout, what equipment do you have available? You can also choose bodyweight only." ||
    content === "To finish your workout plan, how many days per week can you train?" ||
    Object.values(questions).some((question) => content === opening + question)
  )
    return { scope, patch: null };
  const heading = opening + "save these details to your profile? ";
  if (!content.startsWith(heading) || !content.endsWith(confirmation)) return null;
  const approved = content.slice(heading.length, -(confirmation.length + 2)).split("; ");
  // Only a stored policy clarification can supply pending preferences. Round-trip
  // the displayed values so a confirmation still works after older turns expire.
  const details = extract(approved.join("; "));
  const entries = fields.flatMap((field) =>
    approved.includes(summary(field, details) ?? "") ? [[field, details[field]] as const] : [],
  );
  if (!entries.length || entries.length !== approved.length) return null;
  if (!affirmative.test(message)) {
    if (/^(?:no|cancel|stop|never mind|forget it)\b/i.test(message)) return null;
    return {
      scope,
      patch: null,
      prompt: confirmationForPatch(profile, { ...details, ...extract(message) }, scope),
    };
  }
  const missing = missingFields(profile);
  const patch = Object.fromEntries(
    entries.filter(([field]) => missing.includes(field)),
  ) as SetupPatch;
  return { scope, patch };
}
