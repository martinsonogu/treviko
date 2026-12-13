import type { UserProfile } from "./schema";

type TrainingSetup = Pick<
  UserProfile,
  "goals" | "experience" | "equipment" | "trainingDays" | "sessionMinutes"
>;

export function firstIncompleteTrainingStep(profile: TrainingSetup) {
  if (!profile.goals.length) return 0;
  if (!profile.experience) return 1;
  if (profile.equipment === null) return 2;
  if (profile.trainingDays === null || profile.sessionMinutes === null) return 3;
  return null;
}

export function onboardingResumeStep(profile: UserProfile) {
  return firstIncompleteTrainingStep(profile) ?? Math.max(4, profile.onboardingStep);
}
