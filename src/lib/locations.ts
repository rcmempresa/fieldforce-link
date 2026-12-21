export interface ClientLocation {
  id: string;
  client_id: string;
  name: string;
  address: string | null;
  notes: string | null;
  active: boolean;
}

export function equipmentMatchesLocation(equipment: { location_id?: string | null }, locationId?: string | null): boolean {
  return !locationId || !equipment.location_id || equipment.location_id === locationId;
}