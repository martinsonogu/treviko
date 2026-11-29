import { getTrainingState } from "@/lib/workouts/training-read";
import TrainingRefresh from "@/components/workouts/TrainingRefresh";
import { SessionUnavailableError } from "@/lib/auth/session";
import ReloadButton from "@/components/layout/ReloadButton";
import Link from "next/link";
import KivoAvatar from "@/components/coach/KivoAvatar";
import { getPageUser } from "@/lib/auth/page-user";
import { getCoachingView } from "@/lib/coaching/view";
import DailyDashboard from "@/components/coaching/DailyDashboard";
export function PublicLanding() {
  return (
    <div className="stack">
      <section className="hero coachingHero">
        <p className="eyebrow kivoByline">
          <KivoAvatar decorative />
          MEET KIVO · YOUR AI PERSONAL COACH
        </p>
        <h1>
          Stronger days.
          <br />
          <em>Food that fits.</em>
        </h1>
        <p>
          Meet Kivo, Treviko’s AI personal coach, with training first and nutrition when you want
          it. Build purposeful workouts around your goals and equipment, then adapt your plan as
          life changes.
        </p>
        <div className="chips">
          <Link className="button light" href="/signup">
            Get started →
          </Link>
          <Link className="button secondary" href="/training?view=library#training-library">
            Explore exercises
          </Link>
        </div>
      </section>
      <section className="coachingColumns">
        <article className="card cardbody">
          <p className="eyebrow">TRAIN WITH PURPOSE</p>
          <h2>A week you can work with.</h2>
          <p>
            Practical workouts using the equipment you have, with clear movement instructions and
            Kivo to help you adjust.
          </p>
        </article>
        <article className="card cardbody">
          <p className="eyebrow">EAT FOR YOUR LIFE</p>
          <h2>Your preferences belong here.</h2>
          <p>
            When you want nutrition coaching, plan meals around your tastes, dietary preferences and
            budget. Source-backed calculations stay separate from qualitative meal ideas.
          </p>
        </article>
      </section>
      <p className="notice">
        Your saved plan connects Home, Coach, Training and Nutrition. Review and confirm every plan
        change. General fitness and nutrition education; no medical diagnosis or treatment.
      </p>
    </div>
  );
}
export async function HomeContent() {
  let context;
  try {
    context = await getPageUser();
  } catch (error) {
    if (!(error instanceof SessionUnavailableError)) throw error;
    return (
      <section className="card cardbody">
        <h1>Let’s try that again.</h1>
        <p role="alert">We couldn’t check your session. Reload the page to reconnect.</p>
        <ReloadButton />
      </section>
    );
  }
  if (!context) return <PublicLanding />;
  let view;
  try {
    view = await getCoachingView(context);
  } catch {
    return (
      <section className="card cardbody">
        <h1>Kivo is here.</h1>
        <p role="alert">
          Your saved plan could not load. Check that the coaching-plan migration is applied, then
          reload.
        </p>
        <Link className="button" href="/coach">
          Talk to Kivo →
        </Link>
      </section>
    );
  }
  const training = await getTrainingState(context, view).catch(() => null);
  return (
    <>
      <TrainingRefresh timeZone={training?.timeZone} localDate={training?.localDate} />
      <DailyDashboard view={view} training={training} stateRevision={crypto.randomUUID()} />
    </>
  );
}
