import { supabase } from "@/integrations/supabase/client";

export interface ClientLocation {
  id: string;
  client_id: string;
  name: string;
  address: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
}

export async function fetchClientLocations(clientId: string): Promise<ClientLocation[]> {
  if (!clientId) return [];
  const { data } = await supabase
    .from("client_locations" as any)
    .select("id, client_id, name, address, notes, active, created_at")
    .eq("client_id", clientId)
    .eq("active", true)
    .order("name");
  return (data as ClientLocation[]) || [];
}

export async function fetchAllClientLocations(clientId: string): Promise<ClientLocation[]> {
  if (!clientId) return [];
  const { data } = await supabase
    .from("client_locations" as any)
    .select("id, client_id, name, address, notes, active, created_at")
    .eq("client_id", clientId)
    .order("name");
  return (data as ClientLocation[]) || [];
}

/** Regra: mostrar equipamentos com location_id = locationId OU location_id IS NULL */
export function equipmentMatchesLocation(
  locationId: string | null | undefined,
  eqLocationId: string | null | undefined
): boolean {
  if (!locationId) return true;
  return !eqLocationId || eqLocationId === locationId;
}
