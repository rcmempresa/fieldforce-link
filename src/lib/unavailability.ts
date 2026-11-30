export type UnavailabilityReason = "ferias" | "baixa" | "folga" | "feriado" | "outro";

export interface Unavailability {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string;
  reason: UnavailabilityReason;
  notes: string | null;
  status?: "pending" | "approved" | "rejected";
  review_note?: string | null;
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
export const isApproved = (u: Unavailability) => (u.status ?? "approved") === "approved";

export const findBlock = (list: Unavailability[], userId: string, day: string) =>
  list.find((u) => isApproved(u) && u.user_id === userId && u.start_date <= day && u.end_date >= day);

/** Ids of users blocked on `day` (YYYY-MM-DD). */
export const blockedUserIds = (list: Unavailability[], day: string) =>
  new Set(list.filter((u) => isApproved(u) && u.start_date <= day && u.end_date >= day).map((u) => u.user_id));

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
    .select("user_id, start_date, end_date").eq("status", "approved").lte("start_date", day).gte("end_date", day);
  return new Set((data ?? []).map((u) => u.user_id));
}

/** Event fired after unavailabilities change so open pages reload them. */
export const UNAVAILABILITY_CHANGED = "unavailability-changed";
export const notifyUnavailabilityChanged = () => window.dispatchEvent(new Event(UNAVAILABILITY_CHANGED));

/** Message for the first chosen technician blocked on `day`, or null. */
export const blockedTechsMessage = (
  list: Unavailability[], ids: string[], day: string, nameOf: (id: string) => string | undefined,
) => {
  for (const id of ids) {
    const b = findBlock(list, id, day);
    if (b) return `${nameOf(id) || "Técnico"} está ${reasonInfo(b.reason).phrase} nesse dia — escolha outro técnico ou outra data.`;
  }
  return null;
};

/** Fresh check against the database before saving an OT with date + technicians. */
export async function checkBlockedTechs(
  date: string | Date | null | undefined, ids: string[], nameOf: (id: string) => string | undefined,
): Promise<string | null> {
  if (!date || ids.length === 0) return null;
  const { supabase } = await import("@/integrations/supabase/client");
  const day = toDay(typeof date === "string" ? new Date(date) : date);
  const { data } = await supabase.from("profile_unavailabilities")
    .select("id, user_id, start_date, end_date, reason, notes")
    .in("user_id", ids).eq("status", "approved").lte("start_date", day).gte("end_date", day);
  return blockedTechsMessage((data ?? []) as Unavailability[], ids, day, nameOf);
}
