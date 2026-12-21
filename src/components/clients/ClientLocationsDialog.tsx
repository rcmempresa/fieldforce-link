import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { type ClientLocation, fetchAllClientLocations } from "@/lib/locations";
import { MapPin, Plus, Pencil, X } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  clientId: string;
  clientName: string;
  isManager: boolean;
}

const emptyForm = { name: "", address: "", notes: "" };

export function ClientLocationsDialog({ open, onOpenChange, clientId, clientName, isManager }: Props) {
  const [locations, setLocations] = useState<ClientLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ClientLocation | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deactivateTarget, setDeactivateTarget] = useState<ClientLocation | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (open && clientId) load();
  }, [open, clientId]);

  const load = async () => {
    const data = await fetchAllClientLocations(clientId);
    setLocations(data);
  };

  const startEdit = (loc: ClientLocation) => {
    setEditing(loc);
    setForm({ name: loc.name, address: loc.address || "", notes: loc.notes || "" });
    setShowForm(true);
  };

  const startCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const cancel = () => {
    setShowForm(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast({ title: "Nome obrigatório", variant: "destructive" });
      return;
    }
    setLoading(true);
    if (editing) {
      const { error } = await (supabase as any)
        .from("client_locations")
        .update({ name: form.name.trim(), address: form.address || null, notes: form.notes || null })
        .eq("id", editing.id);
      if (error) {
        toast({ title: "Erro ao guardar", description: error.message, variant: "destructive" });
      } else {
        toast({ title: "Local atualizado" });
        cancel();
        await load();
      }
    } else {
      const { error } = await (supabase as any)
        .from("client_locations")
        .insert({ client_id: clientId, name: form.name.trim(), address: form.address || null, notes: form.notes || null });
      if (error) {
        toast({ title: "Erro ao criar", description: error.message, variant: "destructive" });
      } else {
        toast({ title: "Local criado" });
        cancel();
        await load();
      }
    }
    setLoading(false);
  };

  const deactivate = async (loc: ClientLocation) => {
    const { error } = await (supabase as any)
      .from("client_locations")
      .update({ active: false })
      .eq("id", loc.id);
    if (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Local desativado" });
      await load();
    }
    setDeactivateTarget(null);
  };

  const reactivate = async (loc: ClientLocation) => {
    await (supabase as any)
      .from("client_locations")
      .update({ active: true })
      .eq("id", loc.id);
    await load();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Locais — {clientName}
            </DialogTitle>
          </DialogHeader>

          {showForm ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Nome *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ex: Hotel Torre Praia"
                />
              </div>
              <div className="space-y-2">
                <Label>Morada</Label>
                <Input
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Ex: Rua Goulart Medeiros, Porto Santo"
                />
              </div>
              <div className="space-y-2">
                <Label>Notas</Label>
                <Textarea
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  placeholder="Informação adicional sobre o local"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={cancel}>Cancelar</Button>
                <Button onClick={save} disabled={loading}>
                  {loading ? "A guardar..." : editing ? "Guardar" : "Criar"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {locations.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Este cliente ainda não tem locais definidos.
                </p>
              )}
              {locations.map((loc) => (
                <div key={loc.id} className={`rounded-lg border p-3 space-y-1 ${!loc.active ? "opacity-50" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-medium text-sm">
                        {loc.name}
                        {!loc.active && <Badge variant="outline" className="text-xs">Desativado</Badge>}
                      </div>
                      {loc.address && <p className="text-xs text-muted-foreground">{loc.address}</p>}
                      {loc.notes && <p className="text-xs text-muted-foreground italic">{loc.notes}</p>}
                    </div>
                    {isManager && (
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(loc)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {loc.active ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => setDeactivateTarget(loc)}
                          >
                            <X className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => reactivate(loc)}>
                            Reativar
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div className="pt-2 flex justify-end">
                <Button onClick={startCreate} className="gap-2">
                  <Plus className="h-4 w-4" />
                  Novo Local
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deactivateTarget} onOpenChange={() => setDeactivateTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar local</AlertDialogTitle>
            <AlertDialogDescription>
              Desativar <strong>{deactivateTarget?.name}</strong>? O local deixa de poder ser escolhido em novas OTs e equipamentos, mas continua visível nos registos existentes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deactivateTarget && deactivate(deactivateTarget)}>
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
