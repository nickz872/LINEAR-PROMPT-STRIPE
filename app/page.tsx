import { isAuthConfigured } from "@/lib/supabase/config";
import { ProjectTabs } from "@/components/project-tabs";
import { createClient } from "@/lib/supabase/server";
import { AuthScreen } from "./auth-screen";
import { HealthBadge } from "./health-badge";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  if (!isAuthConfigured()) {
    return (
      <main className="grid min-h-dvh place-items-center px-5 py-12">
        <section className="w-full max-w-lg rounded-[2rem] bg-white p-10 shadow-xl">
          <h1 className="text-3xl font-semibold tracking-tight">Linear Prompt Stripe</h1>
          <p role="status" className="mt-4 text-slate-700">
            Sign-in is unavailable. This deployment needs a Supabase connection before you can open your projects.
          </p>
        </section>
      </main>
    );
  }

  const supabase = await createClient({ readOnly: true });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await searchParams;

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full min-w-0 max-w-3xl overflow-hidden rounded-[2rem] bg-white shadow-2xl shadow-blue-950/25">
        <div className="px-7 py-10 sm:px-14 sm:py-14">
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
