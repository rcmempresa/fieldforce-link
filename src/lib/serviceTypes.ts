export const SERVICE_TYPE_OPTIONS = [
  { code: "warranty", label: "Garantia" },
  { code: "labor", label: "Cedência de mão de obra" },
  { code: "install_ac", label: "Instalação de ar-condicionado" },
  { code: "install_heat_pump", label: "Instalação de bomba calor AQS" },
  { code: "repair_appliances", label: "Reparação de eletrodomésticos" },
  { code: "repair_industrial", label: "Reparação de equipamentos industriais" },
  { code: "repair_refrigeration", label: "Reparação de equipamentos de refrigeração" },
  { code: "repair_electrical", label: "Reparação de instalações elétricas" },
  { code: "repair_heat_pump", label: "Reparação de bomba calor AQS" },
  { code: "cctv_alarm", label: "CCTV & Alarmes" },
  { code: "contract_lido_sol", label: "Contrato Lido Sol II" },
] as const;

/** Old types: kept only for history and statistics, never offered for new OTs. */
export const LEGACY_SERVICE_TYPES: Record<string, string> = {
  repair: "Reparação",
  installation: "Instalação",
  maintenance: "Manutenção",
  labor_official: "Cedência MO Oficial",
  labor_helper: "Cedência MO Ajudante",
};

export const SERVICE_TYPE_LABELS: Record<string, string> = {
  ...LEGACY_SERVICE_TYPES,
  ...Object.fromEntries(SERVICE_TYPE_OPTIONS.map((o) => [o.code, o.label])),
};

export type LegacyServiceType = "repair" | "maintenance" | "installation" | "warranty";

export function serviceTypeLabel(code: string | null | undefined): string {
  if (!code) return "";
  return SERVICE_TYPE_LABELS[code] ?? code;
}

/** Types of an OT, falling back to the old single column for rows without a list. */
export function workOrderServiceTypes(wo: { service_types?: string[] | null; service_type?: string | null }): string[] {
  if (wo.service_types && wo.service_types.length) return wo.service_types;
  return wo.service_type ? [wo.service_type] : [];
}

export function serviceTypesText(wo: { service_types?: string[] | null; service_type?: string | null }): string {
  return workOrderServiceTypes(wo).map(serviceTypeLabel).join(", ");
}

/** Value written to the deprecated enum column so older readers keep working. */
export function legacyServiceType(types: string[]): LegacyServiceType {
  const first = types[0];
  if (!first || first === "warranty") return first ? "warranty" : "repair";
  if (first === "maintenance") return "maintenance";
  if (first.startsWith("install")) return "installation";
  return "repair";
}

/** Counts per label; an OT with several types counts once in each. */
export function countServiceTypes(rows: { service_types?: string[] | null; service_type?: string | null }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const types = workOrderServiceTypes(r);
    for (const t of types.length ? types : ["__other"]) {
      const label = t === "__other" ? "Outro" : serviceTypeLabel(t);
      counts[label] = (counts[label] || 0) + 1;
    }
  }
  return counts;
}
