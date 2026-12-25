export const muscleGroups = [
  "Traps",
  "Lats",
  "Chest",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Abs",
  "Upper back",
] as const;
export type Muscle = (typeof muscleGroups)[number];
export const experienceLevels = ["beginner", "intermediate", "advanced"] as const;
export type Experience = (typeof experienceLevels)[number];
export const equipmentOptions = [
  "dumbbells",
  "bench",
  "resistance-band",
  "pull-up-bar",
  "cable-machine",
  "lat-pulldown-machine",
  "chest-press-machine",
  "leg-extension-machine",
  "leg-curl-machine",
  "barbell",
  "squat-rack",
] as const;
export type Equipment = (typeof equipmentOptions)[number];
const equipmentLabels: Record<Equipment, string> = {
  dumbbells: "dumbbells",
  bench: "bench",
  "resistance-band": "resistance band",
  "pull-up-bar": "pull-up bar",
  "cable-machine": "cable machine",
  "lat-pulldown-machine": "lat pulldown machine",
  "chest-press-machine": "chest press machine",
  "leg-extension-machine": "leg extension machine",
  "leg-curl-machine": "leg curl machine",
  barbell: "barbell",
  "squat-rack": "squat rack",
};
/** Readable name for an equipment ID, for every place equipment is shown to users. */
export function equipmentLabel(equipment: Equipment): string {
  return equipmentLabels[equipment];
}
export type ExerciseImage = {
  position: "start" | "finish";
  src: string;
  alt: string;
  source: string;
  license: string;
};
export type Exercise = {
  id: string;
  slug: string;
  name: string;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  requiredEquipment: Equipment[];
  difficulty: Experience;
  targetRegion: string | null;
  instructions: string[];
  commonMistakes: string[];
  safetyTips: string[];
  setup: string[];
  prescription: { sets: number; reps: string; unit: "reps" | "seconds" };
  alternatives: string[];
  media: {
    status: "placeholder" | "verified" | "instructions-only";
    images: ExerciseImage[];
    video: { src: string; title: string; source: string; license: string } | null;
  };
};
export type RecommendationInput = {
  muscle: Muscle;
  experience: Experience;
  equipment: Equipment[];
};
