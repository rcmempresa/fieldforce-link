import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { jsPDF } from "npm:jspdf@2.5.2";
import { drawQuotePdf } from "../_shared/quotePdf.ts";
import { anyChannelSent, channelsFor, computeQuoteTotals, normalizeWhatsappNumber } from "../_shared/quoteDelivery.ts";
const SERVICE_TYPE_CODES = ["warranty", "labor", "cctv_alarm", "contract_lido_sol", "labor_official", "labor_helper", "install_ac", "install_heat_pump", "repair_appliances", "repair_industrial", "repair_refrigeration", "repair_electrical", "repair_heat_pump", "repair", "maintenance", "installation"] as const;
const serviceTypeInput = z.enum(SERVICE_TYPE_CODES);
const serviceTypesInput = z.array(serviceTypeInput).min(1).max(10);
function legacyServiceType(types: string[]): "repair" | "maintenance" | "installation" | "warranty" {
  const first = types[0];
  if (first === "warranty" || first === "maintenance") return first;
  if (first?.startsWith("install")) return "installation";
  return "repair";
}

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const str = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const isUuid = (v?: string) => !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const UNAVAILABILITY_REASONS = ["ferias", "baixa", "folga", "feriado", "outro"];
const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const nextDay = (d: string) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const dateInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((date) => {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date;
}, "Invalid calendar date");
const timeInput = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const referenceInput = z.string().trim().min(1).max(50);
const nameInput = z.string().trim().min(1).max(100).refine((name) => !!name.replace(/[%,()_]/g, " ").trim());
const booleanInput = z.preprocess((value) => value === "true" ? true : value === "false" ? false : value, z.boolean());
const materialDescriptionInput = z.string().trim().min(1).max(500).refine((value) => !!value.replace(/[%,()_]/g, " ").trim());
const readSchemas = {
  listar_contratos: z.object({ status: z.enum(["active", "ended"]).optional(), client_search: nameInput.optional() }),
  historico_equipamento: z.object({ equipment_id: z.string().uuid().optional(), equipment_search: nameInput.optional(), client_search: nameInput.optional() }),
};
const EQ_CATS = ["hvac","electricity","generator","cctv","automatismos","refrigeration","thermal_accumulator","heat_pump","industrial","domestic","intrusion","fire","other"] as const;
const writeSchemas = {
  criar_cliente: z.object({ name: nameInput,
    company_name: z.string().trim().min(1).max(200).optional(),
    phone: z.string().trim().min(1).max(50).optional(),
    email: z.string().trim().email().optional(),
    address: z.string().trim().min(1).max(500).optional() }),
  editar_cliente: z.object({ client_search: nameInput,
    phone: z.string().trim().min(1).max(50).optional(),
    address: z.string().trim().min(1).max(500).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    nif: z.string().trim().min(1).max(20).optional(),
    company_name: z.string().trim().min(1).max(200).optional(),
    email: z.string().trim().email().optional() }),
  criar_equipamento: z.object({ client_search: nameInput,
    name: z.string().trim().min(1).max(200),
    category: z.enum(EQ_CATS).default("other"),
    equipment_type: z.enum(["general","ac"]).default("general"),
    brand: z.string().trim().min(1).max(100).optional(),
    model: z.string().trim().min(1).max(100).optional(),
    serial_number: z.string().trim().min(1).max(100).optional(),
    outdoor_model: z.string().trim().min(1).max(100).optional(),
    outdoor_serial_number: z.string().trim().min(1).max(100).optional(),
    manufacture_year: z.preprocess((v) => v === "" || v === null || v === undefined ? undefined : Number(v),
      z.number().int().min(1900).max(2100).optional()),
    location: z.string().trim().min(1).max(500).optional(),
    notes: z.string().trim().min(1).max(1000).optional() }),
  editar_equipamento: z.object({ equipment_search: nameInput,
    client_search: nameInput.optional(),
    name: z.string().trim().min(1).max(200).optional(),
    category: z.enum(EQ_CATS).optional(),
    brand: z.string().trim().max(100).optional(),
    model: z.string().trim().max(100).optional(),
    serial_number: z.string().trim().max(100).optional(),
    location: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(1000).optional() }),
  criar_funcionario: z.object({ name: nameInput,
    email: z.string().trim().email(),
    phone: z.string().trim().min(1).max(50).optional(),
    nif: z.string().trim().min(1).max(20).optional(),
    address: z.string().trim().min(1).max(500).optional() }),
  editar_funcionario: z.object({ search: nameInput,
    nome: z.string().trim().min(1).max(200).optional(),
    telefone: z.string().trim().min(1).max(50).optional(),
    morada: z.string().trim().min(1).max(500).optional(),
    nif: z.string().trim().min(1).max(20).optional() }),
  apagar_registo_horas: z.object({ reference: referenceInput,
    date: dateInput.default(() => new Date().toISOString().slice(0, 10)),
    user_id: z.string().uuid().optional() }),
  editar_ot: z.object({ reference: referenceInput,
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).max(1000).optional(),
    service_type: serviceTypeInput.optional(), service_types: serviceTypesInput.optional(),
    priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
    address: z.string().trim().min(1).max(500).optional(),
    is_after_hours: booleanInput.optional(), needs_scheduling: booleanInput.optional() }),
  adicionar_material_ot: z.object({ reference: referenceInput, description: materialDescriptionInput,
    quantity: z.preprocess((value) => typeof value === "string" && value.trim() ? Number(value) : value, z.number().finite().positive()).default(1),
    unit: z.string().trim().min(1).max(20).default("un"), created_by: z.string().uuid().optional() }),
  remover_material_ot: z.object({ reference: referenceInput, description: materialDescriptionInput }),
  remover_tecnico_ot: z.object({ reference: referenceInput, tecnico_nome: nameInput }),
  atualizar_status_tecnico_ot: z.object({ reference: referenceInput, tecnico_nome: nameInput,
    tecnico_status: z.enum(["novo", "ativo", "pausado", "concluido"]) }),
  agendar_ot: z.object({ reference: referenceInput, date: dateInput, time: timeInput.default("09:00") }),
  criar_ot: z.object({ titulo: z.string().trim().min(1).max(200), client_search: nameInput,
    service_type: serviceTypeInput.default("repair"), service_types: serviceTypesInput.optional(),
    priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
    descricao: z.string().trim().max(1000).optional(), date: dateInput.optional(),
    time: timeInput.default("09:00"), tecnico_nome: nameInput.optional() }),
  registar_horas_ot: z.object({ reference: referenceInput, user_id: z.string().uuid(),
    horas: z.number().finite().positive(), date: dateInput.default(() => new Date().toISOString().slice(0, 10)) }),
  criar_orcamento: z.object({ client_search: nameInput,
    items: z.array(z.object({
      description: z.string().trim().min(1).max(500),
      quantity: z.preprocess((v) => typeof v === "string" && v.trim() ? Number(v) : v, z.number().finite().positive()),
      unit: z.string().trim().min(1).max(20).default("un"),
      unit_price: z.preprocess((v) => typeof v === "string" && v.trim() ? Number(v) : v, z.number().finite().min(0)),
    })).min(1).max(100),
    requires_visit: booleanInput.default(false),
    valid_days: z.preprocess((v) => typeof v === "string" && v.trim() ? Number(v) : v, z.number().int().min(1).max(365)).default(30),
    notes: z.string().trim().max(1000).optional(),
    created_by: z.string().uuid().optional() }),
};

// Write actions must never choose an arbitrary match for a partial reference.
async function findWriteOrder(db: any, reference: string) {
  const { data: exact, error: exactError } = await db.from("work_orders")
    .select("id, reference").ilike("reference", reference.replace(/[%_]/g, "")).limit(2);
  if (exactError) throw exactError;
  const exactMatch = exact?.find((row: any) => row.reference.toLowerCase() === reference.toLowerCase());
  if (exactMatch) return { data: exactMatch };
  const { data: rows, error } = await db.from("work_orders").select("id, reference")
    .ilike("reference", `%${reference.replace(/[%_]/g, "")}%`).order("reference").limit(6);
  if (error) throw error;
  if (!rows?.length) return { response: json({ error: "OT não encontrada" }, 404) };
  if (rows.length > 1) return { response: json({ error: "Referência ambígua", matches: rows.map((row: any) => row.reference) }, 400) };
  return { data: rows[0] };
}

async function findWriteProfile(db: any, search: string, client = false, userId?: string) {
  const { data: roles, error: roleError } = await db.from("user_roles").select("user_id")
    .in("role", client ? ["client"] : ["employee", "manager"]);
  if (roleError) throw roleError;
  const ids = [...new Set((roles ?? []).map((row: any) => row.user_id))];
  if (!ids.length || (userId && !ids.includes(userId))) return { response: json({ error: client ? "Cliente não encontrado" : "Técnico não encontrado" }, 404) };
  let query = db.from("profiles").select("id, name, company_name").in("id", ids);
  if (userId) query = query.eq("id", userId);
  else {
    const term = search.replace(/[%,()_]/g, " ");
    query = client ? query.or(`name.ilike.%${term}%,company_name.ilike.%${term}%`) : query.ilike("name", `%${term}%`);
  }
  const { data: rows, error } = await query.limit(6);
  if (error) throw error;
  if (!rows?.length) return { response: json({ error: client ? "Cliente não encontrado" : "Técnico não encontrado" }, 404) };
  if (rows.length > 1) return { response: json({ error: "Nome ambíguo", matches: rows.map((row: any) => client ? row.company_name || row.name : row.name) }, 400) };
  return { data: rows[0] };
}

const LOGO_URL = "https://nrtechsolucion.pt/__l5e/assets-v1/3720c907-122a-4da3-8033-0f1b9881dc20/nr-techsolucion-logo.png";
let logoCache: string | null = null;
async function loadLogo() {
  if (logoCache) return logoCache;
  try {
    const r = await fetch(LOGO_URL);
    const type = r.headers.get("content-type") ?? "";
    if (!r.ok || !type.startsWith("image/")) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    logoCache = `data:${type};base64,${btoa(bin)}`;
    return logoCache;
  } catch { return null; }
}

async function findQuote(db: any, ref: string) {
  const { data, error } = await db.from("quotes").select("*").eq("reference", ref).maybeSingle();
  if (error) throw error;
  if (data) return { data };
  const r = await db.from("quotes").select("*").ilike("reference", `%${ref.replace(/[%_]/g, "")}%`).order("created_at", { ascending: false }).limit(2);
  if (r.error) throw r.error;
  if ((r.data?.length ?? 0) > 1) return { response: json({ error: "Referência ambígua", matches: r.data.map((q: any) => q.reference) }, 409) };
  if (!r.data?.length) return { response: json({ error: "Orçamento não encontrado" }, 404) };
  return { data: r.data[0] };
}

const quoteSummary = (q: any) => ({
  reference: q.reference, status: q.status, client_id: q.client_id, client_name: q.client_name, client_nif: q.client_nif,
  client_email: q.client_email, client_phone: q.client_phone, valid_until: q.valid_until, requires_visit: q.requires_visit,
  notes: q.notes, internal_notes: q.internal_notes,
  lines: (q.items ?? []).map((it: any, i: number) => ({ line: i + 1, ...it })),
  items: (q.items ?? []).map((it: any, i: number) => ({ line: i + 1, ...it, total: Math.round(Number(it.quantity) * Number(it.unit_price) * 100) / 100 })),
  subtotal: q.subtotal, vat_rate: q.vat_rate, vat_amount: q.vat_amount, total: q.total,
});

async function saveQuoteLines(db: any, q: any, lines: any[]) {
  const t = computeQuoteTotals(lines.map((l) => ({ description: l.description, quantity: Number(l.quantity), unit: l.unit, unit_price: Number(l.unit_price) })), Number(q.vat_rate ?? 0.22));
  const { data, error } = await db.from("quotes").update(t).eq("id", q.id).select().single();
  if (error) throw error;
  const sum = quoteSummary(data);
  const last = sum.items[sum.items.length - 1];
  return json({ data: { ...sum, ok: true, line: last?.line, total_linha: last?.total } });
}

const num = (min = 0) => z.preprocess((v) => typeof v === "string" && v.trim() ? Number(v.replace(",", ".")) : v, z.number().finite().min(min));
const quoteSchemas = {
  procurar_cliente_orcamento: z.object({ search: nameInput }),
  editar_orcamento: z.object({ reference: referenceInput, client_search: nameInput.optional(),
    vat_rate: num().refine((v) => v <= 1, "Usar fração, ex.: 0.22").optional(),
    valid_days: num(1).optional(), requires_visit: booleanInput.optional(),
    notes: z.string().trim().max(2000).optional(), internal_notes: z.string().trim().max(2000).optional(),
    client_email: z.string().trim().email().optional(), client_phone: z.string().trim().max(50).optional() }),
  adicionar_linha_orcamento: z.object({ reference: referenceInput, description: z.string().trim().min(1).max(500),
    quantity: num().refine((v) => v > 0).default(1), unit: z.string().trim().min(1).max(20).default("un"), unit_price: num() }),
  editar_linha_orcamento: z.object({ reference: referenceInput, line: z.coerce.number().int().min(1),
    description: z.string().trim().min(1).max(500).optional(), quantity: num().refine((v) => v > 0).optional(),
    unit: z.string().trim().min(1).max(20).optional(), unit_price: num().optional() }),
  remover_linha_orcamento: z.object({ reference: referenceInput, line: z.coerce.number().int().min(1) }),
  resumo_orcamento: z.object({ reference: referenceInput }),
  enviar_orcamento: z.object({ reference: referenceInput, canal: z.enum(["email", "whatsapp", "ambos"]),
    email: z.string().trim().email().optional(), telefone: z.string().trim().max(50).optional(),
    mensagem: z.string().trim().max(1000).optional() }),
};

const b64 = (buf: ArrayBuffer) => { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

async function sendQuoteEmail(q: any, to: string, pdfB64: string, mensagem?: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "Serviço de email não configurado" };
  const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const eur = (v: number | null) => (v == null ? "-" : `${Number(v).toFixed(2).replace(".", ",")} €`);
  const html = `<div style="font-family:Arial,sans-serif;color:#222"><p>Olá ${esc(q.client_name || "")},</p>
${mensagem ? `<p>${esc(mensagem)}</p>` : ""}<p>Segue em anexo o orçamento <strong>${esc(q.reference)}</strong>.</p>
<table style="border-collapse:collapse"><tr><td style="padding:4px 12px 4px 0">Subtotal</td><td>${eur(q.subtotal)}</td></tr>
<tr><td style="padding:4px 12px 4px 0">IVA</td><td>${eur(q.vat_amount)}</td></tr>
<tr><td style="padding:4px 12px 4px 0"><strong>Total</strong></td><td><strong>${eur(q.total)}</strong></td></tr>
${q.valid_until ? `<tr><td style="padding:4px 12px 4px 0">Válido até</td><td>${esc(String(q.valid_until).split("-").reverse().join("/"))}</td></tr>` : ""}</table>
<p>Para qualquer esclarecimento, responda a este email.</p><p>Cumprimentos,<br/>NR Tech Solution</p></div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "NR Tech Solution <geral@nrtechsolucion.pt>", to: [to], reply_to: "geral@nrtechsolucion.pt",
      subject: `Orçamento ${q.reference} — NR Tech Solution`, html,
      attachments: [{ filename: `${q.reference.replace(/[^\w.\-]/g, "_")}.pdf`, content: pdfB64 }] }),
  });
  return res.ok ? { ok: true } : { ok: false, error: `[${res.status}] ${(await res.text()).slice(0, 300)}` };
}

async function sendQuoteWhatsapp(db: any, q: any, phone: string, pdf: ArrayBuffer, mensagem?: string) {
  const lov = Deno.env.get("LOVABLE_API_KEY"), wa = Deno.env.get("WHATSAPP_API_KEY");
  const path = `${q.id}/${q.reference.replace(/[^\w.\-]/g, "_")}-${Date.now()}.pdf`;
  const up = await db.storage.from("quote-pdfs").upload(path, new Blob([pdf], { type: "application/pdf" }), { contentType: "application/pdf" });
  if (up.error) return { ok: false, error: `Falha a guardar PDF: ${up.error.message}` };
  const signed = await db.storage.from("quote-pdfs").createSignedUrl(path, 7 * 86400);
  if (signed.error) return { ok: false, error: signed.error.message };
  const filename = `${q.reference}.pdf`;
  const caption0 = mensagem || `Bom dia, ${q.client_name || ""}! Segue em anexo o orçamento ${q.reference}.\n\nQualquer questão estamos disponíveis.\nNR Tech Solution`;
  // The number lives on the external AI agent: hand it the PDF so it sends and then confirms.
  if (!lov || !wa) return { ok: false, pending_agent: true, pdf_url: signed.data.signedUrl, filename, caption: caption0 };
  const headers = { Authorization: `Bearer ${lov}`, "X-Connection-Api-Key": wa, "Content-Type": "application/json" };
  const send = (payload: unknown) => fetch("https://connector-gateway.lovable.dev/whatsapp/messages", { method: "POST", headers, body: JSON.stringify(payload) });
  const caption = mensagem || `Orçamento ${q.reference} - NR Tech Solution. Total: ${Number(q.total).toFixed(2).replace(".", ",")} EUR`;
  // Free-form document only works inside the 24h window; fall back to the approved template.
  let res = await send({ messaging_product: "whatsapp", to: phone, type: "document", document: { link: signed.data.signedUrl, filename, caption } });
  let body = await res.text();
  if (!res.ok) {
    const t = await send({ messaging_product: "whatsapp", to: phone, type: "template", template: { name: "orcamento_nr", language: { code: "pt_PT" }, components: [
      { type: "header", parameters: [{ type: "document", document: { link: signed.data.signedUrl, filename } }] },
      { type: "body", parameters: [{ type: "text", text: q.client_name || "cliente" }, { type: "text", text: q.reference }] },
    ] } });
    const tb = await t.text();
    if (!t.ok) return { ok: false, error: `[${res.status}] ${body.slice(0, 200)} | modelo: [${t.status}] ${tb.slice(0, 200)}` };
    res = t; body = tb;
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expected = Deno.env.get("EMPREGADO_DIGITAL_SECRET");
  const provided = req.headers.get("x-agent-secret") ?? "";
  if (!expected || !safeEqual(provided, expected)) return json({ error: "Unauthorized" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  const action = str(body?.action, 50);
  const p = body?.params && typeof body.params === "object" && !Array.isArray(body.params) ? body.params : {};
  if (!action) return json({ error: "Missing 'action'" }, 400);

  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ error: "Server configuration missing" }, 500);
  const db = createClient(url, key);
  const limit = Math.min(Math.max(Number(p.limit) || 50, 1), 500);

  try {
    switch (action) {
      case "listar_ots": {
        const clientSearch = str(p.client_search, 100);
        const unassigned = p.unassigned === true || p.unassigned === "true";
        const clientJoin = clientSearch ? "client:profiles!work_orders_client_id_fkey!inner(id, name, company_name)" : "client:profiles!work_orders_client_id_fkey(id, name, company_name)";
        let q = db.from("work_orders")
          .select(`id, reference, title, status, priority, service_type, service_types, scheduled_date, needs_scheduling, is_after_hours, total_hours, address, missing_material_since, missing_material_note, ${clientJoin}, work_order_assignments(user_id, tecnico_status, profiles!work_order_assignments_user_id_fkey(name))`)
          .order("scheduled_date", { ascending: false, nullsFirst: false })
          .limit(limit);
        const priority = str(p.priority, 30);
        if (priority) q = q.eq("priority", priority);
        const bool = (v: unknown) => v === true || v === "true" ? true : v === false || v === "false" ? false : undefined;
        const ns = bool(p.needs_scheduling); if (ns !== undefined) q = q.eq("needs_scheduling", ns);
        const ah = bool(p.is_after_hours); if (ah !== undefined) q = q.eq("is_after_hours", ah);
        if (unassigned) q = q.is("work_order_assignments", null);
        if (clientSearch) {
          const s = clientSearch.replace(/[%,()]/g, " ");
          q = q.or(`name.ilike.%${s}%,company_name.ilike.%${s}%`, { referencedTable: "client" });
        }
        // filtro por técnico (nome)
        const tecnicoSearch = str(p.tecnico_search, 100);
        if (tecnicoSearch) {
          const s = tecnicoSearch.replace(/[%,()]/g, " ");
          const { data: profs, error: pe } = await db.from("profiles").select("id").ilike("name", `%${s}%`).limit(200);
          if (pe) throw pe;
          const ids = (profs ?? []).map((x: any) => x.id).filter(Boolean);
          if (!ids.length) return json({ data: [], count: 0 });
          const { data: asg, error: ae } = await db.from("work_order_assignments").select("work_order_id, tecnico_status").in("user_id", ids).limit(5000);
          if (ae) throw ae;
          // filter(Boolean) remove nulos; slice(0,200) evita URLs demasiado longas no PostgREST
      const woIds = [...new Set((asg ?? []).map((x: any) => x.work_order_id).filter(Boolean))].slice(0, 200);
          if (!woIds.length) return json({ data: [], count: 0 });
          q = q.in("id", woIds);
        }
        // filtro por tipo de serviço
        const serviceType = str(p.service_type, 30);
        if (serviceType) q = q.contains("service_types", [serviceType]);
        const status = str(p.status, 30);
        if (status) q = q.eq("status", status);
        // filtro por falta de material
        const mm = bool(p.missing_material);
        if (mm === true) q = q.not("missing_material_since", "is", null);
        else if (mm === false) q = q.is("missing_material_since", null);
        // filtro por motivo de pausa (via time_entries, onde a coluna pause_reason existe)
        const pauseReason = str(p.pause_reason, 30);
        if (pauseReason) {
          const { data: teRows, error: teErr } = await db.from("time_entries")
            .select("work_order_id")
            .eq("pause_reason", pauseReason)
            .limit(1000);
          if (teErr) throw teErr;
          const prWoIds = [...new Set((teRows ?? []).map((t: any) => t.work_order_id).filter(Boolean))];
          if (!prWoIds.length) return json({ data: [], count: 0 });
          q = q.in("id", prWoIds);
        }
        // filtro por estado do técnico na OT (work_order_assignments.tecnico_status)
        const tecnicoStatus = str(p.tecnico_status, 30);
        if (tecnicoStatus) {
          const { data: asgRows, error: asgErr } = await db.from("work_order_assignments")
            .select("work_order_id")
            .eq("tecnico_status", tecnicoStatus)
            .limit(5000);
          if (asgErr) throw asgErr;
          const tsWoIds = [...new Set((asgRows ?? []).map((a: any) => a.work_order_id).filter(Boolean))];
          if (!tsWoIds.length) return json({ data: [], count: 0 });
          q = q.in("id", tsWoIds);
        }
        const date = str(p.scheduled_date, 10);
        const from = str(p.date_from, 10), to = str(p.date_to, 10);
        if (date) {
          if (!isDate(date)) return json({ error: "scheduled_date must be YYYY-MM-DD" }, 400);
          q = q.gte("scheduled_date", date).lt("scheduled_date", nextDay(date));
        }
        if (from) { if (!isDate(from)) return json({ error: "date_from must be YYYY-MM-DD" }, 400); q = q.gte("scheduled_date", from); }
        if (to) { if (!isDate(to)) return json({ error: "date_to must be YYYY-MM-DD" }, 400); q = q.lt("scheduled_date", nextDay(to)); }
        const { data, error } = await q;
        if (error) throw error;
        return json({ data, count: data.length });
      }
      case "detalhe_ot": {
        const reference = str(p.reference, 50);
        if (!reference) return json({ error: "Missing params.reference" }, 400);
        const { data: rows, error } = await db.from("work_orders")
          .select("*, client:profiles!work_orders_client_id_fkey(id, name, company_name, phone, address), work_order_assignments(user_id, tecnico_status, profiles!work_order_assignments_user_id_fkey(name)), work_order_equipments(*, equipments(*)), work_order_materials(*), time_entries(id, user_id, start_time, end_time, duration_hours, work_regime, pause_reason, note)")
          .ilike("reference", `%${reference}%`)
          .order("reference", { ascending: true })
          .limit(6);
        if (error) throw error;
        const found = rows ?? [];
        if (!found.length) return json({ error: "OT não encontrada" }, 404);
        const exact = found.find((r: any) => r.reference?.toLowerCase() === reference.toLowerCase());
        const data = exact ?? found[0];
        const response: any = { data };
        if (!exact && found.length > 1) response.matches = found.map((r: any) => r.reference);
        return json(response);
      }
      case "listar_contratos": {
        const parsed = readSchemas.listar_contratos.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        const clientJoin = input.client_search ? "!inner" : "";
        let query = db.from("maintenance_contracts").select(`id, contract_type, frequency, status, next_date, notes, client:profiles!maintenance_contracts_client_id_fkey${clientJoin}(company_name, name), maintenance_contract_equipments(equipments(name))`)
          .order("next_date", { ascending: true }).order("id");
        if (input.status) query = query.eq("status", input.status);
        if (input.client_search) {
          const term = input.client_search.replace(/[%,()_]/g, " ");
          query = query.or(`company_name.ilike.%${term}%,name.ilike.%${term}%`, { referencedTable: "client" });
        }
        const data: any[] = [];
        for (let offset = 0; ; offset += 1000) {
          const page = await query.range(offset, offset + 999);
          if (page.error) throw page.error;
          data.push(...(page.data ?? []));
          if ((page.data?.length ?? 0) < 1000) break;
        }
        return json({ data });
      }
      case "historico_equipamento": {
        const parsed = readSchemas.historico_equipamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        if (!input.equipment_id && !input.equipment_search && !input.client_search) {
          return json({ error: "Fornece equipment_id, equipment_search ou client_search" }, 400);
        }
        let candidates = db.from("equipments").select("id, name").order("name").order("id");
        if (input.equipment_id) candidates = candidates.eq("id", input.equipment_id);
        else if (input.equipment_search) candidates = candidates.ilike("name", `%${input.equipment_search.replace(/[%,()_]/g, " ")}%`);
        if (input.client_search) {
          const term = input.client_search.replace(/[%,()_]/g, " ");
          const equipmentIds = new Set<string>();
          for (let offset = 0; ; offset += 1000) {
            const page = await db.from("work_order_equipments").select("equipment_id, work_orders!inner(client:profiles!work_orders_client_id_fkey!inner(name, company_name))")
              .or(`name.ilike.%${term}%,company_name.ilike.%${term}%`, { referencedTable: "work_orders.client" })
              .order("id").range(offset, offset + 999);
            if (page.error) throw page.error;
            for (const row of page.data ?? []) equipmentIds.add(row.equipment_id);
            if ((page.data?.length ?? 0) < 1000) break;
          }
          if (!equipmentIds.size) return json({ error: "Equipamento não encontrado" }, 404);
          candidates = candidates.in("id", [...equipmentIds]);
        }
        const { data: equipments, error: equipmentError } = await candidates.limit(2);
        if (equipmentError) throw equipmentError;
        if (!equipments?.length) return json({ error: "Equipamento não encontrado" }, 404);
        if (equipments.length > 1) return json({ error: "Equipamento ambíguo; fornece equipment_id", matches: equipments }, 409);
        const equipment = equipments[0];
        const ids = new Set<string>();
        for (let offset = 0; ; offset += 1000) {
          const page = await db.from("work_order_equipments").select("work_order_id").eq("equipment_id", equipment.id)
            .order("id").range(offset, offset + 999);
          if (page.error) throw page.error;
          for (const row of page.data ?? []) ids.add(row.work_order_id);
          if ((page.data?.length ?? 0) < 1000) break;
        }
        if (!ids.size) return json({ data: { equipment_name: equipment.name, orders: [], reports: [] } });
        // Reports belong to OTs, not an equipment_id column; use the same linkage as the app's history.
        const [orders, reports] = await Promise.all([
          db.from("work_orders").select("reference, title, status, scheduled_date, created_at").in("id", [...ids])
            .order("created_at", { ascending: false }).order("id").limit(20),
          db.from("maintenance_reports").select("report_type, report_date, technician_name").in("work_order_id", [...ids])
            .order("report_date", { ascending: false, nullsFirst: false }).order("id").limit(20),
        ]);
        if (orders.error) throw orders.error;
        if (reports.error) throw reports.error;
        return json({ data: { equipment_name: equipment.name, orders: orders.data ?? [], reports: reports.data ?? [] } });
      }
      case "listar_clientes": {
        const { data: roles, error: rErr } = await db.from("user_roles").select("user_id").eq("role", "client");
        if (rErr) throw rErr;
        const ids = (roles ?? []).map((r) => r.user_id);
        if (!ids.length) return json({ data: [], count: 0 });
        let q = db.from("profiles").select("id, name, company_name, phone, address, nif").in("id", ids).order("company_name", { ascending: true, nullsFirst: false }).limit(limit);
        const search = str(p.search ?? p.nome ?? p.query, 100);
        if (search) {
          const s = search.replace(/[%,()]/g, " ");
          q = q.or(`name.ilike.%${s}%,company_name.ilike.%${s}%`);
        }
        const { data, error } = await q;
        if (error) throw error;
        return json({ data, count: data.length });
      }
      case "registos_horas": {
        let q = db.from("time_entries")
          .select("id, user_id, start_time, end_time, duration_hours, work_regime, pause_reason, note, profiles!time_entries_user_id_fkey(name), work_orders(reference, title, status)")
          .order("start_time", { ascending: false })
          .limit(limit);
        const userId = str(p.user_id, 40);
        if (userId) q = q.eq("user_id", userId);
        const date = str(p.date ?? p.data, 10);
        const from = str(p.date_from, 10), to = str(p.date_to, 10);
        if (date) { if (!isDate(date)) return json({ error: "date must be YYYY-MM-DD" }, 400); q = q.gte("start_time", date).lt("start_time", nextDay(date)); }
        if (from) { if (!isDate(from)) return json({ error: "date_from must be YYYY-MM-DD" }, 400); q = q.gte("start_time", from); }
        if (to) { if (!isDate(to)) return json({ error: "date_to must be YYYY-MM-DD" }, 400); q = q.lt("start_time", nextDay(to)); }
        const { data, error } = await q;
        if (error) throw error;
        const total_hours = data.reduce((s, e: any) => s + (Number(e.duration_hours) || 0), 0);
        return json({ data, count: data.length, total_hours });
      }
      case "ots_atrasadas": {
        const today = new Date().toISOString().slice(0, 10);
        const { data, error } = await db.from("work_orders")
          .select("id, reference, title, status, priority, scheduled_date, client:profiles!work_orders_client_id_fkey(id, name, company_name), work_order_assignments(user_id, tecnico_status, profiles!work_order_assignments_user_id_fkey(name))")
          .in("status", ["pending", "approved", "in_progress"])
          .lt("scheduled_date", today)
          .order("scheduled_date", { ascending: true })
          .limit(limit);
        if (error) throw error;
        return json({ data, count: data.length });
      }
      case "horas_equipa": {
        const from = str(p.date_from, 10), to = str(p.date_to, 10);
        if (from && !isDate(from)) return json({ error: "date_from must be YYYY-MM-DD" }, 400);
        if (to && !isDate(to)) return json({ error: "date_to must be YYYY-MM-DD" }, 400);
        const groups = new Map<string, { user_id: string; name: string | null; total_hours: number; registos: number }>();
        for (let off = 0; ; off += 1000) {
          let q = db.from("time_entries").select("user_id, duration_hours, profiles!time_entries_user_id_fkey(name)").order("id").range(off, off + 999);
          if (from) q = q.gte("start_time", from);
          if (to) q = q.lt("start_time", nextDay(to));
          const { data, error } = await q;
          if (error) throw error;
          for (const e of data as any[]) {
            const g = groups.get(e.user_id) ?? { user_id: e.user_id, name: e.profiles?.name ?? null, total_hours: 0, registos: 0 };
            g.total_hours += Number(e.duration_hours) || 0; g.registos++;
            groups.set(e.user_id, g);
          }
          if (data.length < 1000) break;
        }
        const data = [...groups.values()].map((g) => ({ ...g, total_hours: Math.round(g.total_hours * 100) / 100 })).sort((a, b) => b.total_hours - a.total_hours);
        return json({ data, count: data.length });
      }
      case "resumo_dia": {
        const date = str(p.date ?? p.data, 10);
        if (!isDate(date)) return json({ error: "date must be YYYY-MM-DD" }, 400);
        const counts: Record<string, number> = { pending: 0, in_progress: 0, completed: 0, paused: 0 };
        const { data, error } = await db.from("work_orders").select("status").gte("scheduled_date", date!).lt("scheduled_date", nextDay(date!)).limit(5000);
        if (error) throw error;
        for (const r of data as any[]) counts[r.status] = (counts[r.status] ?? 0) + 1;
        return json({ data: counts });
      }
      case "equipamentos_cliente": {
        if (typeof p.client_search !== "string" || !p.client_search.trim() || p.client_search.length > 100) {
          return json({ error: "client_search must be a non-empty string of at most 100 characters" }, 400);
        }
        const search = p.client_search.trim().toLocaleLowerCase("pt-PT");
        const { data: rows, error } = await db.from("work_orders")
          .select("reference, title, client:profiles!work_orders_client_id_fkey(id, name, company_name), work_order_equipments(*, equipments(id, name, brand, model, category, location))")
          .order("scheduled_date", { ascending: false, nullsFirst: false })
          .limit(100);
        if (error) throw error;
        const data = (rows ?? []).filter((row: any) =>
          [row.client?.name, row.client?.company_name].some((value) =>
            typeof value === "string" && value.toLocaleLowerCase("pt-PT").includes(search)));
        return json({ data, count: data.length });
      }
      case "materiais_usados": {
        for (const key of ["date_from", "date_to"]) {
          const value = p[key];
          if (value !== undefined && (typeof value !== "string" || !isDate(value) ||
              !Number.isFinite(Date.parse(value + "T00:00:00Z")) ||
              new Date(value + "T00:00:00Z").toISOString().slice(0, 10) !== value)) {
            return json({ error: `${key} must be a valid YYYY-MM-DD date` }, 400);
          }
        }
        const from = str(p.date_from, 10), to = str(p.date_to, 10);
        if (from && to && from > to) return json({ error: "date_from must not be after date_to" }, 400);
        let q = db.from("work_order_materials")
          .select("*, work_orders!inner(id, reference, title, scheduled_date)")
          .order("id", { ascending: false })
          .limit(200);
        if (from) q = q.gte("work_orders.scheduled_date", from);
        if (to) q = q.lt("work_orders.scheduled_date", nextDay(to));
        const { data, error } = await q;
        if (error) throw error;
        return json({ data, count: data.length });
      }
      case "disponibilidade_equipa": {
        // The app uses employee/manager, not technician/admin. user_roles has
        // no direct profiles FK, so names are fetched through their shared IDs.
        const { data: roles, error: rolesError } = await db.from("user_roles")
          .select("user_id").in("role", ["employee", "manager"]);
        if (rolesError) throw rolesError;
        const ids = [...new Set((roles ?? []).map((role) => role.user_id))];
        if (!ids.length) return json({ data: [], count: 0 });
        const { data: profiles, error: profilesError } = await db.from("profiles")
          .select("id, name").in("id", ids).order("name", { ascending: true });
        if (profilesError) throw profilesError;
        const groups = new Map<string, { user_id: string; name: string | null; open_ots: number; in_progress_ots: number }>(
          ids.map((id) => [id, { user_id: id, name: profiles?.find((profile) => profile.id === id)?.name ?? null, open_ots: 0, in_progress_ots: 0 }]));
        for (let offset = 0; ; offset += 1000) {
          const { data: assignments, error } = await db.from("work_order_assignments")
            .select("user_id, tecnico_status, work_orders!inner(status)")
            .in("work_orders.status", ["pending", "approved", "in_progress"])
            .order("id", { ascending: true }).range(offset, offset + 999);
          if (error) throw error;
          for (const assignment of assignments as any[]) {
            const group = groups.get(assignment.user_id);
            if (!group) continue;
            group.open_ots++;
            if (assignment.work_orders?.status === "in_progress") group.in_progress_ots++;
          }
          if (assignments.length < 1000) break;
        }
        const data = [...groups.values()].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "pt-PT"));
        const today = new Date().toISOString().slice(0, 10);
        const { data: unavail, error: unavailErr } = await db.from("profile_unavailabilities")
          .select("user_id, reason").eq("status", "approved").lte("start_date", today).gte("end_date", today);
        if (unavailErr) throw unavailErr;
        const unavailMap = new Map((unavail ?? []).map((u: any) => [u.user_id, u.reason]));
        const dataWithUnavail = data.map((t) => ({ ...t,
          unavailable_today: unavailMap.has(t.user_id), unavailable_reason: unavailMap.get(t.user_id) ?? null }));
        return json({ data: dataWithUnavail, count: dataWithUnavail.length });
      }
      case "listar_indisponibilidades": {
        const userId = str(p.user_id, 40);
        const from = str(p.date_from, 10);
        const to = str(p.date_to, 10);
        if (userId && !isUuid(userId)) return json({ error: "user_id inválido" }, 400);
        if ((from && !isDate(from)) || (to && !isDate(to))) return json({ error: "Datas devem ser YYYY-MM-DD" }, 400);
        let q = db.from("profile_unavailabilities")
          .select("id, user_id, start_date, end_date, reason, notes, status, profiles!profile_unavailabilities_user_id_fkey(name)")
          .order("start_date", { ascending: true }).limit(200);
        if (userId) q = q.eq("user_id", userId);
        if (from) q = q.gte("end_date", from);
        if (to) q = q.lte("start_date", to);
        const { data, error } = await q;
        if (error) throw error;
        return json({ data, count: data.length });
      }
      case "adicionar_indisponibilidade": {
        const userId = str(p.user_id, 40);
        const startDate = str(p.start_date, 10);
        const endDate = str(p.end_date, 10);
        const reason = str(p.reason, 20) ?? "ferias";
        const notes = str(p.notes, 500);
        const createdBy = str(p.created_by, 40);
        if (!userId || !startDate || !endDate) return json({ error: "user_id, start_date e end_date obrigatórios" }, 400);
        if (!isUuid(userId) || (createdBy && !isUuid(createdBy))) return json({ error: "user_id/created_by inválido" }, 400);
        if (!isDate(startDate) || !isDate(endDate)) return json({ error: "Datas devem ser YYYY-MM-DD" }, 400);
        if (endDate < startDate) return json({ error: "end_date deve ser >= start_date" }, 400);
        if (!UNAVAILABILITY_REASONS.includes(reason)) return json({ error: "reason inválido" }, 400);
        const { data: role, error: roleErr } = await db.from("user_roles").select("user_id")
          .eq("user_id", userId).in("role", ["employee", "manager"]).limit(1);
        if (roleErr) throw roleErr;
        if (!role?.length) return json({ error: "Técnico não encontrado" }, 404);
        const { data, error } = await db.from("profile_unavailabilities").insert({
          user_id: userId, start_date: startDate, end_date: endDate,
          reason, notes: notes ?? null, created_by: createdBy ?? null,
        }).select().single();
        if (error) throw error;
        return json({ data });
      }
      case "remover_indisponibilidade": {
        const unavailId = str(p.unavail_id, 40);
        if (!unavailId) return json({ error: "unavail_id obrigatório" }, 400);
        if (!isUuid(unavailId)) return json({ error: "unavail_id inválido" }, 400);
        const { data, error } = await db.from("profile_unavailabilities").delete().eq("id", unavailId).select("id").maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "Registo não encontrado" }, 404);
        return json({ data: { id: unavailId, removed: true } });
      }
      case "editar_indisponibilidade": {
        const unavailId = str(p.unavail_id, 40);
        const startDate = str(p.start_date, 10);
        const endDate = str(p.end_date, 10);
        const reason = str(p.reason, 20);
        if (!unavailId) return json({ error: "unavail_id obrigatório" }, 400);
        if (!isUuid(unavailId)) return json({ error: "unavail_id inválido" }, 400);
        if (startDate && !isDate(startDate)) return json({ error: "start_date inválida" }, 400);
        if (endDate && !isDate(endDate)) return json({ error: "end_date inválida" }, 400);
        if (reason && !UNAVAILABILITY_REASONS.includes(reason)) return json({ error: "reason inválido" }, 400);
        const updates: Record<string, unknown> = {};
        if (startDate) updates.start_date = startDate;
        if (endDate) updates.end_date = endDate;
        if (reason) updates.reason = reason;
        if (p.notes !== undefined && p.notes !== null) updates.notes = str(p.notes, 500) || null;
        if (!Object.keys(updates).length) return json({ error: "Nada para alterar" }, 400);
        const { data: cur, error: ce } = await db.from("profile_unavailabilities").select("start_date, end_date").eq("id", unavailId).maybeSingle();
        if (ce) throw ce;
        if (!cur) return json({ error: "Registo não encontrado" }, 404);
        if ((endDate || cur.end_date) < (startDate || cur.start_date)) return json({ error: "end_date deve ser >= start_date" }, 400);
        const { data, error } = await db.from("profile_unavailabilities").update(updates).eq("id", unavailId).select().maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "Registo não encontrado" }, 404);
        return json({ data });
      }
case "horas_por_cliente": {
    const clientSearch = str(p.client_search, 100);
    if (!clientSearch) return json({ error: "client_search obrigatório" }, 400);
    const from = str(p.date_from, 10);
    const to   = str(p.date_to, 10);
    const { data: roles, error: re } = await db.from("user_roles").select("user_id").eq("role", "client");
    if (re) throw re;
    const clientIds = (roles ?? []).map((r: any) => r.user_id);
    if (!clientIds.length) return json({ data: { total_hours: 0, por_tecnico: [], por_ot: [] } });
    const term = clientSearch.replace(/[%,()]/g, " ");
    const { data: clients, error: ce } = await db.from("profiles")
      .select("id, name, company_name").in("id", clientIds)
      .or(`name.ilike.%${term}%,company_name.ilike.%${term}%`).limit(5);
    if (ce) throw ce;
    if (!clients?.length) return json({ error: "Cliente não encontrado" }, 404);
    if (clients.length > 1) return json({ error: "Cliente ambíguo", matches: clients.map((c: any) => c.company_name || c.name) }, 400);
    const client = clients[0];
    const { data: wos, error: we } = await db.from("work_orders").select("id, reference, title").eq("client_id", client.id).limit(500);
    if (we) throw we;
    if (!wos?.length) return json({ data: { client_name: client.company_name || client.name, total_hours: 0, por_tecnico: [], por_ot: [], periodo: { from: from ?? null, to: to ?? null } } });
    const woIds = wos.map((w: any) => w.id);
    const woMap = new Map(wos.map((w: any) => [w.id, w]));
    let q = db.from("time_entries")
      .select("user_id, work_order_id, duration_hours, profiles!time_entries_user_id_fkey(name)")
      .in("work_order_id", woIds).order("start_time", { ascending: false }).limit(5000);
    if (from) q = q.gte("start_time", from);
    if (to)   q = q.lt("start_time", nextDay(to));
    const { data: entries, error: ee } = await q;
    if (ee) throw ee;
    const total_hours = (entries ?? []).reduce((s: number, e: any) => s + (Number(e.duration_hours) || 0), 0);
    const byTech = new Map<string, { name: string; hours: number }>();
    const byOt   = new Map<string, { reference: string; title: string; hours: number }>();
    for (const e of entries ?? []) {
      const uid = e.user_id; const name = (e.profiles as any)?.name ?? uid;
      const gt = byTech.get(uid) ?? { name, hours: 0 }; gt.hours += Number(e.duration_hours) || 0; byTech.set(uid, gt);
      const wo = woMap.get(e.work_order_id); if (!wo) continue;
      const go = byOt.get(e.work_order_id) ?? { reference: wo.reference, title: wo.title, hours: 0 }; go.hours += Number(e.duration_hours) || 0; byOt.set(e.work_order_id, go);
    }
    return json({ data: {
      client_name: client.company_name || client.name,
      total_hours: Math.round(total_hours * 100) / 100,
      por_tecnico: [...byTech.values()].map(t => ({ ...t, hours: Math.round(t.hours * 100) / 100 })).sort((a, b) => b.hours - a.hours),
      por_ot: [...byOt.values()].map(o => ({ ...o, hours: Math.round(o.hours * 100) / 100 })).sort((a, b) => b.hours - a.hours),
      periodo: { from: from ?? null, to: to ?? null },
    }});
  }
    case "relatorio_mensal": {
     const year = Number(p.year) || new Date().getUTCFullYear();
     const month = Math.min(Math.max(Number(p.month) || new Date().getUTCMonth() + 1, 1), 12);
     const dateFrom = `${year}-${String(month).padStart(2, "0")}-01`;
     const dateTo = month === 12
       ? `${year + 1}-01-01`
       : `${year}-${String(month + 1).padStart(2, "0")}-01`;

     const [woRes, teRes] = await Promise.all([
       db.from("work_orders")
         .select("status, service_type, service_types, work_order_assignments(user_id, tecnico_status, profiles!work_order_assignments_user_id_fkey(name))")
         .gte("scheduled_date", dateFrom).lt("scheduled_date", dateTo).limit(5000),
       db.from("time_entries")
         .select("user_id, duration_hours, profiles!time_entries_user_id_fkey(name)")
         .gte("start_time", dateFrom).lt("start_time", dateTo).limit(5000),
     ]);
     if (woRes.error) throw woRes.error;
     if (teRes.error) throw teRes.error;

     const por_estado: Record<string, number> = {};
     const por_tipo: Record<string, number> = {};
     const tecMap = new Map<string, { name: string; completed: number; total: number; hours: number }>();

     for (const wo of woRes.data as any[]) {
       por_estado[wo.status] = (por_estado[wo.status] ?? 0) + 1;
       for (const t of (wo.service_types?.length ? wo.service_types : wo.service_type ? [wo.service_type] : [])) por_tipo[t] = (por_tipo[t] ?? 0) + 1;
       for (const a of wo.work_order_assignments ?? []) {
         const uid = a.user_id;
         const name = a.profiles?.name ?? uid;
         const g = tecMap.get(uid) ?? { name, completed: 0, total: 0, hours: 0 };
         g.total++;
         if (wo.status === "completed") g.completed++;
         tecMap.set(uid, g);
       }
     }
     for (const e of teRes.data as any[]) {
       const g = tecMap.get(e.user_id);
       if (g) g.hours += Number(e.duration_hours) || 0;
     }
     const total_horas = (teRes.data as any[]).reduce((s, e: any) => s + (Number(e.duration_hours) || 0), 0);
     const por_tecnico = [...tecMap.values()]
       .map(t => ({ ...t, hours: Math.round(t.hours * 100) / 100 }))
       .sort((a, b) => b.completed - a.completed);

     return json({ data: { por_estado, por_tipo, total_horas: Math.round(total_horas * 100) / 100, por_tecnico } });
   }
      case "atualizar_estado_ot": {
        const reference = str(p.reference, 50);
        const status = str(p.status, 30);
        if (!reference || !status) return json({ error: "reference e status obrigatórios" }, 400);
        const validStatuses = ["pending", "in_progress", "completed", "paused", "cancelled", "invoiced", "awaiting_purchase_order"];
        if (!validStatuses.includes(status)) return json({ error: "Estado inválido" }, 400);
        const { data: rows, error: findErr } = await db.from("work_orders")
          .select("id, reference").ilike("reference", `%${reference}%`).order("reference").limit(1);
        if (findErr) throw findErr;
        if (!rows?.length) return json({ error: "OT não encontrada" }, 404);
        const update: Record<string, unknown> = { status };
        const { error: updateErr } = await db.from("work_orders").update(update).eq("id", (rows[0] as any).id);
        if (updateErr) throw updateErr;
        return json({ data: { reference: (rows[0] as any).reference, status } });
      }
      case "adicionar_nota_ot": {
        const reference = str(p.reference, 50);
        const nota = str(p.nota ?? p.note, 1000);
        if (!reference || !nota) return json({ error: "reference e nota obrigatórios" }, 400);
        const { data: rows, error: findErr } = await db.from("work_orders")
          .select("id, reference, notes").ilike("reference", `%${reference}%`).order("reference").limit(1);
        if (findErr) throw findErr;
        if (!rows?.length) return json({ error: "OT não encontrada" }, 404);
        const ot = rows[0] as any;
        const timestamp = new Date().toISOString().slice(0, 16).replace("T", " ");
        const novasNotes = ot.notes ? `${ot.notes}\n[${timestamp}] ${nota}` : `[${timestamp}] ${nota}`;
        const { error: updateErr } = await db.from("work_orders").update({ notes: novasNotes }).eq("id", ot.id);
        if (updateErr) throw updateErr;
        return json({ data: { reference: ot.reference } });
      }
      case "atribuir_tecnico_ot": {
        const reference = str(p.reference, 50);
        const tecnicoNome = str(p.tecnico_nome, 100);
        if (!reference || !tecnicoNome) return json({ error: "reference e tecnico_nome obrigatórios" }, 400);
        const { data: otRows, error: otErr } = await db.from("work_orders")
          .select("id, reference").ilike("reference", `%${reference}%`).order("reference").limit(1);
        if (otErr) throw otErr;
        if (!otRows?.length) return json({ error: "OT não encontrada" }, 404);
        const otId = (otRows[0] as any).id;
        const s = tecnicoNome.replace(/[%,()]/g, " ");
        const { data: profiles, error: profErr } = await db.from("profiles")
          .select("id, name").ilike("name", `%${s}%`).limit(3);
        if (profErr) throw profErr;
        if (!profiles?.length) return json({ error: `Técnico '${tecnicoNome}' não encontrado` }, 404);
        if (profiles.length > 1) return json({ error: "Nome ambíguo", matches: profiles.map((x: any) => x.name) }, 400);
        const tecnicoId = (profiles[0] as any).id;
        const tecnicoName = (profiles[0] as any).name;
        const force = p.force === true || p.forcar === true; // `forcar` remains as a legacy alias.
        if (!force) {
          const { data: otDate } = await db.from("work_orders").select("scheduled_date").eq("id", otId).maybeSingle();
          if (otDate?.scheduled_date) {
            const woDay = String(otDate.scheduled_date).slice(0, 10);
            const { data: blocks, error: blockErr } = await db.from("profile_unavailabilities")
              .select("reason").eq("user_id", tecnicoId).eq("status", "approved").lte("start_date", woDay).gte("end_date", woDay).limit(1);
            if (blockErr) throw blockErr;
            const block = blocks?.[0] as any;
            if (block) {
              const reasonPt: Record<string, string> = { ferias: "férias", baixa: "baixa médica", folga: "folga", feriado: "feriado", outro: "indisponível" };
              return json({ warning: true, assigned: false, message: `${tecnicoName} está em ${reasonPt[block.reason] ?? "indisponível"} nesse dia. Confirmas mesmo assim? (repete com force: true)`, technician: tecnicoName, reason: block.reason }, 409);
            }
          }
        }
        const { error: assignErr } = await db.from("work_order_assignments")
          .upsert({ work_order_id: otId, user_id: tecnicoId }, { onConflict: "work_order_id,user_id" });
        if (assignErr) throw assignErr;
        return json({ data: { reference: (otRows[0] as any).reference, technician: tecnicoName } });
      }
      case "remover_tecnico_ot": {
        const parsed = writeSchemas.remover_tecnico_ot.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const order = await findWriteOrder(db, parsed.data.reference);
        if (order.response) return order.response;
        const technician = await findWriteProfile(db, parsed.data.tecnico_nome);
        if (technician.response) return technician.response;
        const { error } = await db.from("work_order_assignments").delete()
          .eq("work_order_id", order.data.id).eq("user_id", technician.data.id);
        if (error) throw error;
        return json({ data: { reference: order.data.reference, technician: technician.data.name } });
      }
      case "agendar_ot": {
        const parsed = writeSchemas.agendar_ot.safeParse({ ...p, date: p.date ?? p.data });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const order = await findWriteOrder(db, parsed.data.reference);
        if (order.response) return order.response;
        const scheduled_date = `${parsed.data.date}T${parsed.data.time}:00Z`;
        const { error } = await db.from("work_orders").update({ scheduled_date, needs_scheduling: false }).eq("id", order.data.id);
        if (error) throw error;
        return json({ data: { reference: order.data.reference, scheduled_date } });
      }
      case "criar_ot": {
        const parsed = writeSchemas.criar_ot.safeParse({ ...p, titulo: p.titulo ?? p.title,
          descricao: p.descricao ?? p.description, date: p.date ?? p.data });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        const client = await findWriteProfile(db, input.client_search, true);
        if (client.response) return client.response;
        const technician = input.tecnico_nome ? await findWriteProfile(db, input.tecnico_nome) : undefined;
        if (technician?.response) return technician.response;
        const scheduled_date = input.date ? `${input.date}T${input.time}:00Z` : null;
        // Omit reference: the database trigger allocates it under an advisory lock.
        const { data: created, error } = await db.from("work_orders").insert({ title: input.titulo,
          client_id: client.data.id, ...(() => { const types = input.service_types ?? [input.service_type]; return { service_type: legacyServiceType(types), service_types: types }; })(), priority: input.priority,
          description: input.descricao, status: "pending", scheduled_date, needs_scheduling: !scheduled_date })
          .select("id, reference").single();
        if (error) throw error;
        if (technician?.data) {
          const { error: assignmentError } = await db.from("work_order_assignments")
            .insert({ work_order_id: created.id, user_id: technician.data.id });
          if (assignmentError) return json({ data: created, error: "OT criada, mas a atribuição do técnico falhou; não repita a criação." }, 500);
        }
        return json({ data: created });
      }
      case "registar_horas_ot": {
        const parsed = writeSchemas.registar_horas_ot.safeParse({ ...p, horas: p.horas ?? p.hours, date: p.date ?? p.data });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        const order = await findWriteOrder(db, input.reference);
        if (order.response) return order.response;
        const technician = await findWriteProfile(db, "", false, input.user_id);
        if (technician.response) return technician.response;
        const start_time = `${input.date}T08:00:00Z`;
        const end = new Date(Date.parse(start_time) + input.horas * 3600000);
        if (!Number.isFinite(end.getTime())) return json({ error: "Número de horas inválido" }, 400);
        const { data: entry, error } = await db.from("time_entries").insert({ work_order_id: order.data.id,
          user_id: input.user_id, duration_hours: input.horas, start_time, end_time: end.toISOString(), work_regime: "labor" })
          .select("id").single();
        if (error) throw error;
        return json({ data: { reference: order.data.reference, hours: input.horas, entry_id: entry.id } });
      }
      case "editar_ot": {
        const parsed = writeSchemas.editar_ot.safeParse({ ...p, title: p.titulo ?? p.title,
          description: p.descricao ?? p.description, address: p.morada ?? p.address });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { reference, ...fields } = parsed.data;
        const update = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
        if (!Object.keys(update).length) return json({ error: "Nenhum campo para atualizar" }, 400);
        const order = await findWriteOrder(db, reference);
        if (order.response) return order.response;
        const row: Record<string, unknown> = { ...update };
        if (fields.service_types || fields.service_type) {
          const types = fields.service_types ?? [fields.service_type as string];
          row.service_types = types;
          row.service_type = legacyServiceType(types);
        }
        const { data: updated, error } = await db.from("work_orders").update(row).eq("id", order.data.id).select("id").single();
        if (error) throw error;
        if (!updated) return json({ error: "OT não encontrada" }, 404);
        return json({ data: { reference: order.data.reference, updated: Object.keys(update) } });
      }
      case "adicionar_material_ot": {
        const parsed = writeSchemas.adicionar_material_ot.safeParse({ ...p,
          description: p.descricao ?? p.description, quantity: p.quantidade ?? p.quantity, unit: p.unidade ?? p.unit });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { reference, ...material } = parsed.data;
        const order = await findWriteOrder(db, reference);
        if (order.response) return order.response;
        if (material.created_by) {
          const { data: creatorRoles, error: creatorRoleErr } = await db.from("user_roles")
            .select("user_id").eq("user_id", material.created_by)
            .in("role", ["employee", "manager"]).limit(1);
          if (creatorRoleErr) throw creatorRoleErr;
          if (!creatorRoles?.length) return json({ error: "Utilizador não encontrado ou sem permissão" }, 404);
        }
        const { data: inserted, error } = await db.from("work_order_materials")
          .insert({ work_order_id: order.data.id, ...material }).select("id").single();
        if (error) throw error;
        return json({ data: { reference: order.data.reference, material_id: inserted.id } });
      }
      case "remover_material_ot": {
        const parsed = writeSchemas.remover_material_ot.safeParse({ ...p, description: p.descricao ?? p.description });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const order = await findWriteOrder(db, parsed.data.reference);
        if (order.response) return order.response;
        const term = parsed.data.description.replace(/[%,()_]/g, " ").trim();
        const { data: materials, error: findError } = await db.from("work_order_materials")
          .select("id, description").eq("work_order_id", order.data.id).ilike("description", `%${term}%`).limit(3);
        if (findError) throw findError;
        if (!materials?.length) return json({ error: `Material '${parsed.data.description}' não encontrado na OT` }, 404);
        if (materials.length > 1) return json({ error: "Material ambíguo", matches: materials.map((material) => material.description) }, 400);
        const material = materials[0];
        const { data: removed, error } = await db.from("work_order_materials").delete()
          .eq("id", material.id).eq("work_order_id", order.data.id).select("id").single();
        if (error) throw error;
        if (!removed) return json({ error: "Material não encontrado na OT" }, 404);
        return json({ data: { reference: order.data.reference, removed: material.description } });
      }
      case "criar_cliente": {
        const parsed = writeSchemas.criar_cliente.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        // Verificar duplicado por nome/empresa antes de qualquer criação
        {
          const { data: clientRoles, error: crErr } = await db.from("user_roles").select("user_id").eq("role", "client");
          if (crErr) throw crErr;
          const clientIds = [...new Set((clientRoles ?? []).map((r: any) => r.user_id))];
          if (clientIds.length) {
            const nameTerm = (input.name).replace(/[%,()_]/g, " ");
            const companyTerm = (input.company_name ?? input.name).replace(/[%,()_]/g, " ");
            const { data: nameMatch, error: nmErr } = await db.from("profiles").select("id,name,company_name")
              .in("id", clientIds)
              .or(`name.ilike.%${nameTerm}%,company_name.ilike.%${companyTerm}%`)
              .limit(3);
            if (nmErr) throw nmErr;
            if (nameMatch?.length) {
              const names = nameMatch.map((row: any) => row.company_name || row.name);
              return json({ error: "Cliente já existe", matches: names }, 409);
            }
          }
        }
        if (input.email) {
          const { data: existing, error } = await db.from("client_emails").select("id")
            .ilike("email", input.email.replace(/[%_]/g, (value) => `\\${value}`)).limit(1);
          if (error) throw error;
          if (existing?.length) return json({ error: "Email já registado" }, 409);
        } else if (input.phone) {
          const { data: roles, error: roleError } = await db.from("user_roles").select("user_id").eq("role", "client");
          if (roleError) throw roleError;
          const ids = [...new Set((roles ?? []).map((role: any) => role.user_id))];
          if (ids.length) {
            const { data: existing, error } = await db.from("profiles").select("id").in("id", ids).eq("phone", input.phone).limit(1);
            if (error) throw error;
            if (existing?.length) return json({ error: "Telefone já registado" }, 409);
          }
        }
        const email = input.email ?? `cliente_${crypto.randomUUID()}@placeholder.nrtechsolucion.pt`;
        const { data: authData, error: authError } = await db.auth.admin.createUser({
          email, email_confirm: true, user_metadata: { name: input.name },
        });
        if (authError) {
          if (["email_exists", "user_already_exists"].includes(authError.code) || authError.message?.toLowerCase().includes("already")) {
            return json({ error: "Email já registado" }, 409);
          }
          throw authError;
        }
        const uid = authData?.user?.id;
        if (!uid) throw new Error("Falha ao criar a conta do cliente");
        try {
          const { data: profile, error: profileError } = await db.from("profiles").update({
            name: input.name, company_name: input.company_name ?? null,
            phone: input.phone ?? null, address: input.address ?? null,
          }).eq("id", uid).select("id").single();
          if (profileError) throw profileError;
          if (!profile) throw new Error("Perfil do cliente não encontrado");
          const { error: roleError } = await db.from("user_roles").upsert({
            user_id: uid, role: "client", approved: true,
          }, { onConflict: "user_id,role" });
          if (roleError) throw roleError;
          if (input.email) {
            const { error: emailError } = await db.from("client_emails").insert({ user_id: uid, email: input.email });
            if (emailError) throw emailError;
          }
        } catch (error) {
          const { error: cleanupError } = await db.auth.admin.deleteUser(uid);
          if (cleanupError) console.error("criar_cliente cleanup failed", { user_id: uid, code: cleanupError.code });
          throw error;
        }
        return json({ data: { id: uid, name: input.name, company_name: input.company_name ?? null } });
      }
      case "editar_cliente": {
        const parsed = writeSchemas.editar_cliente.safeParse({ ...p, phone: p.telefone ?? p.phone,
          address: p.morada ?? p.address, name: p.nome ?? p.name, company_name: p.empresa ?? p.company_name });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { client_search, email: newEmail, ...fields } = parsed.data;
        const update = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
        if (!Object.keys(update).length && !newEmail) return json({ error: "Nenhum campo para atualizar" }, 400);
        const client = await findWriteProfile(db, client_search, true);
        if (client.response) return client.response;
        const updatedFields: string[] = [];
        if (Object.keys(update).length) {
          const { data: updatedProfile, error } = await db.from("profiles").update(update).eq("id", client.data.id)
            .select("id").single();
          if (error) throw error;
          if (!updatedProfile) return json({ error: "Cliente não encontrado" }, 404);
          updatedFields.push(...Object.keys(update));
        }
        if (newEmail) {
          const { data: existing, error: findError } = await db.from("client_emails").select("id")
            .eq("user_id", client.data.id).order("created_at").limit(1).maybeSingle();
          if (findError) throw findError;
          const { error: emailError } = existing
            ? await db.from("client_emails").update({ email: newEmail }).eq("id", existing.id)
            : await db.from("client_emails").insert({ user_id: client.data.id, email: newEmail });
          if (emailError) throw emailError;
          updatedFields.push("email");
        }
        const name = (update.company_name as string) || client.data.company_name || (update.name as string) || client.data.name;
        return json({ data: { id: client.data.id, name, updated: updatedFields } });
      }
      case "listar_equipamentos": {
        const search = str(p.search, 100);
        const clientSearch = str(p.client_search, 100);
        let q = db.from("equipments")
          .select("id, name, brand, model, serial_number, category, equipment_type, location, manufacture_year, client:profiles!equipments_client_id_fkey(id, name, company_name)")
          .order("name").limit(limit);
        if (clientSearch) {
          const c = await findWriteProfile(db, clientSearch, true);
          if (c.response) return c.response;
          q = q.eq("client_id", c.data.id);
        }
        if (search) {
          const term = search.replace(/[%,()_]/g, " ");
          q = q.or(`name.ilike.%${term}%,brand.ilike.%${term}%,model.ilike.%${term}%,serial_number.ilike.%${term}%`);
        }
        const { data, error } = await q;
        if (error) throw error;
        return json({ data: data ?? [], count: (data ?? []).length });
      }
      case "criar_equipamento": {
        const parsed = writeSchemas.criar_equipamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { client_search, ...f } = parsed.data;
        const client = await findWriteProfile(db, client_search, true);
        if (client.response) return client.response;
        const { data: eq, error } = await db.from("equipments").insert({
          client_id: client.data.id, name: f.name, category: f.category, equipment_type: f.equipment_type,
          brand: f.brand ?? null, model: f.model ?? null, serial_number: f.serial_number ?? null,
          outdoor_model: f.outdoor_model ?? null, outdoor_serial_number: f.outdoor_serial_number ?? null,
          manufacture_year: f.manufacture_year ?? null, location: f.location ?? null, notes: f.notes ?? null,
        }).select("id, name").single();
        if (error) throw error;
        return json({ data: { id: eq.id, name: eq.name, client: client.data.company_name || client.data.name } });
      }
      case "editar_equipamento": {
        const parsed = writeSchemas.editar_equipamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { equipment_search, client_search: eqClient, ...fields } = parsed.data;
        const update = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
        if (!Object.keys(update).length) return json({ error: "Nenhum campo para atualizar" }, 400);
        const term = equipment_search.replace(/[%,()_]/g, " ");
        let eqQuery = db.from("equipments").select("id, name, serial_number")
          .or(`name.ilike.%${term}%,serial_number.ilike.%${term}%`).limit(6);
        if (eqClient) {
          const c = await findWriteProfile(db, eqClient, true);
          if (c.response) return c.response;
          eqQuery = eqQuery.eq("client_id", c.data.id);
        }
        const { data: eqs, error: findError } = await eqQuery;
        if (findError) throw findError;
        if (!eqs?.length) return json({ error: "Equipamento não encontrado" }, 404);
        if (eqs.length > 1) return json({ error: "Equipamento ambíguo", matches: eqs.map((e: any) => e.serial_number ? `${e.name} (${e.serial_number})` : e.name) }, 400);
        const { data: updated, error } = await db.from("equipments").update(update).eq("id", eqs[0].id).select("id, name").single();
        if (error) throw error;
        return json({ data: { id: updated.id, name: updated.name, updated: Object.keys(update) } });
      }
      case "criar_funcionario": {
        const parsed = writeSchemas.criar_funcionario.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        // No password is returned: the employee sets it through the recovery email.
        const { data: authData, error: authError } = await db.auth.admin.createUser({
          email: input.email, email_confirm: true, user_metadata: { name: input.name },
        });
        if (authError) {
          if (["email_exists", "user_already_exists"].includes(authError.code ?? "") || authError.message?.toLowerCase().includes("already"))
            return json({ error: "Email já registado" }, 409);
          throw authError;
        }
        const uid = authData?.user?.id;
        if (!uid) throw new Error("Falha ao criar a conta");
        try {
          const { error: profileError } = await db.from("profiles").update({
            name: input.name, phone: input.phone ?? null, address: input.address ?? null, nif: input.nif ?? null,
          }).eq("id", uid);
          if (profileError) throw profileError;
          const { error: roleError } = await db.from("user_roles").upsert(
            { user_id: uid, role: "employee", approved: true }, { onConflict: "user_id,role" });
          if (roleError) throw roleError;
          const { error: clientRoleError } = await db.from("user_roles").delete().eq("user_id", uid).eq("role", "client");
          if (clientRoleError) throw clientRoleError;
        } catch (err) {
          const { error: cleanupError } = await db.auth.admin.deleteUser(uid);
          if (cleanupError) console.error("criar_funcionario cleanup failed", { user_id: uid });
          throw err;
        }
        let passwordEmailSent = false;
        try {
          const { error: mailError } = await db.functions.invoke("send-recovery-email", { body: { email: input.email } });
          passwordEmailSent = !mailError;
        } catch (_) { passwordEmailSent = false; }
        return json({ data: { id: uid, name: input.name, email: input.email, password_email_sent: passwordEmailSent } });
      }
      case "editar_funcionario": {
        const parsed = writeSchemas.editar_funcionario.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { search, nome, telefone, morada, nif } = parsed.data;
        const update: Record<string, string> = {};
        if (nome) update.name = nome;
        if (telefone) update.phone = telefone;
        if (morada) update.address = morada;
        if (nif) update.nif = nif;
        if (!Object.keys(update).length) return json({ error: "Nenhum campo para atualizar" }, 400);
        const employee = await findWriteProfile(db, search, false);
        if (employee.response) return employee.response;
        const { data: updated, error } = await db.from("profiles").update(update).eq("id", employee.data.id).select("id, name").single();
        if (error) throw error;
        return json({ data: { id: updated.id, name: updated.name, updated: Object.keys(update) } });
      }
      case "apagar_registo_horas": {
        const parsed = writeSchemas.apagar_registo_horas.safeParse({ ...p, date: p.date ?? p.data });
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        const order = await findWriteOrder(db, input.reference);
        if (order.response) return order.response;
        let query = db.from("time_entries").select("id, duration_hours, start_time, profiles!time_entries_user_id_fkey(name)")
          .eq("work_order_id", order.data.id).gte("start_time", input.date).lt("start_time", nextDay(input.date))
          .order("start_time", { ascending: false });
        if (input.user_id) query = query.eq("user_id", input.user_id);
        const { data: entries, error: findError } = await query.limit(5);
        if (findError) throw findError;
        if (!entries?.length) return json({ error: `Sem registos de horas para ${order.data.reference} em ${input.date}` }, 404);
        if (entries.length > 1) return json({ error: "Múltiplos registos encontrados", entries: entries.map((entry: any) => ({
          id: entry.id, hours: entry.duration_hours, time: entry.start_time, technician: entry.profiles?.name })) }, 400);
        const entry = entries[0];
        let deletion = db.from("time_entries").delete().eq("id", entry.id).eq("work_order_id", order.data.id)
          .gte("start_time", input.date).lt("start_time", nextDay(input.date));
        if (input.user_id) deletion = deletion.eq("user_id", input.user_id);
        const { data: deleted, error } = await deletion.select("id, duration_hours").single();
        if (error) throw error;
        if (!deleted) return json({ error: "Registo de horas não encontrado" }, 404);
        return json({ data: { reference: order.data.reference, deleted_hours: deleted.duration_hours, date: input.date } });
      }
      case "criar_orcamento": {
        const parsed = writeSchemas.criar_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        const client = await findWriteProfile(db, input.client_search, true);
        if (client.response) return client.response;
        // Same source as the Quotes page: phone/address from profiles, email from client_emails.
        const { data: clientRow, error: clientError } = await db.from("profiles")
          .select("id, name, company_name, phone, address, nif").eq("id", client.data.id).single();
        if (clientError) throw clientError;
        const { data: emails, error: emailError } = await db.from("client_emails")
          .select("email").eq("user_id", client.data.id).order("created_at", { ascending: true }).limit(1);
        if (emailError) throw emailError;
        if (input.created_by) {
          const { data: creatorRoles, error: creatorRoleErr } = await db.from("user_roles")
            .select("user_id").eq("user_id", input.created_by)
            .in("role", ["employee", "manager"]).limit(1);
          if (creatorRoleErr) throw creatorRoleErr;
          if (!creatorRoles?.length) return json({ error: "Utilizador não encontrado ou sem permissão" }, 404);
        }
        const round2 = (v: number) => Math.round(v * 100) / 100;
        const items = input.items.map((item) => ({ ...item, total: round2(item.quantity * item.unit_price) }));
        const subtotal = round2(items.reduce((s, item) => s + item.total, 0));
        const vat_rate = 0.22;
        const vat_amount = round2(subtotal * vat_rate);
        const total = round2(subtotal + vat_amount);
        const valid_until = new Date(Date.now() + input.valid_days * 86400000).toISOString().slice(0, 10);
        // Omit reference: the database trigger allocates it.
        const { data: created, error } = await db.from("quotes").insert({
          client_id: clientRow.id,
          client_name: clientRow.company_name || clientRow.name,
          client_nif: clientRow.nif ?? null,
          client_address: clientRow.address,
          client_phone: clientRow.phone,
          client_email: emails?.[0]?.email ?? null,
          items, subtotal, vat_rate, vat_amount, total,
          valid_days: input.valid_days, valid_until,
          requires_visit: input.requires_visit,
          notes: input.notes ?? null,
          created_by: input.created_by ?? null,
          status: "rascunho",
        }).select().single();
        if (error) throw error;
        return json({ data: created });
      }
      case "listar_orcamentos": {
        let q = db.from("quotes")
          .select("reference, client_name, total, status, created_at, valid_until")
          .order("created_at", { ascending: false })
          .limit(Math.min(Math.max(Number(p.limit) || 10, 1), 500));
        const status = str(p.status, 30);
        if (status) q = q.eq("status", status);
        const { data, error } = await q;
        if (error) throw error;
        return json({ data, count: data.length });
      }
      case "buscar_orcamento": {
        const ref = str(p.reference, 50);
        if (!ref) return json({ error: "reference obrigatório" }, 400);
        let { data, error } = await db.from("quotes").select("*").eq("reference", ref).maybeSingle();
        if (error) throw error;
        if (!data) {
          const r = await db.from("quotes").select("*").ilike("reference", `%${ref.replace(/[%_]/g, "")}%`).order("created_at", { ascending: false }).limit(2);
          if (r.error) throw r.error;
          if ((r.data?.length ?? 0) > 1) return json({ error: "Referência ambígua", matches: r.data!.map((q: any) => q.reference) }, 409);
          data = r.data?.[0] ?? null;
        }
        if (!data) return json({ error: "Orçamento não encontrado" }, 404);
        return json({ data });
      }
      case "marcar_orcamento_enviado": {
        const ref = str(p.reference, 50);
        if (!ref) return json({ error: "reference obrigatório" }, 400);
        const { data, error } = await db.from("quotes").update({ status: "enviado", sent_at: new Date().toISOString() })
          .eq("reference", ref).select("reference");
        if (error) throw error;
        if (!data?.length) return json({ error: "Orçamento não encontrado" }, 404);
        return json({ data: { reference: data[0].reference } });
      }
      case "enviar_email_orcamento": {
        const parsed = z.object({
          reference: z.string().trim().min(1).max(50),
          client_email: z.string().trim().email(),
          client_name: z.string().trim().max(200).optional(),
          pdf_base64: z.string().min(10).max(15_000_000),
          filename: z.string().trim().max(150).optional(),
          subtotal: z.coerce.number().finite().optional(),
          vat_amount: z.coerce.number().finite().optional(),
          total: z.coerce.number().finite().optional(),
          valid_until: z.string().trim().max(30).optional(),
        }).safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const i = parsed.data;
        const key = Deno.env.get("RESEND_API_KEY");
        if (!key) return json({ error: "Serviço de email não configurado" }, 500);
        const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
        const eur = (v?: number) => v == null ? "-" : `${v.toFixed(2).replace(".", ",")} €`;
        const content = i.pdf_base64.replace(/^data:[^,]*,/, "");
        const filename = (i.filename || `${i.reference}.pdf`).replace(/[^\w.\-]/g, "_");
        const html = `<div style="font-family:Arial,sans-serif;color:#222">
<p>Olá ${esc(i.client_name || "")},</p>
<p>Segue em anexo o orçamento <strong>${esc(i.reference)}</strong>.</p>
<table style="border-collapse:collapse">
<tr><td style="padding:4px 12px 4px 0">Subtotal</td><td>${eur(i.subtotal)}</td></tr>
<tr><td style="padding:4px 12px 4px 0">IVA</td><td>${eur(i.vat_amount)}</td></tr>
<tr><td style="padding:4px 12px 4px 0"><strong>Total</strong></td><td><strong>${eur(i.total)}</strong></td></tr>
${i.valid_until ? `<tr><td style="padding:4px 12px 4px 0">Válido até</td><td>${esc(i.valid_until)}</td></tr>` : ""}
</table>
<p>Para qualquer esclarecimento, responda a este email.</p>
<p>Cumprimentos,<br/>NR Tech Solution</p></div>`;
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "NR Tech Solution <geral@nrtechsolucion.pt>", to: [i.client_email],
            subject: `Orçamento ${i.reference} — NR Tech Solution`, html,
            attachments: [{ filename, content }],
          }),
        });
        if (!res.ok) return json({ error: `Falha no envio do email: ${(await res.text()).slice(0, 300)}` }, 502);
        return json({ data: { sent: true } });
      }
      case "procurar_cliente_orcamento": {
        const parsed = quoteSchemas.procurar_cliente_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { data: roles, error: re } = await db.from("user_roles").select("user_id").eq("role", "client");
        if (re) throw re;
        const ids = [...new Set((roles ?? []).map((r: any) => r.user_id))];
        const term = parsed.data.search.replace(/[%,()_]/g, " ");
        const { data: rows, error } = await db.from("profiles").select("id, name, company_name, nif, phone, address")
          .in("id", ids).or(`name.ilike.%${term}%,company_name.ilike.%${term}%,nif.ilike.%${term}%`).limit(10);
        if (error) throw error;
        const { data: emails } = await db.from("client_emails").select("user_id, email").in("user_id", (rows ?? []).map((r: any) => r.id));
        return json({ data: (rows ?? []).map((r: any) => ({ ...r, emails: (emails ?? []).filter((e: any) => e.user_id === r.id).map((e: any) => e.email), whatsapp: normalizeWhatsappNumber(r.phone) })) });
      }
      case "resumo_orcamento": {
        const parsed = quoteSchemas.resumo_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const q = await findQuote(db, parsed.data.reference);
        if (q.response) return q.response;
        return json({ data: quoteSummary(q.data) });
      }
      case "editar_orcamento": {
        const parsed = quoteSchemas.editar_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const i = parsed.data;
        const q = await findQuote(db, i.reference);
        if (q.response) return q.response;
        const patch: Record<string, unknown> = {};
        if (i.client_search) {
          const c = await findWriteProfile(db, i.client_search, true);
          if (c.response) return c.response;
          const { data: row } = await db.from("profiles").select("id, name, company_name, phone, address, nif").eq("id", c.data.id).single();
          const { data: em } = await db.from("client_emails").select("email").eq("user_id", row.id).order("created_at").limit(1);
          Object.assign(patch, { client_id: row.id, client_name: row.company_name || row.name, client_nif: row.nif, client_address: row.address, client_phone: row.phone, client_email: em?.[0]?.email ?? null });
        }
        if (i.valid_days) {
          const base = new Date(q.data.created_at ?? Date.now());
          Object.assign(patch, { valid_days: i.valid_days, valid_until: new Date(base.getTime() + i.valid_days * 86400000).toISOString().slice(0, 10) });
        }
        for (const k of ["requires_visit", "notes", "internal_notes", "client_email", "client_phone"] as const) if (i[k] !== undefined) patch[k] = i[k];
        if (i.vat_rate !== undefined) {
          const t = computeQuoteTotals(q.data.items ?? [], i.vat_rate);
          Object.assign(patch, t);
        }
        const { data, error } = await db.from("quotes").update(patch).eq("id", q.data.id).select().single();
        if (error) throw error;
        return json({ data: quoteSummary(data) });
      }
      case "adicionar_linha_orcamento": {
        const parsed = quoteSchemas.adicionar_linha_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { reference, ...line } = parsed.data;
        const q = await findQuote(db, reference);
        if (q.response) return q.response;
        return await saveQuoteLines(db, q.data, [...(q.data.items ?? []), line]);
      }
      case "editar_linha_orcamento": {
        const parsed = quoteSchemas.editar_linha_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const { reference, line, ...changes } = parsed.data;
        const q = await findQuote(db, reference);
        if (q.response) return q.response;
        const items = [...(q.data.items ?? [])];
        if (!items[line - 1]) return json({ error: `Linha ${line} não existe`, lines: items.length }, 404);
        items[line - 1] = { ...items[line - 1], ...Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)) };
        return await saveQuoteLines(db, q.data, items);
      }
      case "remover_linha_orcamento": {
        const parsed = quoteSchemas.remover_linha_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const q = await findQuote(db, parsed.data.reference);
        if (q.response) return q.response;
        const items = [...(q.data.items ?? [])];
        if (!items[parsed.data.line - 1]) return json({ error: `Linha ${parsed.data.line} não existe` }, 404);
        if (items.length === 1) return json({ error: "O orçamento tem de ter pelo menos uma linha" }, 400);
        items.splice(parsed.data.line - 1, 1);
        return await saveQuoteLines(db, q.data, items);
      }
      case "enviar_orcamento": {
        const parsed = quoteSchemas.enviar_orcamento.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const i = parsed.data;
        const found = await findQuote(db, i.reference);
        if (found.response) return found.response;
        const q = found.data;
        const channels = channelsFor(i.canal);
        const email = i.email ?? q.client_email;
        let phone = normalizeWhatsappNumber(i.telefone ?? q.client_phone);
        if (channels.includes("email") && !email) return json({ error: "Falta o email do cliente" }, 400);
        if (channels.includes("whatsapp") && !phone) return json({ error: "Falta um telemóvel válido para WhatsApp" }, 400);
        let woRef: string | undefined;
        if (q.work_order_id) { const { data: wo } = await db.from("work_orders").select("reference").eq("id", q.work_order_id).maybeSingle(); woRef = wo?.reference; }
        const doc = drawQuotePdf(new jsPDF(), {
          logo: await loadLogo(), reference: q.reference, date: String(q.created_at ?? new Date().toISOString()).slice(0, 10),
          valid_until: q.valid_until, requires_visit: !!q.requires_visit, client_name: q.client_name ?? "",
          client_nif: q.client_nif ?? undefined, client_address: q.client_address ?? undefined, client_phone: q.client_phone ?? undefined,
          client_email: q.client_email ?? undefined, items: q.items ?? [], subtotal: Number(q.subtotal), vat_rate: Number(q.vat_rate),
          vat_amount: Number(q.vat_amount), total: Number(q.total), notes: q.notes ?? undefined, work_order_reference: woRef,
        });
        const pdf: ArrayBuffer = doc.output("arraybuffer");
        const results: Record<string, any> = {};
        const subject = `Orçamento ${q.reference} — NR Tech Solution`;
        const logUser = q.client_id ?? q.created_by;
        if (channels.includes("email")) {
          const r = await sendQuoteEmail(q, email!, b64(pdf), i.mensagem);
          results.email = { ...r, to: email! };
          if (logUser) await db.from("email_logs").insert({ user_id: logUser, email: email!, subject, notification_type: "quote_sent", status: r.ok ? "sent" : "failed", error_message: r.ok ? null : r.error, work_order_id: q.work_order_id });
        }
        if (channels.includes("whatsapp")) {
          const r: any = await sendQuoteWhatsapp(db, q, phone!, pdf, i.mensagem);
          results.whatsapp = { ...r, to: phone! };
          if (logUser && !r.pending_agent) await db.from("email_logs").insert({ user_id: logUser, email: `whatsapp:+${phone}`, subject, notification_type: "quote_whatsapp", status: r.ok ? "sent" : "failed", error_message: r.ok ? null : r.error, work_order_id: q.work_order_id });
        }
        const sent = anyChannelSent(results);
        if (sent) await db.from("quotes").update({ status: q.status === "rascunho" ? "enviado" : q.status, sent_at: new Date().toISOString() }).eq("id", q.id);
        const pending = !!results.whatsapp?.pending_agent;
        return json({ data: { reference: q.reference, sent, pending_agent_whatsapp: pending, results } }, sent || pending ? 200 : 502);
      }
      case "confirmar_whatsapp_orcamento": {
        const parsed = z.object({ reference: referenceInput, telefone: z.string().trim().max(50), ok: booleanInput, erro: z.string().trim().max(500).optional() }).safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const i = parsed.data;
        const found = await findQuote(db, i.reference);
        if (found.response) return found.response;
        const q = found.data;
        const phone = normalizeWhatsappNumber(i.telefone) ?? i.telefone;
        const logUser = q.client_id ?? q.created_by;
        if (logUser) await db.from("email_logs").insert({ user_id: logUser, email: `whatsapp:+${phone}`, subject: `Orçamento ${q.reference} — NR Tech Solution`, notification_type: "quote_whatsapp", status: i.ok ? "sent" : "failed", error_message: i.ok ? null : (i.erro ?? "Falha reportada pelo agente"), work_order_id: q.work_order_id });
        if (i.ok) await db.from("quotes").update({ status: q.status === "rascunho" ? "enviado" : q.status, sent_at: new Date().toISOString() }).eq("id", q.id);
        return json({ data: { ok: true, reference: q.reference, confirmed: i.ok } });
      }
      case "atualizar_status_tecnico_ot": {
        const parsed = writeSchemas.atualizar_status_tecnico_ot.safeParse(p);
        if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
        const input = parsed.data;
        const order = await findWriteOrder(db, input.reference);
        if (order.response) return order.response;
        const technician = await findWriteProfile(db, input.tecnico_nome);
        if (technician.response) return technician.response;
        const { data: updated, error } = await db.from("work_order_assignments")
          .update({ tecnico_status: input.tecnico_status })
          .eq("work_order_id", order.data.id).eq("user_id", technician.data.id)
          .select("user_id, tecnico_status").maybeSingle();
        if (error) throw error;
        if (!updated) return json({ error: "Técnico não atribuído à OT" }, 404);
        return json({ data: { reference: order.data.reference, technician: technician.data.name, tecnico_status: updated.tecnico_status } });
      }
      default:
        return json({ error: `Unknown action '${action}'`, supported: ["listar_ots", "detalhe_ot", "listar_clientes", "listar_contratos", "historico_equipamento", "registos_horas", "ots_atrasadas", "horas_equipa", "resumo_dia", "equipamentos_cliente", "materiais_usados", "disponibilidade_equipa", "relatorio_mensal", "atualizar_estado_ot", "adicionar_nota_ot", "atribuir_tecnico_ot", "remover_tecnico_ot", "agendar_ot", "criar_ot", "registar_horas_ot", "editar_ot", "adicionar_material_ot", "remover_material_ot", "criar_cliente", "editar_cliente", "listar_equipamentos", "criar_equipamento", "editar_equipamento", "criar_funcionario", "editar_funcionario", "apagar_registo_horas", "criar_orcamento", "listar_orcamentos", "buscar_orcamento", "marcar_orcamento_enviado", "enviar_email_orcamento", "procurar_cliente_orcamento", "resumo_orcamento", "editar_orcamento", "adicionar_linha_orcamento", "editar_linha_orcamento", "remover_linha_orcamento", "enviar_orcamento", "confirmar_whatsapp_orcamento", "listar_indisponibilidades", "adicionar_indisponibilidade", "remover_indisponibilidade", "editar_indisponibilidade", "horas_por_cliente", "atualizar_status_tecnico_ot"] }, 400);
    }
  } catch (e: any) {
    console.error(action, e);
    return json({ error: e?.message ?? "Internal error" }, 500);
  }
});
