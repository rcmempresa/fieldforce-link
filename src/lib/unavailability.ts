export type UnavailabilityReason = "ferias" | "baixa" | "folga" | "feriado" | "outro";

export interface Unavailability {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string;
  reason: UnavailabilityReason;
  notes: string | null;
}

export const UNAVAILABILITY_REASONS: { value: UnavailabilityReason; label: string; phrase: string; icon: string }[] = [
  { value: "ferias", label: "Férias", phrase: "em férias", icon: "🏖️" },
  { value: "baixa", label: "Baixa médica", phrase: "de baixa médica", icon: "🏥" },
  { value: "folga", label: "Folga", phrase: "de folga", icon: "🛌" },
  { value: "feriado", label: "Feriado", phrase: "de feriado", icon: "📅" },
  { value: "outro", label: "Outro", phrase: "indisponível", icon: "⛔" },
];

export const reasonInfo = (r: string) =>
  UNAVAILABILITY_REASONS.find((x) => x.value === r) ?? UNAVAILABILITY_REASONS[4];

/** Local YYYY-MM-DD for a Date or a datetime-local string. */
export const toDay = (d: Date | string) => {
  if (typeof d === "string") return d.slice(0, 10);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** First block covering `day` (inclusive range) for the user, if any. */
export const findBlock = (list: Unavailability[], userId: string, day: string) =>
  list.find((u) => u.user_id === userId && u.start_date <= day && u.end_date >= day);

/** Ids of users blocked on `day` (YYYY-MM-DD). */
export const blockedUserIds = (list: Unavailability[], day: string) =>
  new Set(list.filter((u) => u.start_date <= day && u.end_date >= day).map((u) => u.user_id));

/** Label for a technician blocked on the day, e.g. "🏖️ Férias — bloqueado", or null. */
export const blockLabel = (list: Unavailability[], userId: string, day: string) => {
  const b = findBlock(list, userId, day);
  return b ? `${reasonInfo(b.reason).icon} ${reasonInfo(b.reason).label} — bloqueado` : null;
};

/** Keep employees who are free on the day, plus any already chosen ones. */
export const hideBlocked = <T extends { id: string }>(employees: T[], blocked: Set<string>, keepIds: string[] = []) =>
  employees.filter((e) => !blocked.has(e.id) || keepIds.includes(e.id));

/** Fetches users blocked on the local day of `date`. */
export async function getBlockedUserIds(date: Date): Promise<Set<string>> {
  const { supabase } = await import("@/integrations/supabase/client");
  const day = toDay(date);
  const { data } = await supabase.from("profile_unavailabilities")
    .select("user_id, start_date, end_date").lte("start_date", day).gte("end_date", day);
  return new Set((data ?? []).map((u) => u.user_id));
}
