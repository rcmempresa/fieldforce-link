import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { SERVICE_TYPE_OPTIONS } from "@/lib/serviceTypes";

type Row = { enabled: boolean; labor_ref: string; labor_price: string; after_ref: string; after_price: string };

/** Per category: which service types it does and the labor / after-hours price of each. */
export function CategoryRatesEditor({ categoryId }: { categoryId: string }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from("service_rates").select("*").eq("category_id", categoryId).then(({ data }) => {
      const r: Record<string, Row> = {};
      for (const o of SERVICE_TYPE_OPTIONS) r[o.code] = { enabled: false, labor_ref: "", labor_price: "", after_ref: "", after_price: "" };
      for (const x of data ?? []) {
        const row = r[x.service_type] ?? (r[x.service_type] = { enabled: false, labor_ref: "", labor_price: "", after_ref: "", after_price: "" });
        row.enabled = true;
        if (x.regime === "labor") { row.labor_ref = x.reference ?? ""; row.labor_price = String(x.price_excl_vat); }
        else { row.after_ref = x.reference ?? ""; row.after_price = String(x.price_excl_vat); }
      }
      setRows(r);
    });
  }, [categoryId]);

  const set = (code: string, patch: Partial<Row>) => setRows((p) => ({ ...p, [code]: { ...p[code], ...patch } }));
  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

  const save = async () => {
    setSaving(true);
    const upserts: any[] = [];
    const removeTypes: string[] = [];
    for (const [code, r] of Object.entries(rows)) {
      if (!r.enabled) { removeTypes.push(code); continue; }
      for (const regime of ["labor", "after"] as const) {
        const price = num(regime === "labor" ? r.labor_price : r.after_price);
        const ref = (regime === "labor" ? r.labor_ref : r.after_ref).trim() || null;
        if (price == null || isNaN(price)) continue;
        upserts.push({ category_id: categoryId, service_type: code, regime, reference: ref, price_excl_vat: price });
      }
    }
    let error = null as any;
    if (removeTypes.length) ({ error } = await supabase.from("service_rates").delete().eq("category_id", categoryId).in("service_type", removeTypes));
    if (!error && upserts.length) ({ error } = await supabase.from("service_rates").upsert(upserts, { onConflict: "category_id,service_type,regime" }));
    setSaving(false);
    toast(error ? { title: "Erro", description: error.message, variant: "destructive" } : { title: "Preços guardados" });
  };

  return (
    <div className="space-y-2 rounded-md bg-muted/40 p-2">
      <div className="grid grid-cols-[1fr_5rem_4.5rem_5rem_4.5rem] gap-1 text-xs font-medium text-muted-foreground">
        <span>Tipo de serviço</span><span>Ref. lab.</span><span>€/h lab.</span><span>Ref. pós</span><span>€/h pós</span>
      </div>
      {SERVICE_TYPE_OPTIONS.map((o) => {
        const r = rows[o.code];
        if (!r) return null;
        return (
          <div key={o.code} className="grid grid-cols-[1fr_5rem_4.5rem_5rem_4.5rem] items-center gap-1">
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={r.enabled} onCheckedChange={(v) => set(o.code, { enabled: !!v })} />{o.label}
            </label>
            {(["labor_ref", "labor_price", "after_ref", "after_price"] as const).map((f) => (
              <Input key={f} className="h-7 px-1 text-xs" disabled={!r.enabled} value={r[f]} aria-label={`${o.label} ${f}`}
                onChange={(e) => set(o.code, { [f]: e.target.value } as Partial<Row>)} />
            ))}
          </div>
        );
      })}
      <Button size="sm" onClick={save} disabled={saving}>Guardar preços</Button>
    </div>
  );
}
