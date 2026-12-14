import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { StudyPlanForm } from "@/components/study-plan-form";
import { getCurrentAccountUser } from "@/lib/auth";
import { getCachedSettingsDataForUser } from "@/lib/materials";
import { todayInIndia } from "@/lib/study-plan";

export const metadata = {
  title: "Study plan",
  robots: { index: false, follow: false },
};

export default async function OnboardingPage() {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  const settings = await getCachedSettingsDataForUser(user.id);
  return (
    <AppShell title="Study plan" description="Personalise your preparation">
      <StudyPlanForm
        key={user.id}
        owner={user.id}
        today={todayInIndia()}
        settings={settings}
      />
    </AppShell>
  );
}
