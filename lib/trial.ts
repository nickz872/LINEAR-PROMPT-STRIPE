const day = 86_400_000;
export const trialDays = 14;
export const trialProjects = 5;

export function trialWindow(created: string, now: number) {
  const start = Date.parse(created);
  const end = start + trialDays * day;
  return {
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    daysLeft: Math.max(0, Math.min(trialDays, Math.ceil((end - now) / day))),
  };
}
