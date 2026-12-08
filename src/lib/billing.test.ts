import { describe, it, expect } from "vitest";
import { computeBilling, type ServiceRate } from "./billing";

const rates: ServiceRate[] = [
  { category_id: "of", service_type: "repair_refrigeration", regime: "labor", reference: "NR0760", price_excl_vat: 35.5, vat_rate: 23 },
  { category_id: "of", service_type: "repair_refrigeration", regime: "after", reference: "NR0915", price_excl_vat: 36.5, vat_rate: 23 },
  { category_id: "aj", service_type: "repair_refrigeration", regime: "labor", reference: "NR0896", price_excl_vat: 28.95, vat_rate: 23 },
  { category_id: "aj", service_type: "repair_electrical", regime: "labor", reference: "NR0899", price_excl_vat: 23.5, vat_rate: 23 },
];
const RF = ["repair_refrigeration"];
const lab = (u: string, h = 1) => ({ user_id: u, duration_hours: h, work_regime: "labor" });

describe("computeBilling", () => {
  it("usa o preço laboral da única categoria do técnico", () => {
    const b = computeBilling([lab("u1", 2)], { u1: ["of"] }, rates, RF);
    expect(b.lines[0].reference).toBe("NR0760");
    expect(b.subtotal).toBe(71);
    expect(b.total).toBe(87.33);
  });
  it("usa o preço pós-laboral numa sessão pós-laboral", () => {
    const b = computeBilling([{ user_id: "u1", duration_hours: 1, work_regime: "after" }], { u1: ["of"] }, rates, RF);
    expect(b.lines[0].price).toBe(36.5);
  });
  it("técnico sem categoria fica sem preço", () => {
    const b = computeBilling([lab("u2")], {}, rates, RF);
    expect(b.lines[0].price).toBeNull();
  });
  it("categoria escolhida na OT prevalece", () => {
    const b = computeBilling([lab("u1")], { u1: ["of", "aj"] }, rates, RF, { u1: { category_id: "aj" } });
    expect(b.lines[0].reference).toBe("NR0896");
  });
  it("várias categorias com preço e sem escolha pede categoria", () => {
    const b = computeBilling([lab("u1")], { u1: ["of", "aj"] }, rates, RF);
    expect(b.lines[0].needsCategory).toBe(true);
    expect(b.lines[0].price).toBeNull();
  });
  it("várias categorias mas só uma com preço para o tipo usa essa", () => {
    const b = computeBilling([lab("u1")], { u1: ["of", "aj"] }, rates, ["repair_electrical"]);
    expect(b.lines[0].reference).toBe("NR0899");
  });
  it("tipo de serviço escolhido para o técnico prevalece", () => {
    const b = computeBilling([lab("u1")], { u1: ["aj"] }, rates, ["repair_refrigeration", "repair_electrical"], { u1: { service_type: "repair_electrical" } });
    expect(b.lines[0].reference).toBe("NR0899");
  });
  it("categoria do técnico para o serviço escolhido é usada automaticamente", () => {
    const sc = { u1: { repair_refrigeration: "aj", repair_electrical: "of" } };
    const b = computeBilling([lab("u1")], { u1: ["of", "aj"] }, rates, RF, { u1: { service_type: "repair_refrigeration" } }, sc);
    expect(b.lines[0].reference).toBe("NR0896");
    expect(b.lines[0].needsCategory).toBe(false);
  });
  it("serviço indicado na sessão prevalece sobre o da OT", () => {
    const sc = { u1: { repair_refrigeration: "of", repair_electrical: "aj" } };
    const b = computeBilling([{ ...lab("u1"), service_type: "repair_electrical" }, lab("u1", 2)], { u1: ["of", "aj"] }, rates, RF, { u1: { service_type: "repair_refrigeration" } }, sc);
    expect(b.lines.map((l) => l.reference).sort()).toEqual(["NR0760", "NR0899"]);
  });
});
