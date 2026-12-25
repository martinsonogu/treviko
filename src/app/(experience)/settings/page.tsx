import { Suspense } from "react";
import { requirePageUser } from "@/lib/auth/session";
import { revalidatePath } from "next/cache";
import { getSettingsProfile, dismissBarbellNotice } from "@/lib/profile/service";
import SettingsOverview from "@/components/account/SettingsOverview";
import SettingsPanel from "@/components/account/SettingsPanel";
async function dismissNotice() {
  "use server";
  await dismissBarbellNotice(await requirePageUser("/settings"));
  revalidatePath("/settings");
}
async function SettingsContent() {
  const context = await requirePageUser("/settings");
  const settings = await getSettingsProfile(context).catch(() => null);
  return (
    <>
      <SettingsOverview
        profile={settings?.profile ?? null}
        dismissNotice={settings?.barbellNoticePending ? dismissNotice : undefined}
        email={context.email}
      />
      <SettingsPanel />
    </>
  );
}
export default function Page() {
  return (
    <div className="stack settingsLayout">
      <header className="settingsHeader">
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1>Profile &amp; settings</h1>
      </header>
      <Suspense fallback={<p role="status">Loading your profile…</p>}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
