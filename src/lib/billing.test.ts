import { describe, it, expect } from "vitest";
import { computeBilling, type ServiceRate } from "./billing";

const rates: ServiceRate[] = [
  { category_id: "of", service_type: "repair_refrigeration", regime: "labor", reference: "NR0760", price_excl_vat: 35.5, vat_rate: 23 },
  { category_id: "of", service_type: "repair_refrigeration", regime: "after", reference: "NR0915", price_excl_vat: 36.5, vat_rate: 23 },
  { category_id: "aj", service_type: "repair_refrigeration", regime: "labor", reference: "NR0896", price_excl_vat: 28.95, vat_rate: 23 },
];

describe("computeBilling", () => {
  it("usa o preço laboral da categoria do técnico", () => {
    const b = computeBilling([{ user_id: "u1", duration_hours: 2, work_regime: "labor" }], { u1: "of" }, rates, ["repair_refrigeration"]);
    expect(b.lines[0].reference).toBe("NR0760");
    expect(b.subtotal).toBe(71);
    expect(b.total).toBe(87.33);
  });
  it("usa o preço pós-laboral numa sessão pós-laboral", () => {
    const b = computeBilling([{ user_id: "u1", duration_hours: 1, work_regime: "after" }], { u1: "of" }, rates, ["repair_refrigeration"]);
    expect(b.lines[0].price).toBe(36.5);
  });
  it("técnico sem categoria fica sem preço", () => {
    const b = computeBilling([{ user_id: "u2", duration_hours: 1, work_regime: "labor" }], {}, rates, ["repair_refrigeration"]);
    expect(b.lines[0].price).toBeNull();
    expect(b.missing).toBe(true);
  });
});
