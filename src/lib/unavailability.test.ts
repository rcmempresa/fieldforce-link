import { describe, expect, it } from "vitest";
import { findBlock, type Unavailability } from "./unavailability";

const list: Unavailability[] = [
  { id: "1", user_id: "a", start_date: "2026-12-01", end_date: "2026-12-05", reason: "ferias", notes: null },
];
describe("findBlock", () => {
  it("blocks the first and last day inclusive", () => {
    expect(findBlock(list, "a", "2026-12-01")?.reason).toBe("ferias");
    expect(findBlock(list, "a", "2026-12-05")?.reason).toBe("ferias");
  });
  it("does not block the day after or another technician", () => {
    expect(findBlock(list, "a", "2026-12-06")).toBeUndefined();
    expect(findBlock(list, "b", "2026-12-03")).toBeUndefined();
  });
});

describe("blocked technicians", () => {
  it("are hidden from the available list unless already chosen", async () => {
    const { blockedUserIds, hideBlocked } = await import("./unavailability");
    const blocked = blockedUserIds(list, "2026-12-03");
    const emps = [{ id: "a" }, { id: "b" }];
    expect(hideBlocked(emps, blocked).map((e) => e.id)).toEqual(["b"]);
    expect(hideBlocked(emps, blocked, ["a"]).map((e) => e.id)).toEqual(["a", "b"]);
  });
});

describe("blockLabel", () => {
  it("labels a blocked technician and leaves free ones selectable", async () => {
    const { blockLabel } = await import("./unavailability");
    expect(blockLabel(list, "a", "2026-12-02")).toBe("🏖️ Férias — bloqueado");
    expect(blockLabel(list, "b", "2026-12-02")).toBeNull();
  });
});

describe("blockedTechsMessage", () => {
  it("names the first chosen technician blocked on the day and ignores free days", async () => {
    const { blockedTechsMessage } = await import("./unavailability");
    const list = [{ id: "1", user_id: "d", start_date: "2026-12-01", end_date: "2026-12-03", reason: "ferias" as const, notes: null }];
    const name = (id: string) => ({ d: "Duarte", e: "Eduardo" } as Record<string, string>)[id];
    expect(blockedTechsMessage(list, ["e", "d"], "2026-12-02", name)).toBe("Duarte está em férias nesse dia — escolha outro técnico ou outra data.");
    expect(blockedTechsMessage(list, ["d"], "2026-12-04", name)).toBeNull();
    expect(blockedTechsMessage(list, ["e"], "2026-12-02", name)).toBeNull();
  });
});

describe("pending requests", () => {
  it("only approved unavailabilities block a technician", async () => {
    const { findBlock, blockedUserIds } = await import("./unavailability");
    const base = { reason: "ferias" as const, notes: null, start_date: "2026-12-01", end_date: "2026-12-03" };
    const list = [
      { ...base, id: "1", user_id: "a", status: "pending" as const },
      { ...base, id: "2", user_id: "b", status: "rejected" as const },
      { ...base, id: "3", user_id: "c", status: "approved" as const },
    ];
    expect(findBlock(list, "a", "2026-12-02")).toBeUndefined();
    expect(findBlock(list, "b", "2026-12-02")).toBeUndefined();
    expect([...blockedUserIds(list, "2026-12-02")]).toEqual(["c"]);
  });
});
