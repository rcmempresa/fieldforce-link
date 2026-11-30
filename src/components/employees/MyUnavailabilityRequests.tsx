import { useEffect, useState } from "react";
import { CalendarOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useUnavailabilities } from "@/hooks/useUnavailabilities";
import { formatDate } from "@/lib/formatDate";
import { reasonInfo, toDay } from "@/lib/unavailability";
import { EmployeeUnavailabilityDialog } from "./EmployeeUnavailabilityDialog";
import { UnavailabilityStatusBadge } from "./PendingUnavailabilityRequests";

/** Employee card: request blocked days (pending until a manager approves) and see their status. */
export function MyUnavailabilityRequests() {
  const [userId, setUserId] = useState<string>("");
  const [open, setOpen] = useState(false);
  const { all, reload } = useUnavailabilities(toDay(new Date()));
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? "")); }, []);
  const mine = all.filter((u) => u.user_id === userId);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base"><CalendarOff className="h-4 w-4" />Os meus dias bloqueados</CardTitle>
        <Button size="sm" onClick={() => setOpen(true)} disabled={!userId}>Pedir dias</Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {mine.length === 0 ? <p className="text-sm text-muted-foreground">Sem pedidos nem dias bloqueados.</p>
          : mine.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
              <div>
                <p>{reasonInfo(u.reason).icon} {reasonInfo(u.reason).label}: {u.start_date === u.end_date ? formatDate(u.start_date) : `${formatDate(u.start_date)} – ${formatDate(u.end_date)}`}</p>
                {u.notes && <p className="text-xs text-muted-foreground">{u.notes}</p>}
              </div>
              <UnavailabilityStatusBadge u={u} />
            </div>
          ))}
      </CardContent>
      {open && (
        <EmployeeUnavailabilityDialog open={open} onOpenChange={setOpen} employees={[]} initialEmployeeId={userId}
          unavailabilities={mine} onChanged={reload} selfRequest />
      )}
    </Card>
  );
}
