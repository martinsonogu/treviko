import { identifyMuscles } from "@/lib/training/service";
import {
  equipmentLabel,
  equipmentOptions,
  type Equipment,
  type Experience,
  type Muscle,
} from "@/lib/training/types";

export type RequestLocation = "home" | "gym" | "none";
export type SpaceOption = "gym" | "home" | "limited";

export type ParsedTrainingRequest = {
  muscles: Muscle[];
  location?: RequestLocation;
  equipment?: Equipment[];
  onlyListed: boolean;
  excluded: Equipment[];
  experience?: Experience;
  /** Set when the request names a general area, such as "back", that covers several muscles. */
  ambiguous?: { word: string; muscles: Muscle[] };
};

export type TrainingForm = {
  muscle: Muscle;
  experience: Experience;
  location: SpaceOption;
  equipment: Equipment[];
};

export const equipmentPresets: Record<SpaceOption, Equipment[]> = {
  gym: [...equipmentOptions],
  home: ["dumbbells", "resistance-band"],
  limited: [],
};

const equipmentPatterns: [Equipment, RegExp][] = [
  ["lat-pulldown-machine", /\blat[\s-]?pull[\s-]?downs?(?:\s+machines?)?\b/g],
  ["chest-press-machine", /\bchest[\s-]?press(?:es)?(?:\s+machines?)?\b/g],
  ["leg-extension-machine", /\bleg[\s-]?extensions?(?:\s+machines?)?\b/g],
  ["leg-curl-machine", /\bleg[\s-]?curls?(?:\s+machines?)?\b/g],
  ["cable-machine", /\bcables?(?:\s+(?:machines?|stations?|stacks?))?\b/g],
  ["pull-up-bar", /\b(?:pull|chin)[\s-]?ups?[\s-]?bars?\b/g],
  // Read rack cues before matching the bar, preserving both for the barbell rules.
  [
    "squat-rack",
    /\b(?:(?:squat|power)[\s-]+racks?|squat[\s-]+stands?|(?<!\b(?:dumbbells?|weights?|plates?|kettlebells?|shoes?|bikes?)[\s-]+)(?:rack(?=\s+(?:and|with)\s+(?:an?\s+)?(?:bar(?:bell)?|safety\s+(?:arms|pins))\b)|(?<=\b(?:barbell|(?<!(?:(?:pull|chin)[\s-]?ups?|protein)[\s-])bar(?:\s+for\s+squats?)?)\s+(?:and|with)\s+(?:a\s+)?)rack(?!\s+of\b)))\b/g,
  ],
  // Consume pull-up bars first. A bare "bar" needs a lifting cue.
  ["barbell", /\bbar[\s-]?bells?\b/g],
  [
    "barbell",
    /\b(?:olympic|loaded|empty|straight|squat|deadlift|weightlifting|powerlifting|(?:20|15)\s*kg)[\s-]+bars?\b/g,
  ],
  ["barbell", /\bbar(?=\s+for\s+(?:squats?|deadlifts?|bench\s+press)\b)/g],
  [
    "barbell",
    /\bbar(?=\s+(?:and|with)\s+(?:(?:weight\s+)?plates?|(?:a\s+)?(?:(?:squat|power)\s+)?rack)\b)/g,
  ],
  ["barbell", /(?<=\brack\s+(?:and|with)\s+(?:a\s+)?)bar\b/g],
  ["dumbbells", /\b(?:dumb[\s-]?bells?|dbs?)\b/g],
  ["resistance-band", /\b(?:resistance[\s-]?)?bands?\b/g],
  ["bench", /\bbench(?:es)?\b/g],
];

const negation =
  /\b(?:no|not|without|minus|except|don'?t\s+have|dont\s+have|do\s+not\s+have|haven'?t\s+got|haven'?t|lack)\b/;
const bodyweight =
  /\b(?:no\s+(?:equipment|kit|gear|weights)|without\s+(?:any\s+)?(?:equipment|kit|gear|weights)|equipment[\s-]free|body[\s-]?weight)\b/;
const experiencePatterns: [Experience, RegExp][] = [
  [
    "beginner",
    /\b(?:beginners?|novices?|new\s+to|just\s+start(?:ing|ed)|starting\s+out|first\s+time)\b/,
  ],
  ["intermediate", /\bintermediate\b/],
  ["advanced", /\b(?:advanced|experienced)\b/],
];
const onlyWords = /\b(?:only|just|all\s+i(?:'ve|\s+have)?\s+(?:have|got))\b/;

/** Reads location, equipment and experience from a free-text request. Pure; no form state. */
export function parseTrainingRequest(text: string): ParsedTrainingRequest {
  let rest = text.toLowerCase().replace(/[’‘]/g, "'");

  let experience: Experience | undefined;
  for (const [level, pattern] of experiencePatterns) {
    if (pattern.test(rest)) {
      experience ??= level;
      rest = rest.replace(new RegExp(pattern.source, "g"), " ");
    }
  }

  // Clauses keep "no bench" from cancelling "dumbbells only" elsewhere in the sentence.
  const listed = new Set<Equipment>();
  const excluded = new Set<Equipment>();
  let location: RequestLocation | undefined;
  let onlyWord = false;
  const clauses = rest.split(/[,.;!?]|\bbut\b/);
  for (let clause of clauses) {
    if (bodyweight.test(clause)) {
      location = "none";
      clause = clause.replace(new RegExp(bodyweight.source, "g"), " ");
    }
    for (const [item, pattern] of equipmentPatterns) {
      clause = clause.replace(pattern, (match, offset: number) => {
        (negation.test(clause.slice(0, offset)) ? excluded : listed).add(item);
        return item === "squat-rack" ? match : " ".repeat(match.length);
      });
    }
    if (onlyWords.test(clause)) onlyWord = true;
    if (location !== "none") {
      const gym = clause.search(/\bgym\b/);
      if (gym >= 0 && !negation.test(clause.slice(0, gym))) location = "gym";
      else if (/\bhome\b/.test(clause)) location = "home";
    }
  }

  // Equipment names such as "lat pulldown" or "chest press" are not requests for those muscles.
  let musclesText = text.replace(/[’‘]/g, "'");
  for (const [, pattern] of equipmentPatterns)
    musclesText = musclesText.replace(new RegExp(pattern.source, "gi"), " ");

  for (const item of excluded) listed.delete(item);
  const equipment = equipmentOptions.filter((item) => listed.has(item));
  const muscles = identifyMuscles(musclesText);
  const back = !muscles.length && /(?<!\b(?:upper|lower)\s+)\bback\b/i.test(musclesText);
  return {
    muscles,
    ...(back && { ambiguous: { word: "Back", muscles: ["Lats", "Upper back"] as Muscle[] } }),
    ...(location && { location }),
    ...(equipment.length && { equipment }),
    onlyListed: onlyWord && equipment.length > 0,
    excluded: equipmentOptions.filter((item) => excluded.has(item)),
    ...(experience && { experience }),
  };
}

/** Applies a parsed request to the current form. Anything the request doesn't mention keeps its value. */
export function applyTrainingRequest(
  parsed: ParsedTrainingRequest,
  current: TrainingForm,
): TrainingForm {
  const location: SpaceOption =
    parsed.location === "none" ? "limited" : (parsed.location ?? current.location);
  let equipment = parsed.location ? equipmentPresets[location] : current.equipment;
  if (parsed.onlyListed) equipment = parsed.equipment ?? [];
  else if (parsed.equipment) equipment = [...equipment, ...parsed.equipment];
  const chosen = new Set(equipment.filter((item) => !parsed.excluded.includes(item)));
  return {
    muscle: parsed.muscles.length === 1 ? parsed.muscles[0] : current.muscle,
    experience: parsed.experience ?? current.experience,
    location,
    equipment: equipmentOptions.filter((item) => chosen.has(item)),
  };
}

const spaceLabels: Record<SpaceOption, string> = {
  gym: "Gym",
  home: "Home",
  limited: "Limited equipment",
};
const label = equipmentLabel;
const list = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} or ${items.at(-1)}` : items.join("");

/** "Full gym" for a gym that is mostly intact; otherwise the space and the items it has. */
function describeEquipment(form: TrainingForm): string {
  const missing = equipmentPresets.gym.filter((item) => !form.equipment.includes(item));
  if (form.location === "gym" && missing.length < form.equipment.length)
    return missing.length ? `Full gym, no ${list(missing.map(label))}` : "Full gym";
  const items = form.equipment.length ? form.equipment.map(label).join(", ") : "Bodyweight";
  return `${spaceLabels[form.location]} · ${items}`;
}

export function describeTrainingForm(form: TrainingForm): string {
  return `Understood: ${form.muscle} · ${describeEquipment(form)}`;
}

/** Why a request can't be searched yet, with muscles to offer when the request was too general. */
export function muscleProblem(
  parsed: ParsedTrainingRequest,
): { message: string; choices: Muscle[] } | null {
  if (parsed.muscles.length === 1) return null;
  if (parsed.muscles.length)
    return { message: "Please target one muscle group at a time.", choices: [] };
  if (parsed.ambiguous) {
    const { word, muscles } = parsed.ambiguous;
    return {
      message: `'${word}' covers ${muscles.join(" and ")} — which one would you like?`,
      choices: muscles,
    };
  }
  return {
    message:
      "No supported muscle found. Try “I want to train my traps” or choose a muscle and clear the request.",
    choices: [],
  };
}
