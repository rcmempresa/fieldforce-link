import { describe, expect, it } from "vitest";
import { equipmentMatchesLocation, workOrderMatchesLocation } from "./locations";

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
describe("OTs por local", () => {
  it("Todas as OTs inclui OTs com e sem local", () => {
    expect(workOrderMatchesLocation("hotel-a", "all")).toBe(true);
    expect(workOrderMatchesLocation(null, "all")).toBe(true);
  });

  it("um local inclui apenas as suas OTs", () => {
    expect(workOrderMatchesLocation("hotel-a", "hotel-a")).toBe(true);
    expect(workOrderMatchesLocation("hotel-b", "hotel-a")).toBe(false);
    expect(workOrderMatchesLocation(null, "hotel-a")).toBe(false);
  });

  it("Sem local definido inclui apenas OTs sem local", () => {
    expect(workOrderMatchesLocation(null, "none")).toBe(true);
    expect(workOrderMatchesLocation(undefined, "none")).toBe(true);
    expect(workOrderMatchesLocation("hotel-a", "none")).toBe(false);
  });
});
