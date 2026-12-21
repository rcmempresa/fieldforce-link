import { describe, expect, it } from "vitest";
import { equipmentMatchesLocation } from "./locations";

describe("equipamentos por local", () => {
  it("sem local escolhido mostra todos", () => {
    expect(equipmentMatchesLocation({ location_id: "hotel-a" }, null)).toBe(true);
  });
  it("inclui os equipamentos do local escolhido", () => {
    expect(equipmentMatchesLocation({ location_id: "hotel-a" }, "hotel-a")).toBe(true);
  });
  it("inclui equipamentos ainda sem local", () => {
    expect(equipmentMatchesLocation({ location_id: null }, "hotel-a")).toBe(true);
  });
  it("exclui equipamentos de outro local", () => {
    expect(equipmentMatchesLocation({ location_id: "hotel-b" }, "hotel-a")).toBe(false);
  });
});