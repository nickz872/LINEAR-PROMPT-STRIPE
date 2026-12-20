import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { trialDays, trialProjects, trialWindow } from "@/lib/trial";

export const metadata = { title: "Account & subscription | Linear Prompt Stripe" };

const date = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
});

export default async function AccountPage() {
  const db = await createClient({ readOnly: true });
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/");

  const trial = trialWindow(user.created_at, Date.now());
  const [subscription, projects, usage] = await Promise.all([
    db.from("subscriptions").select("status,current_period_end")
      .eq("user_id", user.id).maybeSingle(),
    db.from("projects").select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    db.from("projects").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).gte("created_at", trial.start).lt("created_at", trial.end),
  ]);

  const used = usage.count === null ? null : Math.min(usage.count, trialProjects);
  const expired = trial.daysLeft === 0;
  const status = subscription.data?.status?.replaceAll("_", " ");
  const periodEnd = subscription.data?.current_period_end;
  const failed = subscription.error || projects.error || usage.error;
  const remaining = used === null ? null : expired ? 0 : trialProjects - used;

  return (
    <main className="grid min-h-dvh grid-cols-1 place-items-center px-2 py-3 sm:px-6 sm:py-10">
      <article className="w-full min-w-0 max-w-xl space-y-6 rounded-[1.75rem] bg-white p-5 wrap-anywhere shadow-2xl shadow-blue-950/25 sm:p-9">
        <header>
          <a href="/app" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
            <span aria-hidden="true">←</span> Back to projects
          </a>
          <h1 className="mt-2 text-[clamp(1.5rem,6vw,2rem)] leading-tight font-bold tracking-tight">Account &amp; subscription</h1>
          <p className="mt-1 text-sm text-slate-600">{user.email}</p>
        </header>

        <section aria-labelledby="trial" className="rounded-3xl bg-linear-to-br from-blue-500 via-blue-700 to-blue-900 p-5 text-white shadow-lg shadow-blue-900/15 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="trial" className="font-semibold">{trialDays}-day free trial</h2>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/30">
              {expired ? "Ended" : used === trialProjects ? "All projects used" :
                trial.daysLeft === 1 ? "1 day left" : trial.daysLeft + " days left"}
            </span>
          </div>
          <p className="mt-5 text-2xl font-bold tracking-tight">
            {remaining === null ? "Usage unavailable" :
              remaining + (remaining === 1 ? " free project left" : " free projects left")}
          </p>
          {used !== null && <>
            <div role="meter" aria-label="Free projects used" aria-valuenow={used} aria-valuemin={0}
              aria-valuemax={trialProjects} className="mt-3 flex gap-1.5">
              {Array.from({ length: trialProjects }, (_, i) =>
                <span key={i} className={"h-2 flex-1 rounded-full " + (i < used ? "bg-white" : "bg-white/25")} />)}
            </div>
            <p className="mt-2 text-sm">{used} of {trialProjects} free projects used</p>
          </>}
          <p className="mt-4 border-t border-white/25 pt-3 text-sm text-blue-50">
            {expired ? "Ended" : "Ends"} <time dateTime={trial.end}>{date.format(new Date(trial.end))} UTC</time>
          </p>
        </section>

        <dl className="space-y-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-slate-600">Saved projects</dt>
            <dd className="font-semibold">{projects.count ?? "Unavailable"}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-slate-600">Subscription</dt>
            <dd className="font-semibold capitalize">{subscription.error ? "Unavailable" : status || "No paid plan"}</dd>
          </div>
          {periodEnd && <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-slate-600">Current period ends</dt>
            <dd>{date.format(new Date(periodEnd))} UTC</dd>
          </div>}
        </dl>
        {failed && <p role="alert" className="text-sm text-red-800">
          Some account details couldn’t load. <a href="/account" className="underline">Try again</a>
        </p>}

        <section aria-labelledby="personal" className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="personal" className="text-xl font-semibold">Personal</h2>
            <span className="text-2xl font-bold tracking-tight text-blue-800">$10</span>
          </div>
          <p className="mt-2 font-semibold">50 prompt sets for personal use</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">Each set includes one Seed Contract and all 10 milestone prompts for one project.</p>
        </section>
        <p className="text-xs leading-relaxed text-slate-600">The trial starts at signup. Usage counts saved projects created during the first {trialDays} days. Viewing this page won’t start a subscription or charge you.</p>
      </article>
    </main>
  );
}
