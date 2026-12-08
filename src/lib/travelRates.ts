import type { WorkRegime } from "./workRegime";

/** Taxas fixas de deslocação. IVA 22% (Madeira). */
export const TRAVEL_RATES: Record<WorkRegime, { reference: string; price_excl_vat: number; vat_rate: number }> = {
  labor: { reference: "NR0763", price_excl_vat: 8.5,  vat_rate: 22 },
  after: { reference: "NR0905", price_excl_vat: 12.5, vat_rate: 22 },
};
