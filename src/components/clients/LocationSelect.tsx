import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useClientLocations } from "@/hooks/useClientLocations";
import type { ClientLocation } from "@/lib/locations";

export function LocationSelect({ clientId, value, onChange }: { clientId?: string | null; value?: string | null; onChange: (id: string, location?: ClientLocation) => void }) {
  const { data: locations = [], isLoading, error } = useClientLocations(clientId);
  if (!clientId) return null;
  if (error) return <p role="alert" className="text-sm text-destructive">Não foi possível carregar os locais. Tente novamente.</p>;
  if (!isLoading && !locations.length) return null;
  return <div className="space-y-2">
    <Label htmlFor="client-location">Local</Label>
    <Select value={value || "none"} disabled={isLoading} onValueChange={(id) => onChange(id === "none" ? "" : id, locations.find(l => l.id === id))}>
      <SelectTrigger id="client-location"><SelectValue placeholder="Escolher local" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Sem local definido</SelectItem>
        {locations.filter(l => l.active || l.id === value).map(l => <SelectItem key={l.id} value={l.id}>{l.name}{!l.active ? " (desativado)" : ""}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

export function LocationName({ id }: { id?: string | null }) {
  const { data: locations = [] } = useClientLocations();
  if (!id) return null;
  const location = locations.find(l => l.id === id);
  return location ? <p className="text-sm text-muted-foreground">Local: {location.name}</p> : null;
}

export function LocationFilter({ value, onChange, clientId, allLabel = "Todos os locais" }: { value: string; onChange: (id: string) => void; clientId?: string | null; allLabel?: string }) {
  const { data: locations = [], error } = useClientLocations(clientId);
  if (error) return <p role="alert">Não foi possível carregar os locais.</p>;
  if (!locations.length) return null;
  return <Select value={value} onValueChange={onChange}>
    <SelectTrigger aria-label="Filtrar por local" className="w-full sm:w-64"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="all">{allLabel}</SelectItem><SelectItem value="none">Sem local definido</SelectItem>
      {locations.map(l => <SelectItem key={l.id} value={l.id}>{l.name}{!l.active ? " (desativado)" : ""}</SelectItem>)}
    </SelectContent>
  </Select>;
}