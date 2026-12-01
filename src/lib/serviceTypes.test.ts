import { describe, it, expect } from "vitest";
import { SERVICE_TYPE_OPTIONS, countServiceTypes, legacyServiceType, serviceTypesText } from "./serviceTypes";

describe("service types", () => {
  it("offers Garantia plus the 9 new types and none of the old ones", () => {
    const labels = SERVICE_TYPE_OPTIONS.map((o) => o.label);
    expect(labels).toHaveLength(10);
    expect(labels).toContain("Garantia");
    expect(labels).not.toContain("Reparação");
    expect(labels).not.toContain("Manutenção");
    expect(labels).not.toContain("Instalação");
  });
  it("keeps old OTs with their old name", () => {
    expect(serviceTypesText({ service_types: [], service_type: "maintenance" })).toBe("Manutenção");
    expect(serviceTypesText({ service_types: ["repair"] })).toBe("Reparação");
  });
  it("counts an OT with two types in both", () => {
    const c = countServiceTypes([{ service_types: ["install_ac", "warranty"] }, { service_types: ["warranty"] }]);
    expect(c).toEqual({ "Instalação de ar-condicionado": 1, Garantia: 2 });
  });
  it("maps new types to a compatible old value", () => {
    expect(legacyServiceType(["install_heat_pump"])).toBe("installation");
    expect(legacyServiceType(["repair_electrical"])).toBe("repair");
    expect(legacyServiceType(["warranty"])).toBe("warranty");
  });
});
