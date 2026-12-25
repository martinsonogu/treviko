import { Suspense } from "react";
import Link from "next/link";
import { requirePageUser } from "@/lib/auth/session";
import { getActivePlan } from "@/lib/coaching/service";
import { getProfile } from "@/lib/profile/service";
import ProfileEditor from "@/components/account/ProfileEditor";
type ProfilePageProps = { searchParams: Promise<{ step?: string | string[] }> };

async function Content({ searchParams }: ProfilePageProps) {
  const context = await requirePageUser("/profile");
  const [profile, plan] = await Promise.all([
    getProfile(context).catch(() => null),
    getActivePlan(context).catch(() => null),
  ]);
  if (!profile)
    return (
      <p className="notice" role="alert">
        Your profile could not load. Reload the page to try again.
      </p>
    );
  return (
    <ProfileEditor
      initial={
        (await searchParams).step === "equipment" ? { ...profile, onboardingStep: 2 } : profile
      }
      onboarding={false}
      hasTrainingProgramme={plan?.status === "active" && plan.payload.days.length > 0}
    />
  );
}
export default function Page({ searchParams }: ProfilePageProps) {
  return (
    <div className="stack">
      <header>
        <p className="eyebrow">YOUR TREVIKO</p>
        <h1>Your preferences.</h1>
        <p className="muted">Choose what fits your life. Optional details stay optional.</p>
        <Link className="textbutton" href="/settings">
          Account settings →
        </Link>
      </header>
      <Suspense fallback={<p role="status">Loading preferences…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
