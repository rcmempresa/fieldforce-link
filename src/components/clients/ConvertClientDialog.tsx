import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

export function ConvertClientDialog({ source, clients, onSuccess }: { source: { id: string; name: string; company_name?: string | null }; clients: { id: string; name: string; company_name?: string | null }[]; onSuccess: () => void }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("convert_client_to_location", { _source: source.id, _target: target });
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries(); setOpen(false); setTarget(""); onSuccess(); toast({ title: "Cliente convertido em local" }); },
    onError: (e: Error) => toast({ title: "Não foi possível converter", description: e.message, variant: "destructive" }),
  });
  return <><Button size="sm" variant="outline" onClick={() => setOpen(true)}>Converter em local</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Converter em local de outro cliente</DialogTitle></DialogHeader>
      <p>As OTs, equipamentos, contratos, orçamentos e contactos de {source.company_name || source.name} passam para o cliente escolhido. A conta antiga perde o acesso como cliente. O histórico não é apagado.</p>
      <Select value={target} onValueChange={setTarget}><SelectTrigger aria-label="Cliente de destino"><SelectValue placeholder="Escolher cliente de destino" /></SelectTrigger><SelectContent>{clients.filter(c => c.id !== source.id).map(c => <SelectItem key={c.id} value={c.id}>{c.company_name || c.name}</SelectItem>)}</SelectContent></Select>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button disabled={!target || mutation.isPending} onClick={() => mutation.mutate()}>Confirmar conversão</Button></div>
    </DialogContent></Dialog></>;
}