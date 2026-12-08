import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { SERVICE_TYPE_OPTIONS } from "@/lib/serviceTypes";
import type { EmployeeCategory } from "./EmployeeCategoriesDialog";

const NONE = "__none";

/** Manager-only: which category the employee works under for each service type. */
export function EmployeeServiceCategoriesDialog({ userId, name, categories }: { userId: string; name: string; categories: EmployeeCategory[] }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [map, setMap] = useState<Record<string, string>>({});

  const load = async () => {
    const { data } = await supabase.from("employee_category_assignments").select("category_id, service_type").eq("user_id", userId).not("service_type", "is", null);
    setMap(Object.fromEntries((data ?? []).map((d) => [d.service_type as string, d.category_id])));
  };
  useEffect(() => { if (open) load(); }, [open]);

  const set = async (st: string, cat: string) => {
    await supabase.from("employee_category_assignments").delete().eq("user_id", userId).eq("service_type", st);
    const { error } = cat === NONE ? { error: null } : await supabase.from("employee_category_assignments").insert({ user_id: userId, category_id: cat, service_type: st });
    if (error) toast({ title: "Erro", description: "Não foi possível guardar", variant: "destructive" });
    load();
  };

  const count = Object.keys(map).length;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs">Categoria por serviço</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Categoria por serviço — {name}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Escolha em que categoria este técnico trabalha em cada tipo de serviço. É usada automaticamente no cálculo da OT.</p>
        <div className="space-y-2">
          {SERVICE_TYPE_OPTIONS.map((o) => (
            <div key={o.code} className="flex items-center justify-between gap-2">
              <span className="text-sm">{o.label}</span>
              <Select value={map[o.code] ?? NONE} onValueChange={(v) => set(o.code, v)}>
                <SelectTrigger className="h-8 w-48 text-xs" aria-label={`Categoria em ${o.label}`}><SelectValue /></SelectTrigger>
                <SelectContent className="bg-popover z-50">
                  <SelectItem value={NONE}>Não faz / geral</SelectItem>
                  {categories.filter((c) => c.active || map[o.code] === c.id).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        {count === 0 && <p className="text-xs text-muted-foreground">Sem categorias por serviço: usa as categorias gerais.</p>}
      </DialogContent>
    </Dialog>
  );
}
