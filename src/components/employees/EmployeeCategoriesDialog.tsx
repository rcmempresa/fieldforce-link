import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tags, Check, Pencil, Euro } from "lucide-react";
import { CategoryRatesEditor } from "./CategoryRatesEditor";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface EmployeeCategory { id: string; name: string; active: boolean; hourly_rate: number | null }

export function EmployeeCategoriesDialog({ categories, onChange }: { categories: EmployeeCategory[]; onChange: () => void }) {
  const { toast } = useToast();
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [ratesFor, setRatesFor] = useState<string | null>(null);

  const run = async (p: PromiseLike<{ error: any }>) => {
    const { error } = await p;
    if (error) {
      toast({ title: "Erro", description: error.code === "23505" ? "Já existe uma categoria com esse nome" : error.message, variant: "destructive" });
      return false;
    }
    onChange();
    return true;
  };

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    if (await run(supabase.from("employee_categories").insert({ name }))) setNewName("");
  };

  const rename = async (id: string) => {
    const name = editName.trim();
    if (!name) return;
    if (await run(supabase.from("employee_categories").update({ name }).eq("id", id))) setEditing(null);
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline"><Tags className="h-4 w-4 mr-2" />Categorias</Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Categorias de funcionários</DialogTitle></DialogHeader>
        <div className="flex gap-2">
          <Input placeholder="Nova categoria (ex.: Oficial)" value={newName} onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()} />
          <Button onClick={add}>Adicionar</Button>
        </div>
        <div className="space-y-2">
          {categories.length === 0 && <p className="text-sm text-muted-foreground">Ainda não há categorias.</p>}
          {categories.map((c) => (
            <div key={c.id} className="space-y-2 rounded-md border p-2">
            <div className="flex items-center gap-2">
              {editing === c.id ? (
                <>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="h-8" />
                  <Button size="sm" variant="ghost" aria-label="Guardar" onClick={() => rename(c.id)}><Check className="h-4 w-4" /></Button>
                </>
              ) : (
                <>
                  <span className={`flex-1 text-sm ${c.active ? "" : "text-muted-foreground line-through"}`}>{c.name}</span>
                  <Button size="sm" variant="ghost" aria-label="Renomear" onClick={() => { setEditing(c.id); setEditName(c.name); }}><Pencil className="h-4 w-4" /></Button>
                </>
              )}
              <Button size="sm" variant="outline" onClick={() => run(supabase.from("employee_categories").update({ active: !c.active }).eq("id", c.id))}>
                {c.active ? "Desativar" : "Ativar"}
              </Button>
              <Button size="sm" variant={ratesFor === c.id ? "secondary" : "ghost"} onClick={() => setRatesFor(ratesFor === c.id ? null : c.id)}>
                <Euro className="h-4 w-4 mr-1" />Preços
              </Button>
            </div>
            {ratesFor === c.id && <CategoryRatesEditor categoryId={c.id} />}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
