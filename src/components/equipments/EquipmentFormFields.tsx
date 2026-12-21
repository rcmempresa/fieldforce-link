import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Snowflake, Wrench } from "lucide-react";
import { EQUIPMENT_CATEGORY_LABEL, type EquipmentCategory } from "@/lib/equipmentLabel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type ClientLocation } from "@/lib/locations";

export interface EquipmentFormData {
  equipment_type: "general" | "ac";
  category: EquipmentCategory;
  name: string;
  brand: string;
  model: string;
  manufacture_year: string;
  serial_number: string;
  outdoor_model: string;
  outdoor_serial_number: string;
  location: string;
  location_id: string;
  notes: string;
  voltage: string;
  power: string;
  refrigerant: string;
  refrigerant_charge_kg: string;
}

export const emptyEquipmentForm: EquipmentFormData = {
  equipment_type: "general",
  category: "other",
  name: "",
  brand: "",
  model: "",
  manufacture_year: "",
  serial_number: "",
  outdoor_model: "",
  outdoor_serial_number: "",
  location: "",
  location_id: "",
  notes: "",
  voltage: "",
  power: "",
  refrigerant: "",
  refrigerant_charge_kg: "",
};

export const REFRIGERANT_OPTIONS = ["R32", "R410A", "R134a", "R404A", "R290", "R744", "R22", "R407C", "R449A", "R452A"];

/** Tensao/Potencia/Refrigerante/Carga so existem em Climatizacao e Refrigeracao & Congelacao. */
export function hasCoolingSpecs(category: string | null | undefined): boolean {
  return category === "hvac" || category === "refrigeration";
}

export function parseRefrigerantCharge(raw: string): number | null {
  const t = (raw || "").trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function equipmentSpecsText(e: { voltage?: string | null; power?: string | null; refrigerant?: string | null; refrigerant_charge_kg?: number | string | null }): string {
  return [
    e.voltage ? `Tensao: ${e.voltage}` : "",
    e.power ? `Potencia: ${e.power}` : "",
    e.refrigerant ? `Refrigerante: ${e.refrigerant}` : "",
    e.refrigerant_charge_kg != null && e.refrigerant_charge_kg !== "" ? `Carga: ${String(e.refrigerant_charge_kg).replace(".", ",")} kg` : "",
  ].filter(Boolean).join(" | ");
}

export function parseManufactureYear(raw: string): number | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  const year = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(year) || year < 1900 || year > 2100) return null;
  return year;
}

export function equipmentPayload(f: EquipmentFormData) {
  const isAc = f.equipment_type === "ac";
  const specs = hasCoolingSpecs(f.category);
  return {
    equipment_type: f.equipment_type,
    category: f.category,
    name: f.name.trim(),
    brand: f.brand || null,
    model: f.model || null,
    manufacture_year: parseManufactureYear(f.manufacture_year),
    serial_number: f.serial_number || null,
    outdoor_model: isAc ? f.outdoor_model || null : null,
    outdoor_serial_number: isAc ? f.outdoor_serial_number || null : null,
    location: f.location || null,
    location_id: f.location_id || null,
    notes: f.notes || null,
    voltage: specs ? f.voltage.trim() || null : null,
    power: specs ? f.power.trim() || null : null,
    refrigerant: specs ? f.refrigerant.trim() || null : null,
    refrigerant_charge_kg: specs ? parseRefrigerantCharge(f.refrigerant_charge_kg) : null,
  };
}

interface Props {
  value: EquipmentFormData;
  onChange: (v: EquipmentFormData) => void;
  clientLocations?: ClientLocation[];
}

export function EquipmentFormFields({ value, onChange, clientLocations = [] }: Props) {
  const set = (k: keyof EquipmentFormData, v: string) => onChange({ ...value, [k]: v });
  const isAc = value.equipment_type === "ac";

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Tipo de equipamento</Label>
        <div className="grid grid-cols-2 gap-2">
          {([
            { v: "general", label: "Equipamento geral", icon: Wrench },
            { v: "ac", label: "Ar condicionado", icon: Snowflake },
          ] as const).map(({ v, label, icon: Icon }) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange({ ...value, equipment_type: v, category: v === "ac" ? "hvac" : value.category })}
              className={cn(
                "flex items-center justify-center gap-2 rounded-lg border p-3 text-sm font-medium transition-colors",
                value.equipment_type === v ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted",
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Categoria</Label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(EQUIPMENT_CATEGORY_LABEL) as EquipmentCategory[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChange({ ...value, category: c })}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition-colors",
                value.category === c ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {EQUIPMENT_CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="eq-name">Nome *</Label>
          <Input id="eq-name" value={value.name} onChange={(e) => set("name", e.target.value)} placeholder={isAc ? "Ex: AC Sala de reuniões" : "Ex: Quadro elétrico piso 1"} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="eq-brand">Marca</Label>
          <Input id="eq-brand" value={value.brand} onChange={(e) => set("brand", e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="eq-year">Ano de Fabrico</Label>
          <Input
            id="eq-year"
            type="number"
            inputMode="numeric"
            step="1"
            min="1900"
            max="2100"
            placeholder="Ex: 2019"
            value={value.manufacture_year}
            onChange={(e) => set("manufacture_year", e.target.value)}
          />
        </div>
      </div>

      <div className={cn("grid gap-4", isAc && "sm:grid-cols-2")}>
        <div className="space-y-3 rounded-lg border p-3">
          {isAc && <p className="text-sm font-semibold">Unidade Interior</p>}
          <div className="space-y-2">
            <Label htmlFor="eq-model">Modelo</Label>
            <Input id="eq-model" value={value.model} onChange={(e) => set("model", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="eq-serial">Número de Série</Label>
            <Input id="eq-serial" value={value.serial_number} onChange={(e) => set("serial_number", e.target.value)} />
          </div>
        </div>
        {isAc && (
          <div className="space-y-3 rounded-lg border p-3">
            <p className="text-sm font-semibold">Unidade Exterior</p>
            <div className="space-y-2">
              <Label htmlFor="eq-omodel">Modelo</Label>
              <Input id="eq-omodel" value={value.outdoor_model} onChange={(e) => set("outdoor_model", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="eq-oserial">Número de Série</Label>
              <Input id="eq-oserial" value={value.outdoor_serial_number} onChange={(e) => set("outdoor_serial_number", e.target.value)} />
            </div>
          </div>
        )}
      </div>

      {hasCoolingSpecs(value.category) && (
        <div className="space-y-3 rounded-lg border p-3">
          <p className="text-sm font-semibold">Características</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="eq-voltage">Tensão</Label>
              <Input id="eq-voltage" value={value.voltage} onChange={(e) => set("voltage", e.target.value)} placeholder="Ex: 230 V" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="eq-power">Potência</Label>
              <Input id="eq-power" value={value.power} onChange={(e) => set("power", e.target.value)} placeholder="Ex: 3,5 kW" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="eq-refrigerant">Refrigerante</Label>
              <Input id="eq-refrigerant" list="eq-refrigerant-options" value={value.refrigerant} onChange={(e) => set("refrigerant", e.target.value)} placeholder="Ex: R32 (ou escreva outro)" />
              <datalist id="eq-refrigerant-options">
                {REFRIGERANT_OPTIONS.map((r) => <option key={r} value={r} />)}
              </datalist>
            </div>
            <div className="space-y-2">
              <Label htmlFor="eq-charge">Carga refrigerante (kg)</Label>
              <Input id="eq-charge" inputMode="decimal" value={value.refrigerant_charge_kg} onChange={(e) => set("refrigerant_charge_kg", e.target.value)} placeholder="Ex: 1,2" />
            </div>
          </div>
        </div>
      )}

      {clientLocations.length > 0 && (
        <div className="space-y-2">
          <Label>Local</Label>
          <Select
            value={value.location_id || "_none"}
            onValueChange={(v) => set("location_id", v === "_none" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Sem local específico" />
            </SelectTrigger>
            <SelectContent className="bg-popover z-50">
              <SelectItem value="_none">Sem local específico</SelectItem>
              {clientLocations.map((loc) => (
                <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="eq-location">Localização / Morada <span className="text-muted-foreground font-normal">(sala, piso, etc.)</span></Label>
        <Input id="eq-location" value={value.location} onChange={(e) => set("location", e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="eq-notes">Notas</Label>
        <Textarea id="eq-notes" value={value.notes} onChange={(e) => set("notes", e.target.value)} rows={3} />
      </div>
    </div>
  );
}
