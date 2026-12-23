// Model text that reaches users must not describe what the server did or didn't send the model.
// For example: "Since no recipe catalog was provided, I used flexible meal ideas rather than exact recipes."

const internalTerms =
  /\b(?:catalog(?:ue)?s?|candidates?|context|schema|json|server|metadata|database|dataset|data\s+set|(?:system\s+)?prompts?|(?:recipe|exercise|food)\s+ids?|ids?)\b/i;
const supplyWords =
  /\b(?:provid(?:e|es|ed)|suppl(?:y|ies|ied)|given|passed|includ(?:e|es|ed)|sent|available\s+to\s+me|(?:don'?t|do\s+not)\s+have\s+access)\b/i;

const isInternal = (text: string) => {
  const plain = text.replace(/’/g, "'");
  return internalTerms.test(plain) && supplyWords.test(plain);
};

// Sentences with safety wording are never dropped whole; at most their opening clauses go.
const safetyWords =
  /\b(?:allerg\w*|label\w*|ingredient\w*|doctors?|medical\w*|pain\w*|injur\w*|stop\w*)\b/i;

/** Joins the clauses left after removing a leading one: "so always check" → "Always check". */
function tidy(clauses: string[]): string {
  const rest = clauses
    .join(", ")
    .trim()
    .replace(/^(?:so|and|but|then|therefore)\s+/i, "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/**
 * Removes sentences that talk about the model's inputs. When only one clause of a sentence does
 * ("Since no recipe catalog was provided, I used flexible meal ideas"), the rest is kept.
 */
export function withoutInternalWording(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept: string[] = [];
  for (const sentence of sentences) {
    if (!isInternal(sentence)) {
      kept.push(sentence);
      continue;
    }
    const clauses = sentence.split(/,\s+/);
    if (safetyWords.test(sentence)) {
      let start = 0;
      while (start < clauses.length && isInternal(clauses[start])) start++;
      const rest = clauses.slice(start);
      kept.push(start > 0 && rest.length && !rest.some(isInternal) ? tidy(rest) : sentence);
      continue;
    }
    // Keep the remainder only when it still reads as a sentence: a dropped final clause leaves a fragment.
    if (isInternal(clauses.at(-1) ?? "")) continue;
    const rest = clauses.filter((clause) => !isInternal(clause));
    if (rest.length) kept.push(tidy(rest));
  }
  return kept.join(" ").trim();
}

type DraftText = {
  rationale: string;
  assumptions: string[];
  meals: { guidance: string }[];
};

/** Cleans the model-written text of a plan draft before it is validated and shown. */
export function cleanDraftWording<T extends DraftText>(draft: T): T {
  return {
    ...draft,
    rationale:
      withoutInternalWording(draft.rationale) ||
      "This plan follows your goal and the preferences you shared.",
    assumptions: draft.assumptions.map(withoutInternalWording).filter(Boolean),
    meals: draft.meals.map((meal) => ({
      ...meal,
      guidance:
        withoutInternalWording(meal.guidance) ||
        "A flexible meal idea that fits your preferences; adjust it to what you have.",
    })),
  };
}
