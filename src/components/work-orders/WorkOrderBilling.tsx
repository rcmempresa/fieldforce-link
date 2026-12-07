import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Euro } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { computeBilling } from "@/lib/billing";
import { serviceTypeLabel } from "@/lib/serviceTypes";
import { regimeLabel } from "@/lib/workRegime";
import { formatHoursDetailed } from "@/lib/formatHours";

const eur = (n: number) => n.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });

/** Manager-only valuation of an OT: hours x price of each technician's category, by regime. */
export function WorkOrderBilling({ workOrderId, serviceTypes, refreshKey }: { workOrderId: string; serviceTypes: string[]; refreshKey?: unknown }) {
  const [data, setData] = useState<{ b: ReturnType<typeof computeBilling>; names: Record<string, string>; cats: Record<string, string> } | null>(null);

  useEffect(() => {
    (async () => {
      const [{ data: entries }, { data: rates }, { data: assigns }, { data: cats }] = await Promise.all([
        supabase.from("time_entries").select("user_id, duration_hours, work_regime, start_time, profiles!time_entries_user_id_fkey(name)").eq("work_order_id", workOrderId),
        supabase.from("service_rates").select("*"),
        supabase.from("employee_category_assignments").select("user_id, category_id"),
        supabase.from("employee_categories").select("id, name"),
      ]);
      const catByUser: Record<string, string> = {};
      (assigns ?? []).forEach((a) => (catByUser[a.user_id] = a.category_id));
      const names: Record<string, string> = {};
      (entries ?? []).forEach((e: any) => (names[e.user_id] = e.profiles?.name ?? "Técnico"));
      const catNames: Record<string, string> = {};
      (cats ?? []).forEach((c) => (catNames[c.id] = c.name));
      const userCat: Record<string, string> = {};
      Object.keys(names).forEach((u) => (userCat[u] = catNames[catByUser[u]] ?? "Sem categoria"));
      setData({ b: computeBilling((entries ?? []) as any, catByUser, (rates ?? []) as any, serviceTypes), names, cats: userCat });
    })();
  }, [workOrderId, serviceTypes.join(","), refreshKey]);

  if (!data || data.b.lines.length === 0) return null;
  const { b, names, cats } = data;
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Euro className="h-5 w-5" />Valorização</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">
        {b.lines.map((l) => (
          <div key={l.user_id + l.regime} className="flex flex-wrap justify-between gap-2 border-b pb-2">
            <div>
              <p className="font-medium">{names[l.user_id]} · {cats[l.user_id]} · {regimeLabel(l.regime)}</p>
              <p className="text-muted-foreground">
                {l.price == null ? "Sem preço definido para esta categoria/tipo de serviço" : `${l.reference ?? ""} ${serviceTypeLabel(l.service_type)} · ${formatHoursDetailed(l.hours)} × ${eur(l.price)}`}
              </p>
            </div>
            <span className="font-medium">{l.subtotal == null ? "—" : eur(l.subtotal)}</span>
          </div>
        ))}
        <div className="flex justify-between"><span>Subtotal</span><span>{eur(b.subtotal)}</span></div>
        <div className="flex justify-between"><span>IVA</span><span>{eur(b.vat)}</span></div>
        <div className="flex justify-between font-semibold"><span>Total</span><span>{eur(b.total)}</span></div>
      </CardContent>
    </Card>
  );
}
