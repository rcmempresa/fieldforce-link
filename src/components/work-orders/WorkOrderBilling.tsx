import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Euro } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { computeBilling, type AssignmentChoice, type ServiceRate } from "@/lib/billing";
import { serviceTypeLabel } from "@/lib/serviceTypes";
import { regimeLabel } from "@/lib/workRegime";
import { formatHoursDetailed } from "@/lib/formatHours";
import { TRAVEL_RATES } from "@/lib/travelRates";

const eur = (n: number) => n.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
const AUTO = "__auto";

interface Tech { user_id: string; name: string; assignmentId: string | null; categories: string[]; serviceCats: Record<string, string>; choice: AssignmentChoice }

/** Manager-only: each technician's category + service type on this OT, and the resulting valuation. */
export function WorkOrderBilling({ workOrderId, serviceTypes, refreshKey }: { workOrderId: string; serviceTypes: string[]; refreshKey?: unknown }) {
  const { toast } = useToast();
  const [entries, setEntries] = useState<any[]>([]);
  const [rates, setRates] = useState<ServiceRate[]>([]);
  const [catNames, setCatNames] = useState<Record<string, string>>({});
  const [techs, setTechs] = useState<Tech[]>([]);
  const [reload, setReload] = useState(0);
  const [travel, setTravel] = useState<{ labor: number; after: number }>({ labor: 0, after: 0 });

  useEffect(() => {
    (async () => {
      const [{ data: es }, { data: rs }, { data: links }, { data: cats }, { data: asg }, { data: trav }] = await Promise.all([
        supabase.from("time_entries").select("user_id, duration_hours, work_regime, start_time, service_type, profiles!time_entries_user_id_fkey(name)").eq("work_order_id", workOrderId),
        supabase.from("service_rates").select("*"),
        supabase.from("employee_category_assignments").select("user_id, category_id, service_type"),
        supabase.from("employee_categories").select("id, name"),
        supabase.from("work_order_assignments").select("id, user_id, category_id, service_type, profiles!work_order_assignments_user_id_fkey(name)").eq("work_order_id", workOrderId),
        supabase.from("work_order_travel").select("regime, quantity").eq("work_order_id", workOrderId),
      ]);
      const byUser: Record<string, string[]> = {};
      const svc: Record<string, Record<string, string>> = {};
      (links ?? []).forEach((l: any) => {
        if (l.service_type) (svc[l.user_id] ||= {})[l.service_type] = l.category_id;
        else (byUser[l.user_id] ||= []).push(l.category_id);
      });
      const list = new Map<string, Tech>();
      (asg ?? []).forEach((a: any) => list.set(a.user_id, { user_id: a.user_id, name: a.profiles?.name ?? "Técnico", assignmentId: a.id, categories: byUser[a.user_id] ?? [], serviceCats: svc[a.user_id] ?? {}, choice: { category_id: a.category_id, service_type: a.service_type } }));
      (es ?? []).forEach((e: any) => { if (!list.has(e.user_id)) list.set(e.user_id, { user_id: e.user_id, name: e.profiles?.name ?? "Técnico", assignmentId: null, categories: byUser[e.user_id] ?? [], serviceCats: svc[e.user_id] ?? {}, choice: {} }); });
      setEntries(es ?? []);
      setRates((rs ?? []) as any);
      setCatNames(Object.fromEntries((cats ?? []).map((c) => [c.id, c.name])));
      setTechs([...list.values()]);
      const tobj = { labor: 0, after: 0 };
      (trav ?? []).forEach((t: any) => { if (t.regime === "labor" || t.regime === "after") tobj[t.regime as "labor" | "after"] = Number(t.quantity) || 0; });
      setTravel(tobj);
    })();
  }, [workOrderId, serviceTypes.join(","), refreshKey, reload]);

  const r2 = (n: number) => Math.round(n * 100) / 100;

  const saveTravel = async (regime: "labor" | "after", qty: number) => {
    const n = Math.max(0, qty);
    setTravel(prev => ({ ...prev, [regime]: n }));
    if (n > 0) {
      await supabase.from("work_order_travel").upsert({ work_order_id: workOrderId, regime, quantity: n }, { onConflict: "work_order_id,regime" });
    } else {
      await supabase.from("work_order_travel").delete().eq("work_order_id", workOrderId).eq("regime", regime);
    }
  };

  const save = async (t: Tech, patch: AssignmentChoice) => {
    if (!t.assignmentId) return;
    const { error } = await supabase.from("work_order_assignments").update(patch).eq("id", t.assignmentId);
    if (error) toast({ title: "Erro", description: error.message, variant: "destructive" });
    else setReload((n) => n + 1);
  };

  if (techs.length === 0) return null;
  const b = computeBilling(entries, Object.fromEntries(techs.map((t) => [t.user_id, t.categories])), rates, serviceTypes, Object.fromEntries(techs.map((t) => [t.user_id, t.choice])), Object.fromEntries(techs.map((t) => [t.user_id, t.serviceCats])));
  const allCats = (t: Tech) => [...new Set([...t.categories, ...Object.values(t.serviceCats)])];

  const travelSub = r2(travel.labor * TRAVEL_RATES.labor.price_excl_vat + travel.after * TRAVEL_RATES.after.price_excl_vat);
  const travelVat = r2(travel.labor * TRAVEL_RATES.labor.price_excl_vat * TRAVEL_RATES.labor.vat_rate / 100 + travel.after * TRAVEL_RATES.after.price_excl_vat * TRAVEL_RATES.after.vat_rate / 100);
  const grandSub   = r2(b.subtotal + travelSub);
  const grandVat   = r2(b.vat + travelVat);
  const grandTotal = r2(grandSub + grandVat);

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Euro className="h-5 w-5" />Valorização</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        {techs.map((t) => {
          const lines = b.lines.filter((l) => l.user_id === t.user_id);
          const autoCat = t.choice.service_type ? t.serviceCats[t.choice.service_type] : undefined;
          return (
            <div key={t.user_id} className="space-y-2 border-b pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{t.name}</span>
                {t.assignmentId && allCats(t).length > 0 && (
                  <Select value={t.choice.category_id ?? AUTO} onValueChange={(v) => save(t, { category_id: v === AUTO ? null : v })}>
                    <SelectTrigger className="h-7 w-48 text-xs" aria-label={`Categoria de ${t.name} nesta OT`}><SelectValue /></SelectTrigger>
                    <SelectContent className="bg-popover z-50">
                      <SelectItem value={AUTO}>Categoria automática</SelectItem>
                      {allCats(t).map((c) => <SelectItem key={c} value={c}>{catNames[c] ?? "Categoria"}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
                {t.assignmentId && serviceTypes.length > 0 && (
                  <Select value={t.choice.service_type ?? AUTO} onValueChange={(v) => save(t, { service_type: v === AUTO ? null : v })}>
                    <SelectTrigger className="h-7 w-64 text-xs" aria-label={`Tipo de serviço de ${t.name} nesta OT`}><SelectValue /></SelectTrigger>
                    <SelectContent className="bg-popover z-50">
                      <SelectItem value={AUTO}>Tipo de serviço automático</SelectItem>
                      {serviceTypes.map((st) => <SelectItem key={st} value={st}>{serviceTypeLabel(st)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
                {t.choice.service_type && !t.choice.category_id && (autoCat
                  ? <span className="text-xs text-muted-foreground">Categoria: {catNames[autoCat] ?? "—"}</span>
                  : <span className="text-xs text-amber-600">Sem categoria para este serviço</span>)}
                {allCats(t).length === 0 && <span className="text-xs text-destructive">Sem categoria (definir em Funcionários)</span>}
              </div>
              {lines.length === 0 && <p className="text-muted-foreground">Ainda sem horas registadas.</p>}
              {lines.map((l) => (
                <div key={`${l.regime}|${l.service_type}|${l.category_id}`} className="flex justify-between gap-2">
                  <span className="text-muted-foreground">
                    {regimeLabel(l.regime)} · {formatHoursDetailed(l.hours)}
                    {l.price != null
                      ? ` · ${l.reference ?? ""} ${catNames[l.category_id ?? ""] ?? ""} · ${serviceTypeLabel(l.service_type)} × ${eur(l.price)}`
                      : l.needsCategory ? " · Escolher categoria" : " · Sem preço definido"}
                  </span>
                  <span className="font-medium">{l.subtotal == null ? "—" : eur(l.subtotal)}</span>
                </div>
              ))}
            </div>
          );
        })}
        <div className="border-t pt-3 space-y-1">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Deslocações</p>
          {(["labor", "after"] as const).map((regime) => {
            const rate = TRAVEL_RATES[regime];
            const qty = travel[regime];
            return (
              <div key={regime} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {regime === "labor" ? "Laboral" : "Pós-laboral"} · {rate.reference} · {eur(rate.price_excl_vat)}/uni
                </span>
                <div className="flex items-center gap-2">
                  <Input
                    type="number" min={0} step={1}
                    value={qty || ""}
                    placeholder="0"
                    onChange={(e) => saveTravel(regime, Number(e.target.value) || 0)}
                    className="h-7 w-16 text-xs text-right px-1"
                  />
                  <span className="font-medium w-20 text-right">{qty ? eur(r2(qty * rate.price_excl_vat)) : "—"}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between"><span>Subtotal</span><span>{eur(grandSub)}</span></div>
        <div className="flex justify-between"><span>IVA</span><span>{eur(grandVat)}</span></div>
        <div className="flex justify-between font-semibold"><span>Total</span><span>{eur(grandTotal)}</span></div>
      </CardContent>
    </Card>
  );
}
