import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { UNAVAILABILITY_CHANGED, type Unavailability } from "@/lib/unavailability";

/** Approved unavailabilities (`data`), all rows (`all`) and pending requests, that end on or after `fromDay` (YYYY-MM-DD); reloads on changes and window focus. */
export function useUnavailabilities(fromDay?: string) {
  const [all, setAll] = useState<Unavailability[]>([]);
  const [error, setError] = useState(false);
  const reload = useCallback(async () => {
    let q = supabase.from("profile_unavailabilities")
      .select("id, user_id, start_date, end_date, reason, notes, status, review_note")
      .order("start_date", { ascending: true }).limit(1000);
    if (fromDay) q = q.gte("end_date", fromDay);
    const { data, error: err } = await q;
    // Keep the last good list on a failed read so pending requests never vanish silently.
    if (err) { setError(true); return; }
    setError(false);
    setAll((data ?? []) as Unavailability[]);
  }, [fromDay]);
  useEffect(() => {
    reload();
    const onVisible = () => { if (document.visibilityState === "visible") reload(); };
    window.addEventListener(UNAVAILABILITY_CHANGED, reload);
    window.addEventListener("focus", reload);
    document.addEventListener("visibilitychange", onVisible);
    const channel = supabase.channel(`unavail-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "profile_unavailabilities" }, () => reload())
      .subscribe();
    return () => {
      window.removeEventListener(UNAVAILABILITY_CHANGED, reload);
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [reload]);
  // Only approved blocks count as busy; pending/rejected are requests.
  const data = all.filter((u) => (u.status ?? "approved") === "approved");
  const pending = all.filter((u) => u.status === "pending");
  return { data, all, pending, reload, error };
}
