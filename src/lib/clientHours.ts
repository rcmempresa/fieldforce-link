import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { pt } from "date-fns/locale";
import { entryRegime } from "@/lib/workRegime";

export interface ClientHoursWorkOrder { id: string; reference?: string | null; title?: string | null }
export interface ClientHoursEntry {
  work_order_id: string;
  duration_hours: number | null;
  start_time: string | null;
  work_regime?: string | null;
}
export interface MonthlyHours { month: Date; hours: number; labor: number; after: number; label: string }
export interface ClientHoursStats {
  today: number;
  thisWeek: number;
  thisMonth: number;
  monthlyHistory: MonthlyHours[];
  byWorkOrder: Record<string, { hours: number; reference: string; title: string }>;
  totalLabor: number;
  totalAfter: number;
}

/**
 * Horas de um cliente, agrupadas pela data real do trabalho (start_time).
 * Única fonte do cálculo para a ficha do cliente (gerente) e o painel do cliente,
 * para os dois lados mostrarem sempre os mesmos números.
 */
export function computeClientHoursStats(
  workOrders: ClientHoursWorkOrder[],
  timeEntries: ClientHoursEntry[],
  now: Date = new Date(),
): ClientHoursStats {
  const todayStart = startOfDay(now), todayEnd = endOfDay(now);
  const weekStart = startOfWeek(now, { locale: pt }), weekEnd = endOfWeek(now, { locale: pt });
  const monthStart = startOfMonth(now), monthEnd = endOfMonth(now);

  const months: Record<string, { hours: number; labor: number; after: number }> = {};
  for (let i = 0; i < 12; i++) months[format(subMonths(now, i), "yyyy-MM")] = { hours: 0, labor: 0, after: 0 };

  const byWo: ClientHoursStats["byWorkOrder"] = {};
  workOrders.forEach((wo) => {
    byWo[wo.id] = { hours: 0, reference: wo.reference || "N/A", title: wo.title || "N/A" };
  });

  let today = 0, thisWeek = 0, thisMonth = 0, totalLabor = 0, totalAfter = 0;
  timeEntries.forEach((entry) => {
    const hours = Number(entry.duration_hours) || 0;
    if (!byWo[entry.work_order_id]) return;
    byWo[entry.work_order_id].hours += hours;
    if (hours === 0 || !entry.start_time) return;
    const d = new Date(entry.start_time);
    const regime = entryRegime(entry);
    if (regime === "labor") totalLabor += hours; else totalAfter += hours;
    if (d >= todayStart && d <= todayEnd) today += hours;
    if (d >= weekStart && d <= weekEnd) thisWeek += hours;
    if (d >= monthStart && d <= monthEnd) thisMonth += hours;
    const m = months[format(d, "yyyy-MM")];
    if (m) {
      m.hours += hours;
      if (regime === "labor") m.labor += hours; else m.after += hours;
    }
  });

  const monthlyHistory = Object.entries(months)
    .map(([key, v]) => {
      const [y, mo] = key.split("-");
      const month = new Date(parseInt(y), parseInt(mo) - 1, 1);
      return { month, ...v, label: format(month, "MMMM 'de' yyyy", { locale: pt }) };
    })
    .sort((a, b) => b.month.getTime() - a.month.getTime());

  const byWorkOrder: ClientHoursStats["byWorkOrder"] = {};
  Object.entries(byWo).forEach(([id, d]) => { if (d.hours > 0) byWorkOrder[id] = d; });

  return { today, thisWeek, thisMonth, monthlyHistory, byWorkOrder, totalLabor, totalAfter };
}
