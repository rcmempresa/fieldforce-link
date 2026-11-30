import { useState } from "react";
import { Check, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/formatDate";
import { notifyUnavailabilityChanged, reasonInfo, type Unavailability } from "@/lib/unavailability";

const period = (u: Unavailability) =>
  u.start_date === u.end_date ? formatDate(u.start_date) : `${formatDate(u.start_date)} – ${formatDate(u.end_date)}`;

export function UnavailabilityStatusBadge({ u }: { u: Unavailability }) {
  if (u.status === "pending") return <Badge className="mt-1 bg-amber-100 text-amber-800 hover:bg-amber-100">Pendente</Badge>;
  if (u.status === "rejected") return (
    <div className="mt-1 space-y-0.5">
      <Badge variant="destructive">Recusado</Badge>
      {u.review_note && <p className="text-xs text-destructive">{u.review_note}</p>}
    </div>
  );
  return <Badge className="mt-1 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Aprovado</Badge>;
}

interface Props {
  requests: Unavailability[];
  nameOf: (id: string) => string | undefined;
  onChanged?: () => void;
}

/** Manager list of pending unavailability requests with approve/reject. */
export function PendingUnavailabilityRequests({ requests, nameOf, onChanged }: Props) {
  const { toast } = useToast();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const review = async (id: string, approve: boolean) => {
    if (!approve && !note.trim()) {
      toast({ title: "Indique o motivo da recusa", variant: "destructive" });
      return;
    }
    setBusy(id);
    const { error } = await supabase.rpc("review_unavailability", { _id: id, _approve: approve, _note: approve ? null : note.trim() });
    setBusy(null);
    if (error) {
      toast({ title: "Erro ao decidir o pedido", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: approve ? "Pedido aprovado — dias bloqueados" : "Pedido recusado" });
    setRejecting(null); setNote("");
    notifyUnavailabilityChanged();
    onChanged?.();
  };

  return (
    <div className="space-y-2">
      {requests.map((u) => (
        <div key={u.id} className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/20">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              {nameOf(u.user_id) && <p className="font-medium">{nameOf(u.user_id)}</p>}
              <p>{reasonInfo(u.reason).icon} {reasonInfo(u.reason).label}: {period(u)}</p>
              {u.notes && <p className="text-xs text-muted-foreground">{u.notes}</p>}
            </div>
            {rejecting !== u.id && (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => review(u.id, true)} disabled={busy === u.id}><Check className="mr-1 h-4 w-4" />Aprovar</Button>
                <Button size="sm" variant="outline" onClick={() => { setRejecting(u.id); setNote(""); }} disabled={busy === u.id}><X className="mr-1 h-4 w-4" />Recusar</Button>
              </div>
            )}
          </div>
          {rejecting === u.id && (
            <div className="mt-2 space-y-2">
              <Textarea placeholder="Motivo da recusa" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setRejecting(null)}>Cancelar</Button>
                <Button size="sm" variant="destructive" onClick={() => review(u.id, false)} disabled={busy === u.id}>Recusar pedido</Button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
