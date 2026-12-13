import CurrentWorkout from "@/components/workouts/CurrentWorkout";
import type { TrainingState } from "@/lib/workouts/training-state";
import Link from "next/link";
import KivoAvatar from "@/components/coach/KivoAvatar";
import { displayNutrient } from "@/lib/nutrition/calculations";
import type { CoachingView } from "@/lib/coaching/view";
import PlanPreview from "./PlanPreview";
import type { PlanScope } from "@/lib/coaching/scope";
export function coachLink(prompt: string, scope?: PlanScope) {
  return `/coach?plan=1&prompt=${encodeURIComponent(prompt)}${scope ? `&scope=${scope}` : ""}#plan-workspace`;
}
export function PreferenceReview({ view }: { view: CoachingView }) {
  return view.planNeedsReview ? (
    <p className="notice" role="status">
      Review this plan with your current preferences and available exercise options.{" "}
      <Link
        className="textbutton"
        href={coachLink(
          "Review my saved plan against my current preferences and propose suitable changes.",
        )}
      >
        Review my plan with Kivo →
      </Link>
    </p>
  ) : null;
}
export function NoPlan({ setupIncomplete }: { setupIncomplete: boolean }) {
  return (
    <section className="hero coachingHero">
      <p className="eyebrow kivoByline">
        <KivoAvatar decorative />
        KIVO · YOUR AI PERSONAL COACH
      </p>
      <h2>Create your training plan</h2>
      <p>
        Purposeful workouts around your goal, equipment and available time. Review your plan before
        saving it. Add nutrition coaching whenever you choose.
      </p>
      <div className="chips">
        <Link
          className="button light"
          href={
            setupIncomplete
              ? "/onboarding"
              : coachLink(
                  "Create my workout programme around my saved goal, equipment and available time.",
                  "training_only",
                )
          }
        >
          Create my training plan →
        </Link>
        <Link className="button secondary" href="/coach">
          Talk to Kivo
        </Link>
      </div>
    </section>
  );
}
function TrainingToday({ state, stateRevision }: { state: TrainingState; stateRevision?: string }) {
  return (
    <article className="card cardbody">
      <p className="eyebrow">TODAY’S TRAINING · {state.schedule.weekday}</p>
      <CurrentWorkout state={state} stateRevision={stateRevision} />
    </article>
  );
}
export function NutritionToday({ view }: { view: CoachingView }) {
  return (
    <article className="card cardbody dailyCard">
      <p className="eyebrow">TODAY’S NUTRITION · DAILY TEMPLATE</p>
      <h2>Meals that fit your day.</h2>
      <p className="muted">
        {view.dietaryPattern === "unspecified"
          ? "No dietary pattern specified"
          : `Saved preference: ${view.dietaryPattern}`}
        . Review ingredients for suitability.
      </p>
      {view.meals.length ? (
        <ul className="mealNames">
          {view.meals.map((m) => (
            <li key={m.slot}>
              {m.name}
              {m.compatible === false ? " · needs review" : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p>No saved meals yet.</p>
      )}
      <p className="muted">
        Energy: {displayNutrient(view.totals.energyKcal, "kcal")} · Protein:{" "}
        {displayNutrient(view.totals.proteinG, "g")}. Calculated only where every meal has source
        data.
      </p>
      <Link className="button" href="/nutrition#my-meals">
        View today’s meals →
      </Link>
    </article>
  );
}
export default function DailyDashboard({
  view,
  training,
  stateRevision,
}: {
  view: CoachingView;
  training: TrainingState | null;
  stateRevision?: string;
}) {
  const workoutCard = !training ? (
    <TrainingUnavailable />
  ) : training.primary.kind === "no_plan" ? (
    <NoPlan setupIncomplete={view.trainingSetupIncomplete} />
  ) : (
    <TrainingToday state={training} stateRevision={stateRevision} />
  );
  return (
    <div className="stack">
      <header className="dailyWelcome">
        <h1>
          {view.greeting}
          {view.displayName ? `, ${view.displayName}` : ""}.
        </h1>
        {view.plan?.payload.days.length ? (
          <p className="muted">
            Training goal:{" "}
            {(view.plan.payload.trainingGoal ?? view.plan.payload.primaryGoal).replaceAll("_", " ")}
            .
          </p>
        ) : null}
      </header>
      {workoutCard}
      <PreferenceReview view={view} />
      {view.trainingSetupIncomplete && (
        <p className="notice">
          <Link className="textbutton" href="/onboarding">
            Finish setup →
          </Link>
        </p>
      )}
      <section className="card cardbody stack">
        <h2 className="kivoByline">
          <KivoAvatar decorative />
          What’s changed today?
        </h2>
        <div className="promptGrid">
          {[
            "I only have thirty minutes today.",
            "Can we train shoulders instead?",
            "Suggest a cheaper dinner.",
            "I feel sore from yesterday’s workout.",
          ].map((prompt) => (
            <Link
              className="promptCard"
              key={prompt}
              href={coachLink(
                prompt,
                prompt.includes("dinner") ? "nutrition_only" : "training_only",
              )}
            >
              {prompt}
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </section>
      {view.meals.length ? (
        <NutritionToday view={view} />
      ) : (
        view.plan && (
          <Link className="textbutton" href="/nutrition">
            Explore nutrition coaching →
          </Link>
        )
      )}
      {view.plan && (
        <Link className="textbutton" href="/progress">
          View Progress →
        </Link>
      )}
    </div>
  );
}
function TrainingUnavailable() {
  return (
    <p className="notice" role="alert">
      Your workout status could not load. <Link href="/training">Open Training to retry.</Link>
    </p>
  );
}
export function TrainingPlan({
  view,
  reference = false,
}: {
  view: CoachingView;
  reference?: boolean;
}) {
  const Heading = reference ? "h2" : "h1";
  return (
    <section id="my-training-plan" className="stack">
      <Heading>My training plan</Heading>
      <PreferenceReview view={view} />
      {view.plan?.payload.days.length ? (
        <>
          <PlanPreview payload={view.plan.payload} section="training" />
          <Link
            className="textbutton"
            href={coachLink(
              "Propose equipment-compatible substitutions or adjust one workout in my saved plan.",
            )}
          >
            Ask Kivo to review my programme →
          </Link>
        </>
      ) : (
        <NoPlan setupIncomplete={view.trainingSetupIncomplete} />
      )}
    </section>
  );
}
export function NutritionPlan({ view }: { view: CoachingView }) {
  return (
    <section id="my-meals" className="stack">
      <div className="sectionheading">
        <h2>My meal plan</h2>
        {view.plan && (
          <span className="pill">{view.plan.payload.primaryGoal.replaceAll("_", " ")}</span>
        )}
      </div>
      <PreferenceReview view={view} />
      {!view.meals.length ? (
        <article className="card cardbody">
          <h3>Nutrition coaching, when you want it.</h3>
          <p>Your workouts can stay as they are while Kivo helps plan meals around your goal.</p>
          <Link
            className="button"
            href={coachLink(
              "Plan varied daily meals to support my goal and training.",
              "nutrition_only",
            )}
          >
            Plan my meals →
          </Link>
        </article>
      ) : (
        <>
          {view.plan?.payload.trainingGoal &&
            view.plan.payload.nutritionGoal &&
            view.plan.payload.trainingGoal !== view.plan.payload.nutritionGoal && (
              <p className="notice">
                Training goal: {view.plan.payload.trainingGoal.replaceAll("_", " ")}. Your
                separately requested nutrition goal:{" "}
                {view.plan.payload.nutritionGoal.replaceAll("_", " ")}.
              </p>
            )}
          <p className="muted">
            Your daily meals support{" "}
            {(
              view.plan?.payload.nutritionGoal ??
              view.plan?.payload.primaryGoal ??
              "general_fitness"
            ).replaceAll("_", " ")}
            . This template repeats each day. Dietary preference: {view.dietaryPattern}. Meal ideas
            need individual ingredient review; Recipe ingredients are checked against your current
            saved restrictions.
          </p>
          <div className="coachingColumns">
            {view.meals.map((meal) => (
              <article className="card cardbody stack" key={meal.slot}>
                <p className="eyebrow">MEAL {meal.slot}</p>
                <h3>{meal.name}</h3>
                <p>{meal.guidance}</p>
                {meal.compatible === false && (
                  <p className="notice" role="alert">
                    This recipe no longer matches your preferences. Ask Kivo for a replacement.
                  </p>
                )}
                {meal.nutrition ? (
                  <>
                    <p>
                      Calculated per serving:{" "}
                      {displayNutrient(meal.nutrition.perServing.energyKcal, "kcal")} · Protein{" "}
                      {displayNutrient(meal.nutrition.perServing.proteinG, "g")} · Carbohydrate{" "}
                      {displayNutrient(meal.nutrition.perServing.carbohydrateG, "g")} · Fat{" "}
                      {displayNutrient(meal.nutrition.perServing.fatG, "g")}
                    </p>
                    <p className="muted">
                      {meal.nutrition.sourceMode === "fixture"
                        ? "Development source snapshot / recipe example, not verified production nutrition coverage."
                        : "Calculated from listed source ingredients. Preparation and substitutions affect totals."}
                    </p>
                    <details>
                      <summary>Ingredients, method &amp; sources</summary>
                      <ul>
                        {meal.recipe?.ingredients.map((item) => (
                          <li key={item.foodId}>
                            {view.shopping.find((f) => f.foodId === item.foodId)?.name ??
                              item.foodId}{" "}
                            · {Math.round(item.grams / meal.recipe!.servings)} g per serving
                          </li>
                        ))}
                      </ul>
                      <ol>
                        {meal.recipe?.instructions.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                      {meal.sourceUrls.map((url, i) => (
                        <p key={i}>
                          <a href={url} target="_blank" rel="noreferrer">
                            USDA source record {i + 1}
                          </a>
                        </p>
                      ))}
                    </details>
                  </>
                ) : (
                  <p className="notice">
                    Nutritional values unavailable. This qualitative idea is not a verified recipe
                    or a complete nutritional assessment.
                  </p>
                )}
                <Link
                  className="textbutton"
                  href={coachLink(
                    `Propose a suitable alternative to meal ${meal.slot} (${meal.name}) in my saved daily plan.`,
                    "nutrition_only",
                  )}
                >
                  Suggest a substitution →
                </Link>
              </article>
            ))}
          </div>
          <article className="card cardbody stack">
            <h3>Shopping list · one day</h3>
            {view.shopping.length ? (
              <ul>
                {view.shopping.map((food) => (
                  <li key={food.foodId}>
                    {food.name} · {Math.round(food.grams)} g
                    {food.fixture ? " · development snapshot" : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                Ingredient quantities are unavailable for qualitative meal ideas. Ask Kivo to refine
                your meals; review individual ingredients before shopping.
              </p>
            )}
            <p className="muted">
              Only known recipe ingredients are listed. Qualitative meals, seasonings and pantry
              additions are not included. No live grocery prices or budget-fit guarantee.
            </p>
          </article>
          <p className="notice">
            Check labels and cross-contact risks, especially with allergies. No meal is guaranteed
            allergen-free.
          </p>
        </>
      )}
    </section>
  );
}
