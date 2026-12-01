import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { SERVICE_TYPE_OPTIONS, serviceTypeLabel } from "@/lib/serviceTypes";

interface Props {
  value: string[];
  onChange: (v: string[]) => void;
}

export function ServiceTypesPicker({ value, onChange }: Props) {
  const legacy = value.filter((v) => !SERVICE_TYPE_OPTIONS.some((o) => o.code === v));
  const toggle = (code: string, on: boolean) =>
    onChange(on ? [...value, code] : value.filter((v) => v !== code));
  return (
    <div className="space-y-2">
      <Label>Tipo de Serviço * <span className="text-xs text-muted-foreground font-normal">(pode escolher vários)</span></Label>
      <div className="grid gap-2 sm:grid-cols-2 rounded-md border p-3">
        {SERVICE_TYPE_OPTIONS.map((o) => (
          <label key={o.code} className="flex items-start gap-2 text-sm cursor-pointer">
            <Checkbox checked={value.includes(o.code)} onCheckedChange={(c) => toggle(o.code, c === true)} className="mt-0.5" />
            <span>{o.label}</span>
          </label>
        ))}
        {legacy.map((code) => (
          <label key={code} className="flex items-start gap-2 text-sm cursor-pointer text-muted-foreground">
            <Checkbox checked onCheckedChange={() => toggle(code, false)} className="mt-0.5" />
            <span>{serviceTypeLabel(code)} (antigo)</span>
          </label>
        ))}
      </div>
    </div>
  );
}
