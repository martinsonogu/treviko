import type { CoachInput, CoachProfile } from "./schemas";
import { equipmentOptions, type Equipment } from "../training/types";

export type ConversationFacts = Pick<
  CoachProfile,
  "experience" | "goals" | "equipment" | "trainingFrequency" | "dietaryPreferences" | "allergies"
> & {
  weightKg?: number;
  heightCm?: number;
  sessionMinutes?: number;
  excludedEquipment?: Equipment[];
};
export type ConversationContext = {
  facts: ConversationFacts;
  provenance: Partial<
    Record<keyof ConversationFacts, { source: "conversation"; messageIndex: number }>
  >;
};
const normalize = (text: string) =>
  text.toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").trim();
const days: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
};
const equipmentNames: Record<Equipment, string> = {
  dumbbells: "dumbbells?",
  bench: "(?:an? )?(?:incline )?bench",
  "resistance-band": "(?:resistance )?bands?",
  "pull-up-bar": "pull[- ]?up bar",
  "cable-machine": "cable machine",
  "lat-pulldown-machine": "lat pulldown (?:machine|station)",
  "chest-press-machine": "chest press machine",
  "leg-extension-machine": "leg extension machine",
  "leg-curl-machine": "leg curl machine",
  barbell: "bar[- ]?bells?",
  "squat-rack":
    /(?:(?:squat|power)[\s-]+racks?|squat[\s-]+stands?|(?<!\b(?:dumbbells?|weights?|plates?|kettlebells?|shoes?|bikes?)[\s-]+)(?:rack(?=\s+(?:and|with)\s+(?:an?\s+)?(?:bar(?:bell)?|safety\s+(?:arms|pins))\b)|(?<=\b(?:barbell|(?<!(?:(?:pull|chin)[\s-]?ups?|protein)[\s-])bar(?:\s+for\s+squats?)?)\s+(?:and|with)\s+(?:a\s+)?)rack(?!\s+of\b)))/
      .source,
};

const minuteWords: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
};

function durationMinutes(text: string) {
  if (/\bhalf (?:an|one) hour\b/.test(text)) return 30;
  const match = text.match(
    /\b(\d{1,3}|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty)(?:[- ](one|two|three|four|five|six|seven|eight|nine))?\s*(?:minutes?|mins?)\b/,
  );
  if (!match) return undefined;
  const minutes =
    (minuteWords[match[1]] ?? Number(match[1])) +
    (match[2] ? (days[match[2]] ?? (match[2] === "eight" ? 8 : 9)) : 0);
  return minutes >= 1 && minutes <= 240 ? minutes : undefined;
}

export function workoutRequest(message: string) {
  const text = normalize(message);
  const timeLocal =
    /\b(?:today|tonight|right now|this (?:workout|session|morning|afternoon|evening)|for now|just this once)\b/.test(
      text,
    );
  const current = timeLocal || /\b(?:current|in progress|unfinished|resume)\b/.test(text);
  const workout =
    /\b(?:workouts?|training|train|sessions?|sets?|reps?|exercise|routine|lift|lifting)\b/.test(
      text,
    );
  const profileChange =
    /\b(?:save|update|change|edit|set)\b[^.!?]{0,90}\b(?:my profile|profile preferences|saved preferences)\b/.test(
      text,
    ) && !/\b(?:do not|don't|never) (?:save|update|change|edit|set)\b/.test(text);
  const recurring =
    /\b(?:every (?:workout|session|week)|per week|weekly|from now on|going forward|permanently)\b/.test(
      text,
    );
  const edit =
    /\b(?:update|change|revise|replace|switch|create|build|shorten|make|adjust|use|set)\b/;
  const editsProgramme =
    /\b(?:update|change|revise|replace|switch|create|build|shorten|make|adjust) (?:my |the |our |a |an )?(?:weekly )?(?:training plan|workout plan|programme|program)\b/.test(
      text,
    );
  const persistent =
    ((recurring && edit.test(text)) || (!timeLocal && editsProgramme)) &&
    !/\b(?:do not|don't|never|without) (?:updat\w*|chang\w*|revis\w*|sav\w*)\b/.test(text);
  const facts = declaredFacts(text);
  const minutes = durationMinutes(text);
  const durationConstraint =
    minutes !== undefined &&
    /\b(?:i (?:only )?have|only|can train|shorten|fit|make it|limit)\b/.test(text);
  const constraint =
    durationConstraint || facts.equipment !== undefined || Boolean(facts.excludedEquipment?.length);
  const temporary =
    !persistent &&
    !profileChange &&
    timeLocal &&
    (constraint ||
      (workout &&
        /\b(?:adjust|shorten|change|swap|replace|substitute|skip|instead|fit|only|limited)\b/.test(
          text,
        )));
  return {
    temporary,
    persistent,
    profileChange,
    minutes: durationConstraint ? minutes : undefined,
    relevant:
      temporary ||
      (current && workout) ||
      /\b(?:what should i do|what is scheduled|what's scheduled) today\b/.test(text) ||
      /\b(?:resume|start) (?:my |the )?workout\b/.test(text),
    facts,
  };
}

// Conservative extraction of explicit USER declarations, not model guesses or assistant text.
export function declaredFacts(
  text: string,
  previousAssistant = "",
  trainingSetup = false,
): ConversationFacts {
  const value = normalize(text);
  const facts: ConversationFacts = {};
  if (/\b(?:my friend|my client|someone|hypothetical|suppose|if i)\b/.test(value)) return facts;
  const experience = value.match(
    /\b(?:i(?:'m| am)|my (?:experience|level)(?: is)?)\s+(?:an?\s+)?(beginner|intermediate|advanced)\b/,
  );
  if (experience) facts.experience = experience[1] as CoachProfile["experience"];
  else if (
    /^(?:beginner|intermediate|advanced)[.!]?$/.test(value) &&
    /experience|level|beginner|intermediate|advanced/i.test(previousAssistant)
  )
    facts.experience = value.replace(/[.!]$/, "") as CoachProfile["experience"];
  if (
    /\b(?:how can i |i want (?:to )?|my goal is (?:to )?|i(?:'m| am) (?:trying|looking) to )(?:build|gain|grow) (?:some )?muscle\b/.test(
      value,
    )
  )
    facts.goals = "muscle gain";
  else if (
    /\b(?:i want to|my goal is to) (?:get stronger|build strength|gain strength)\b/.test(value)
  )
    facts.goals = "strength";
  else if (/\b(?:i want to|my goal is to) (?:lose (?:body )?fat|lose weight)\b/.test(value))
    facts.goals = "fat loss";
  if (trainingSetup) {
    const level = value.match(/(?:^|[,;]\s*)(beginner|intermediate|advanced)(?=$|[,;.!\s])/);
    if (level) facts.experience = level[1] as CoachProfile["experience"];
    const goal = value.match(/\b(muscle gain|strength|recomposition|fat loss|general fitness)\b/);
    if (!/\b(?:not|avoid|instead of)\b/.test(value)) {
      if (goal) facts.goals ??= goal[1];
      else if (/\b(?:build|gain|grow) muscle\b/.test(value)) facts.goals ??= "muscle gain";
      else if (/\bget stronger\b/.test(value)) facts.goals ??= "strength";
      else if (/\blose (?:weight|(?:body )?fat)\b/.test(value)) facts.goals ??= "fat loss";
    }
  }
  const weight = value.match(
    /\b(?:i(?:'m| am| weigh)|my weight(?: is)?)\s+(?:currently\s+)?(\d{2,3}(?:\.\d+)?)\s*(?:kg|kilograms?)\b/,
  );
  const height =
    value.match(
      /\b(?:i(?:'m| am)|my height(?: is)?)\s+(?:currently\s+)?(\d{2,3}(?:\.\d+)?)\s*(?:cm|centimet(?:er|re)s?)\b/,
    ) ?? (weight ? value.match(/(?:\band|,)\s*(\d{2,3}(?:\.\d+)?)\s*cm\b/) : null);
  if (weight && Number(weight[1]) >= 20 && Number(weight[1]) <= 500)
    facts.weightKg = Number(weight[1]);
  if (height && Number(height[1]) >= 80 && Number(height[1]) <= 250)
    facts.heightCm = Number(height[1]);
  if (/^(?:none|nothing|no)[.!]?$/.test(value) && /equipment/i.test(previousAssistant))
    facts.equipment = [];
  const contextualEquipment =
    /^(?:use |only |just )?(?:dumbbells|bodyweight|resistance bands?|bench)(?: instead| only)?[.!]?$/.test(
      value,
    ) && /equipment|available|have|use/i.test(previousAssistant)
      ? value.match(/^(.*)$/)
      : null;
  const availability = value.match(
    /\b(?:i (?:only )?have(?: access to)?|i have only|my equipment is|only|just)\s+([^.!?]+)/,
  );
  if (/\b(?:no equipment|bodyweight only|only bodyweight|without any equipment)\b/.test(value))
    facts.equipment = [];
  else if (availability) {
    const positive = availability[1].split(/\b(?:but|without|no)\b/)[0];
    const found = equipmentOptions.filter((item) =>
      new RegExp(`\\b${equipmentNames[item]}\\b`).test(positive),
    );
    if (found.length) facts.equipment = found;
  }
  if (!facts.equipment && contextualEquipment) {
    facts.equipment = equipmentOptions.filter((item) =>
      new RegExp(`\\b${equipmentNames[item]}\\b`).test(contextualEquipment[1]),
    );
  }
  if (trainingSetup && facts.equipment === undefined) {
    const available = value.split(/\b(?:but|without|no|don't|do not)\b/)[0];
    const found = equipmentOptions.filter((item) =>
      new RegExp(`\\b${equipmentNames[item]}\\b`).test(available),
    );
    if (found.length) facts.equipment = found;
    else if (/^bodyweight[.!]?$/.test(value)) facts.equipment = [];
  }
  if (/^use dumbbells instead[.!]?$/.test(value)) facts.equipment = ["dumbbells"];
  const missing = value.match(/\b(?:i (?:don't|do not) have|without|no)\s+([^.!?]+)/);
  if (missing && !/\bno equipment\b/.test(value)) {
    const excluded = equipmentOptions.filter((item) =>
      new RegExp(`\\b${equipmentNames[item]}\\b`).test(missing[1]),
    );
    if (excluded.length) facts.excludedEquipment = excluded;
  }
  const frequency =
    value.match(
      /\b(?:i (?:can |will |plan to )?train|my training(?: schedule)? is|i can work out)\s+([1-7]|one|two|three|four|five|six|seven)\s+days?\b/,
    ) ??
    (/^(?:[1-7]|one|two|three|four|five|six|seven) days?(?: (?:a|per) week)?[.!]?$/.test(value) &&
    /(?:how many|which|training).{0,40}days|days.{0,30}(?:train|available)/i.test(previousAssistant)
      ? value.match(/^([1-7]|one|two|three|four|five|six|seven)/)
      : null);
  const setupDays = trainingSetup
    ? value.match(/\b([1-7]|one|two|three|four|five|six|seven)\s+days?\b/)
    : null;
  if (setupDays) facts.trainingFrequency = days[setupDays[1]] ?? Number(setupDays[1]);
  if (frequency) facts.trainingFrequency = days[frequency[1]] ?? Number(frequency[1]);
  if (
    /\b(?:i can train|i can work out|only) twice(?: a| per)? week\b/.test(value) ||
    /^(?:only )?twice a week[.!]?$/.test(value)
  )
    facts.trainingFrequency = 2;
  const minutes =
    /\b(?:i (?:only )?have|i (?:can|could) (?:only )?train|only|make it|limit|shorten|fit|spare)\b/.test(
      value,
    ) || trainingSetup
      ? durationMinutes(value)
      : undefined;
  if (minutes !== undefined && minutes >= 10) facts.sessionMinutes = minutes;
  const dayRequest = value.match(
    /\b([1-7]|one|two|three|four|five|six|seven)[ -]day (?:workout|training|plan|programme|program)\b/,
  );
  if (dayRequest) facts.trainingFrequency = days[dayRequest[1]] ?? Number(dayRequest[1]);
  const diet = value.match(
    /\b(?:i(?:'m| am)|i eat|my diet is)\s+(?:an?\s+)?(vegetarian|vegan|pescatarian|halal|kosher)\b/,
  );
  if (diet) facts.dietaryPreferences = diet[1];
  const allergy = value.match(/\bi(?:'m| am) allergic to\s+([^.!?]+)/);
  if (allergy) facts.allergies = allergy[1].slice(0, 300);
  return facts;
}
export function buildConversationContext(input: CoachInput): ConversationContext {
  const context: ConversationContext = { facts: {}, provenance: {} };
  let previousAssistant = "";
  [...input.history, { role: "user" as const, content: input.message }].forEach(
    (entry, messageIndex) => {
      if (entry.role === "assistant") {
        previousAssistant = entry.content;
        return;
      }
      const facts = declaredFacts(entry.content, previousAssistant);
      if (workoutRequest(entry.content).temporary) {
        delete facts.sessionMinutes;
        delete facts.equipment;
        delete facts.excludedEquipment;
        delete facts.trainingFrequency;
      }
      for (const key of Object.keys(facts) as (keyof ConversationFacts)[]) {
        Object.assign(context.facts, { [key]: facts[key] });
        context.provenance[key] = { source: "conversation", messageIndex };
      }
    },
  );
  return context;
}
export function effectivePreferences(
  profile: CoachProfile,
  context: ConversationContext,
): CoachProfile {
  const { weightKg: _weight, heightCm: _height, excludedEquipment, ...facts } = context.facts;
  void _weight;
  void _height;
  const effective = { ...profile, ...facts };
  if (effective.equipment && excludedEquipment)
    effective.equipment = effective.equipment.filter((item) => !excludedEquipment.includes(item));
  // Retain declared safety/allergy context even when a later preference differs.
  effective.goals =
    [...new Set([profile.goals, facts.goals].filter(Boolean))].join("; ").slice(0, 500) ||
    undefined;
  effective.allergies =
    [...new Set([profile.allergies, facts.allergies].filter(Boolean))].join("; ").slice(0, 500) ||
    undefined;
  return effective;
}
export function projectConversationContext(
  context: ConversationContext,
  topic: "fitness" | "nutrition" | "mixed" | "other",
): ConversationContext {
  const keys: (keyof ConversationFacts)[] =
    topic === "nutrition"
      ? ["goals", "dietaryPreferences", "allergies"]
      : topic === "fitness"
        ? [
            "goals",
            "experience",
            "equipment",
            "excludedEquipment",
            "trainingFrequency",
            "sessionMinutes",
            "weightKg",
            "heightCm",
          ]
        : (Object.keys(context.facts) as (keyof ConversationFacts)[]);
  return {
    facts: Object.fromEntries(
      keys
        .filter((key) => context.facts[key] !== undefined)
        .map((key) => [key, context.facts[key]]),
    ),
    provenance: Object.fromEntries(
      keys.filter((key) => context.provenance[key]).map((key) => [key, context.provenance[key]]),
    ),
  };
}
