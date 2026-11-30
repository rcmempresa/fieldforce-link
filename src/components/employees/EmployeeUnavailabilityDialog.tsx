import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { pt } from "date-fns/locale";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PendingUnavailabilityRequests, UnavailabilityStatusBadge } from "./PendingUnavailabilityRequests";
import { formatDate } from "@/lib/formatDate";
import { UNAVAILABILITY_REASONS, notifyUnavailabilityChanged, reasonInfo, toDay, type Unavailability, type UnavailabilityReason } from "@/lib/unavailability";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: { id: string; name: string }[];
  initialEmployeeId?: string;
  unavailabilities: Unavailability[];
  onChanged: () => void;
  /** Employee requesting own days: rows are created as pending for manager approval. */
  selfRequest?: boolean;
  /** Pending requests shown with approve/reject (manager view). */
  pending?: Unavailability[];
}

export function EmployeeUnavailabilityDialog({ open, onOpenChange, employees, initialEmployeeId, unavailabilities, onChanged, selfRequest, pending = [] }: Props) {
  const { toast } = useToast();
  const [employeeId, setEmployeeId] = useState(initialEmployeeId ?? "");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState<UnavailabilityReason>("ferias");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"range" | "days">("range");
  const [days, setDays] = useState<Date[]>([]);

  const current = employeeId || initialEmployeeId || "";
  const list = unavailabilities.filter((u) => u.user_id === current);

  const add = async () => {
    const ranges = mode === "days"
      ? [...new Set(days.map((d) => toDay(d)))].sort().map((d) => ({ start_date: d, end_date: d }))
      : [{ start_date: start, end_date: end }];
    if (!current || (mode === "range" ? !start || !end : ranges.length === 0)) {
      toast({ title: mode === "days" ? "Escolha o funcionário e pelo menos um dia" : "Preencha funcionário e datas", variant: "destructive" });
      return;
    }
    if (mode === "range" && end < start) {
      toast({ title: "A data de fim tem de ser igual ou posterior ao início", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("profile_unavailabilities").insert(ranges.map((rg) => ({
      user_id: current, ...rg, reason,
      notes: notes.trim() || null, created_by: user?.id ?? null,
      ...(selfRequest ? { status: "pending" } : {}),
    })));
    setSaving(false);
    if (error) {
      toast({ title: "Erro ao guardar", description: error.message, variant: "destructive" });
      return;
    }
    setStart(""); setEnd(""); setDays([]); setNotes(""); setReason("ferias");
    toast({ title: selfRequest ? "Pedido enviado ao gerente" : "Indisponibilidade adicionada" });
    notifyUnavailabilityChanged();
    onChanged();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("profile_unavailabilities").delete().eq("id", id);
    if (error) {
      toast({ title: "Erro ao remover", description: error.message, variant: "destructive" });
      return;
    }
    notifyUnavailabilityChanged();
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{selfRequest ? "Pedir dias bloqueados" : "Indisponibilidades"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {!selfRequest && <div className="space-y-1">
            <Label>Funcionário</Label>
            <Select value={current} onValueChange={setEmployeeId}>
              <SelectTrigger><SelectValue placeholder="Selecionar funcionário" /></SelectTrigger>
              <SelectContent>
                {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>}
          <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
            <Button type="button" size="sm" variant={mode === "range" ? "default" : "ghost"} onClick={() => setMode("range")}>De um dia a outro</Button>
            <Button type="button" size="sm" variant={mode === "days" ? "default" : "ghost"} onClick={() => setMode("days")}>Dias específicos</Button>
          </div>
          {mode === "days" ? (
            <div className="space-y-1">
              <Label>Dias a bloquear {days.length > 0 && `(${days.length})`}</Label>
              <div className="flex justify-center rounded-md border">
                <Calendar mode="multiple" selected={days} onSelect={(d) => setDays(d ?? [])} locale={pt} className="p-3 pointer-events-auto" />
              </div>
            </div>
          ) : (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label>Data início</Label><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div className="space-y-1"><Label>Data fim</Label><Input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          )}
          <div className="space-y-1">
            <Label>Motivo</Label>
            <Select value={reason} onValueChange={(v) => setReason(v as UnavailabilityReason)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {UNAVAILABILITY_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.icon} {r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Notas (opcional)</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} /></div>
          <Button onClick={add} disabled={saving} className="w-full">{selfRequest ? "Enviar pedido" : mode === "days" ? "Bloquear dias" : "Adicionar período"}</Button>

          {!selfRequest && current && pending.some((u) => u.user_id === current) && (
            <PendingUnavailabilityRequests requests={pending.filter((u) => u.user_id === current)} nameOf={() => undefined} onChanged={onChanged} />
          )}
          <div className="space-y-2 pt-2">
            <p className="text-sm font-medium">{selfRequest ? "Os meus pedidos e dias bloqueados" : "Períodos bloqueados"}</p>
            {!current ? <p className="text-xs text-muted-foreground">Selecione um funcionário.</p>
              : list.length === 0 ? <p className="text-xs text-muted-foreground">Sem períodos futuros.</p>
              : list.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                  <div>
                    <p>{reasonInfo(u.reason).icon} {reasonInfo(u.reason).label}: {u.start_date === u.end_date ? formatDate(u.start_date) : `${formatDate(u.start_date)} – ${formatDate(u.end_date)}`}</p>
                    {u.notes && <p className="text-xs text-muted-foreground">{u.notes}</p>}
                    {selfRequest && <UnavailabilityStatusBadge u={u} />}
                  </div>
                  {(!selfRequest || u.status === "pending") && <Button size="sm" variant="ghost" onClick={() => remove(u.id)} aria-label="Remover">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>}
                </div>
              ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
