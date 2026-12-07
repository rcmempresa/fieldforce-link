import { entryRegime, type WorkRegime } from "@/lib/workRegime";

export interface ServiceRate { category_id: string; service_type: string; regime: WorkRegime | string; reference: string | null; price_excl_vat: number; vat_rate: number }
export interface BillingEntry { user_id: string; duration_hours: number | null; work_regime?: string | null; start_time?: string | null }
export interface BillingLine { user_id: string; regime: WorkRegime; hours: number; service_type: string | null; reference: string | null; price: number | null; vat_rate: number; subtotal: number | null }

/** Finds the rate for a technician's category: first OT service type that has a price for this regime. */
export function findRate(rates: ServiceRate[], categoryId: string | null | undefined, serviceTypes: string[], regime: WorkRegime) {
  if (!categoryId) return null;
  for (const st of serviceTypes) {
    const r = rates.find((x) => x.category_id === categoryId && x.service_type === st && x.regime === regime);
    if (r) return r;
  }
  return null;
}

/** Groups sessions by technician + regime and values them with the technician's category rates. */
export function computeBilling(entries: BillingEntry[], categoryByUser: Record<string, string | undefined>, rates: ServiceRate[], serviceTypes: string[]) {
  const map = new Map<string, BillingLine>();
  for (const e of entries) {
    const hours = Number(e.duration_hours) || 0;
    if (hours <= 0) continue;
    const regime = entryRegime(e as any);
    const key = `${e.user_id}|${regime}`;
    let line = map.get(key);
    if (!line) {
      const r = findRate(rates, categoryByUser[e.user_id], serviceTypes, regime);
      line = { user_id: e.user_id, regime, hours: 0, service_type: r?.service_type ?? null, reference: r?.reference ?? null, price: r ? Number(r.price_excl_vat) : null, vat_rate: r ? Number(r.vat_rate) : 23, subtotal: null };
      map.set(key, line);
    }
    line.hours += hours;
  }
  const lines = [...map.values()].map((l) => ({ ...l, subtotal: l.price == null ? null : Math.round(l.hours * l.price * 100) / 100 }));
  const subtotal = lines.reduce((s, l) => s + (l.subtotal ?? 0), 0);
  const vat = lines.reduce((s, l) => s + ((l.subtotal ?? 0) * l.vat_rate) / 100, 0);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { lines, subtotal: r2(subtotal), vat: r2(vat), total: r2(subtotal + vat), missing: lines.some((l) => l.price == null) };
}
