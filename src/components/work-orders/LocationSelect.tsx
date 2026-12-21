import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { type ClientLocation } from "@/lib/locations";

interface Props {
  locations: ClientLocation[];
  value: string; // "" = sem local
  onChange: (locationId: string, address: string) => void;
}

export function LocationSelect({ locations, value, onChange }: Props) {
  if (locations.length === 0) return null;
  return (
    <div className="space-y-2">
      <Label>Local</Label>
      <Select
        value={value || "_none"}
        onValueChange={(v) => {
          if (v === "_none") { onChange("", ""); return; }
          const loc = locations.find((l) => l.id === v);
          onChange(v, loc?.address || "");
        }}
      >
        <SelectTrigger>
          <SelectValue placeholder="Sem local específico" />
        </SelectTrigger>
        <SelectContent className="bg-popover z-50">
          <SelectItem value="_none">Sem local específico</SelectItem>
          {locations.map((loc) => (
            <SelectItem key={loc.id} value={loc.id}>
              {loc.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
