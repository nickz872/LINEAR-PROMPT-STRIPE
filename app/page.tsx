import { ProjectTabs } from "@/components/project-tabs";
import { createClient } from "@/lib/supabase/server";
import { AuthScreen } from "./auth-screen";
import { HealthBadge } from "./health-badge";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const supabase = await createClient({ readOnly: true });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await searchParams;

  return (
    <main className="grid min-h-dvh grid-cols-1 place-items-center px-2 py-3 sm:px-5 sm:py-12">
      <div className="w-full min-w-0 max-w-3xl wrap-anywhere rounded-3xl sm:rounded-[2rem] bg-white shadow-2xl shadow-blue-950/25">
        <div className={user ? "workspace-header px-4 py-5 sm:px-14 sm:py-8" : "px-6 py-9 sm:px-14 sm:py-14"}>
          <h1 className="max-w-[12ch] text-4xl leading-[1.04] font-semibold tracking-[-0.055em] sm:text-6xl">
            Linear Prompt Stripe
          </h1>
          <AuthScreen
            key={user?.id ?? "signed-out"}
            signedIn={!!user}
            email={user?.email}
            callbackFailed={error === "auth_callback"}
          />
        </div>
        {user && <ProjectTabs key={user.id} />}
        <div className="border-t border-slate-200 px-7 py-5 sm:px-14">
          <HealthBadge />
        </div>
      </div>
    </main>
  );
}
