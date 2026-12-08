import { entryRegime, type WorkRegime } from "@/lib/workRegime";

export interface ServiceRate { category_id: string; service_type: string; regime: WorkRegime | string; reference: string | null; price_excl_vat: number; vat_rate: number }
export interface BillingEntry { user_id: string; duration_hours: number | null; work_regime?: string | null; start_time?: string | null; service_type?: string | null }
/** Per-OT choice for a technician (from work_order_assignments). */
export interface AssignmentChoice { category_id?: string | null; service_type?: string | null }
export interface BillingLine { user_id: string; regime: WorkRegime; hours: number; category_id: string | null; service_type: string | null; reference: string | null; price: number | null; vat_rate: number; subtotal: number | null; needsCategory: boolean }

/**
 * Picks the technician's category + service type for this OT:
 * assignment choice -> only category -> first category priced for an OT type -> none.
 */
export function resolveRate(rates: ServiceRate[], userCategories: string[], otTypes: string[], regime: WorkRegime, choice?: AssignmentChoice, serviceCategories: Record<string, string> = {}, entryType?: string | null) {
  const chosenType = entryType || choice?.service_type || null;
  const types = chosenType ? [chosenType] : otTypes;
  let cats: string[];
  if (choice?.category_id) cats = [choice.category_id];
  else if (chosenType && serviceCategories[chosenType]) cats = [serviceCategories[chosenType]];
  else if (userCategories.length <= 1) cats = userCategories;
  else {
    const priced = userCategories.filter((c) => types.some((t) => rates.some((r) => r.category_id === c && r.service_type === t)));
    cats = priced.length === 1 ? priced : [];
    if (priced.length > 1) return { rate: null, category_id: null, needsCategory: true };
  }
  for (const c of cats) for (const t of types) {
    const r = rates.find((x) => x.category_id === c && x.service_type === t && x.regime === regime);
    if (r) return { rate: r, category_id: c, needsCategory: false };
  }
  return { rate: null, category_id: cats[0] ?? null, needsCategory: false };
}

export function computeBilling(
  entries: BillingEntry[], categoriesByUser: Record<string, string[] | undefined>, rates: ServiceRate[], otTypes: string[],
  choices: Record<string, AssignmentChoice | undefined> = {},
  serviceCategoriesByUser: Record<string, Record<string, string> | undefined> = {},
) {
  const map = new Map<string, BillingLine>();
  for (const e of entries) {
    const hours = Number(e.duration_hours) || 0;
    if (hours <= 0) continue;
    const regime = entryRegime(e as any);
    const key = `${e.user_id}|${regime}|${e.service_type ?? ""}`;
    let line = map.get(key);
    if (!line) {
      const { rate: r, category_id, needsCategory } = resolveRate(rates, categoriesByUser[e.user_id] ?? [], otTypes, regime, choices[e.user_id], serviceCategoriesByUser[e.user_id] ?? {}, e.service_type);
      line = { user_id: e.user_id, regime, hours: 0, category_id, service_type: r?.service_type ?? e.service_type ?? choices[e.user_id]?.service_type ?? null, reference: r?.reference ?? null, price: r ? Number(r.price_excl_vat) : null, vat_rate: r ? Number(r.vat_rate) : 23, subtotal: null, needsCategory };
      map.set(key, line);
    }
    line.hours += hours;
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const lines = [...map.values()].map((l) => ({ ...l, subtotal: l.price == null ? null : r2(l.hours * l.price) }));
  const subtotal = lines.reduce((s, l) => s + (l.subtotal ?? 0), 0);
  const vat = lines.reduce((s, l) => s + ((l.subtotal ?? 0) * l.vat_rate) / 100, 0);
  return { lines, subtotal: r2(subtotal), vat: r2(vat), total: r2(subtotal + vat), missing: lines.some((l) => l.price == null) };
}
