export const onboardingProgrammePrompt =
  "Create my training programme using my saved goals, experience, equipment, schedule and training preferences. Ask me only if an essential detail is missing.";

export const recordedProgressPrompt =
  "Am I getting stronger? Review my recorded workout progress and training consistency, and tell me where there is too little history to compare.";

export function coachDraftLink(prompt: string) {
  return `/coach?prompt=${encodeURIComponent(prompt)}#plan-workspace`;
}
