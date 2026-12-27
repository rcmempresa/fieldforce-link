import { supabase } from "@/integrations/supabase/client";

// Keep reading even when the server returns fewer rows than requested.
export async function fetchMaterialCatalog(activeOnly = false) {
  const items = [];
  let offset = 0;
  while (true) {
    let query = supabase.from("material_catalog").select("*");
    if (activeOnly) query = query.eq("active", true);
    const { data, error } = await query
      .order("name")
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    if (!data?.length) return items;
    items.push(...data);
    offset += data.length;
  }
}