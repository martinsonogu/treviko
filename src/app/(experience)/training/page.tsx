import { Suspense } from "react";
import TrainingExplorer from "@/components/training/TrainingExplorer";
import { getPageUser } from "@/lib/auth/page-user";
import AccountPlan from "@/components/coaching/AccountPlan";
async function Library({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const [user, query] = await Promise.all([getPageUser(), searchParams]);
  return (
    <details
      className="trainingPlanReference"
      id="training-library"
      open={!user || query.view === "library" || undefined}
    >
      <summary>Exercise library</summary>
      <div className="trainingReferenceBody">
        <TrainingExplorer />
      </div>
    </details>
  );
}
export default function Training({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  return (
    <div className="stack">
      <Suspense fallback={<p role="status">Loading your training plan…</p>}>
        <AccountPlan searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p role="status">Loading exercise library…</p>}>
        <Library searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
