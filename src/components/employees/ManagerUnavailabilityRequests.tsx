import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useUnavailabilities } from "@/hooks/useUnavailabilities";
import { PendingUnavailabilityRequests } from "./PendingUnavailabilityRequests";

/** Card listing employees' pending day-block requests with approve/reject; hidden when empty. With `managerOnly` it renders only for managers (used outside the manager dashboard). */
export function ManagerUnavailabilityRequests({ managerOnly = false }: { managerOnly?: boolean }) {
  const [allowed, setAllowed] = useState(!managerOnly);
  useEffect(() => {
    if (!managerOnly) return;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: ok } = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "manager" });
      setAllowed(!!ok);
    });
  }, [managerOnly]);
  if (!allowed) return null;
  return <RequestsCard />;
}

function RequestsCard() {
  const { pending, reload, error } = useUnavailabilities();
  const [names, setNames] = useState<Record<string, string>>({});
  const ids = [...new Set(pending.map((u) => u.user_id))].sort().join(",");
  useEffect(() => {
    if (!ids) return;
    supabase.from("profiles").select("id, name").in("id", ids.split(","))
      .then(({ data }) => setNames(Object.fromEntries((data ?? []).map((p) => [p.id, p.name]))));
  }, [ids]);
  if (error && pending.length === 0) return (
    <Card className="border-destructive/50">
      <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
        <span className="text-destructive">Não foi possível carregar os pedidos de indisponibilidade.</span>
        <Button size="sm" variant="outline" onClick={() => reload()}>Tentar de novo</Button>
      </CardContent>
    </Card>
  );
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
