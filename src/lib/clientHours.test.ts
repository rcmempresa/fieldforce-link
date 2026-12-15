import { describe, it, expect } from "vitest";
import { computeClientHoursStats } from "./clientHours";

const now = new Date(2026, 11, 14, 12, 0, 0);
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).toISOString();
const wos = [{ id: "a", reference: "OT-1", title: "A" }, { id: "b", reference: "OT-2", title: "B" }];

describe("computeClientHoursStats", () => {
  it("agrupa as horas pelo mês em que o trabalho foi feito", () => {
    const s = computeClientHoursStats(wos, [
      { work_order_id: "a", duration_hours: 2, start_time: at(2026, 12, 3), work_regime: "labor" },
      { work_order_id: "a", duration_hours: 1.5, start_time: at(2026, 11, 28), work_regime: "labor" },
      { work_order_id: "b", duration_hours: 3, start_time: at(2026, 11, 2), work_regime: "after" },
    ], now);
    expect(s.thisMonth).toBe(2);
    expect(s.monthlyHistory[0]).toMatchObject({ hours: 2, labor: 2, after: 0 });
    expect(s.monthlyHistory[1]).toMatchObject({ hours: 4.5, labor: 1.5, after: 3 });
    expect(s.monthlyHistory).toHaveLength(12);
  });

  it("separa laboral e pós-laboral e soma por OT", () => {
    const s = computeClientHoursStats(wos, [
      { work_order_id: "a", duration_hours: 5, start_time: at(2026, 12, 10), work_regime: "labor" },
      { work_order_id: "a", duration_hours: 1, start_time: at(2026, 12, 10, 21), work_regime: "after" },
    ], now);
    expect(s.totalLabor).toBe(5);
    expect(s.totalAfter).toBe(1);
    expect(s.byWorkOrder.a.hours).toBe(6);
    expect(s.byWorkOrder.b).toBeUndefined();
  });

  it("conta hoje e a semana, e ignora sessões de OTs de outro cliente", () => {
    const s = computeClientHoursStats(wos, [
      { work_order_id: "a", duration_hours: 1, start_time: at(2026, 12, 14, 9), work_regime: "labor" },
      { work_order_id: "x", duration_hours: 9, start_time: at(2026, 12, 14, 9), work_regime: "labor" },
    ], now);
    expect(s.today).toBe(1);
    expect(s.thisWeek).toBe(1);
    expect(s.thisMonth).toBe(1);
  });
});
