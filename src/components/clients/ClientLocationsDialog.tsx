import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientLocations } from "@/hooks/useClientLocations";
import type { ClientLocation } from "@/lib/locations";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

export function ClientLocationsDialog({ clientId, clientName, canManage = false }: { clientId: string; clientName?: string; canManage?: boolean }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ClientLocation | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const { data: locations = [], isLoading, error } = useClientLocations(clientId);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const reset = () => { setEditing(null); setName(""); setAddress(""); setNotes(""); };
  const mutation = useMutation({
    mutationFn: async ({ toggle }: { toggle?: ClientLocation }) => {
      if (toggle) {
        const { error } = await supabase.from("client_locations").update({ active: !toggle.active }).eq("id", toggle.id).select("id").single();
        if (error) throw error;
      } else {
        const payload = { client_id: clientId, name: name.trim(), address: address.trim() || null, notes: notes.trim() || null };
        const query = editing ? supabase.from("client_locations").update(payload).eq("id", editing.id) : supabase.from("client_locations").insert(payload);
        const { error } = await query.select("id").single();
        if (error) throw error;
      }
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["client-locations"] }); reset(); toast({ title: "Local guardado" }); },
    onError: (e: Error) => toast({ title: "Erro ao guardar local", description: e.message, variant: "destructive" }),
  });
  return <>
    <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Locais</Button>
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto max-w-2xl">
        <DialogHeader><DialogTitle>Locais — {clientName || "Cliente"}</DialogTitle></DialogHeader>
        {isLoading ? <p>A carregar locais...</p> : error ? <p role="alert">Não foi possível carregar os locais.</p> : <div className="space-y-2">
          {!locations.length && <p className="text-muted-foreground">Ainda não existem locais.</p>}
          {locations.map(l => <div key={l.id} className="rounded-lg border p-3 space-y-1">
            <p className="font-medium">{l.name}{!l.active && " (desativado)"}</p>
            {l.address && <p className="text-sm text-muted-foreground">{l.address}</p>}
            {l.notes && <p className="text-sm">{l.notes}</p>}
            {canManage && <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => { setEditing(l); setName(l.name); setAddress(l.address || ""); setNotes(l.notes || ""); }}>Editar</Button><Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({ toggle: l })}>{l.active ? "Desativar" : "Reativar"}</Button></div>}
          </div>)}
        </div>}
        <form className="space-y-3 border-t pt-4" onSubmit={(e) => { e.preventDefault(); mutation.mutate({}); }}>
          <h3 className="font-semibold">{editing ? "Editar local" : "Adicionar local"}</h3>
          <div><Label htmlFor="location-name">Nome do local *</Label><Input id="location-name" value={name} onChange={e => setName(e.target.value)} required maxLength={200} /></div>
          <div><Label htmlFor="location-address">Morada</Label><Input id="location-address" value={address} onChange={e => setAddress(e.target.value)} /></div>
          <div><Label htmlFor="location-notes">Notas</Label><Textarea id="location-notes" value={notes} onChange={e => setNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-2">{editing && <Button type="button" variant="outline" onClick={reset}>Cancelar edição</Button>}<Button type="submit" disabled={mutation.isPending || !name.trim()}>{editing ? "Guardar local" : "Adicionar local"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}