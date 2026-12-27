import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ClientLocation } from "@/lib/locations";

export function useClientLocations(clientId?: string | null) {
  return useQuery({
    queryKey: ["client-locations", clientId || "all"],
    queryFn: async () => {
      const rows: ClientLocation[] = [];
      for (let offset = 0; ; ) {
        let query = supabase.from("client_locations").select("id, client_id, name, address, notes, active, created_at").order("name").order("id").range(offset, offset + 499);
        if (clientId) query = query.eq("client_id", clientId);
        const { data, error } = await query;
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
        offset += data.length;
      }
      return rows;
    },
  });
}