import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useUnavailabilities } from "@/hooks/useUnavailabilities";
import { PendingUnavailabilityRequests } from "./PendingUnavailabilityRequests";

/** Manager dashboard card listing employees' pending day-block requests; hidden when empty. */
export function ManagerUnavailabilityRequests() {
  const { pending, reload } = useUnavailabilities();
  const [names, setNames] = useState<Record<string, string>>({});
  const ids = [...new Set(pending.map((u) => u.user_id))].sort().join(",");
  useEffect(() => {
    if (!ids) return;
    supabase.from("profiles").select("id, name").in("id", ids.split(","))
      .then(({ data }) => setNames(Object.fromEntries((data ?? []).map((p) => [p.id, p.name]))));
  }, [ids]);
  if (pending.length === 0) return null;
  return (
    <Card className="border-amber-300">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="h-5 w-5 text-amber-600" />Pedidos de indisponibilidade
          <Badge className="bg-amber-500 hover:bg-amber-500">{pending.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <PendingUnavailabilityRequests requests={pending} nameOf={(id) => names[id] ?? "Funcionário"} onChanged={reload} />
      </CardContent>
    </Card>
  );
}
