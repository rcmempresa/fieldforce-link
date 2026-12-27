import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { PendingUnavailabilityRequests } from "@/components/employees/PendingUnavailabilityRequests";
import { UNAVAILABILITY_CHANGED, type Unavailability } from "@/lib/unavailability";

const REQUEST = "unavailability_request";
const requestIdOf = (n: { type: string; payload: any }) => {
  if (n.type !== REQUEST) return null;
  let p = n.payload;
  if (typeof p === "string") { try { p = JSON.parse(p); } catch { p = null; } }
  return (p?.request_id as string) ?? null;
};

interface Notification {
  id: string;
  work_order_id: string | null;
  type: string;
  payload: any;
  created_at: string;
  status: string;
}

export function Notifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  // Day-block requests referenced by the shown notices, keyed by request id.
  const [requests, setRequests] = useState<Record<string, Unavailability>>({});
  const navigate = useNavigate();

  useEffect(() => {
    fetchNotifications();
    
    // Subscribe to new notifications
    const reload = () => { fetchNotifications(); };
    const channel = supabase
      .channel(`notifications-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "profile_unavailabilities" }, reload)
      .subscribe();
    window.addEventListener(UNAVAILABILITY_CHANGED, reload);
    window.addEventListener("focus", reload);

    return () => {
      window.removeEventListener(UNAVAILABILITY_CHANGED, reload);
      window.removeEventListener("focus", reload);
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchNotifications = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5);

    if (!data) return;

    // Requests still waiting for a decision stay pinned on top, outside the 5 most recent.
    const cols = "id, user_id, start_date, end_date, reason, notes, status, review_note";
    const { data: pendingRows } = await supabase.from("profile_unavailabilities")
      .select(cols).eq("status", "pending").order("start_date", { ascending: true }).limit(200);
    const pendingIds = (pendingRows ?? []).map((r) => r.id);
    let pinned: Notification[] = [];
    if (pendingIds.length) {
      const { data: notices } = await supabase.from("notifications").select("*")
        .eq("user_id", user.id).eq("type", REQUEST)
        .in("payload->>request_id", pendingIds)
        .order("created_at", { ascending: false });
      pinned = (notices ?? []) as Notification[];
    }
    const rest = (data as Notification[]).filter((n) => !pinned.some((p) => p.id === n.id));
    const byId: Record<string, Unavailability> = Object.fromEntries((pendingRows ?? []).map((r) => [r.id, r as Unavailability]));
    const decidedIds = rest.map(requestIdOf).filter((id): id is string => !!id && !byId[id]);
    if (decidedIds.length) {
      const { data: decided } = await supabase.from("profile_unavailabilities").select(cols).in("id", decidedIds);
      (decided ?? []).forEach((r) => { byId[r.id] = r as Unavailability; });
    }
    const list = [...pinned, ...rest];
    setRequests(byId);
    setNotifications(list);
    setUnreadCount(list.filter(n => n.status === "queued").length);
  };

  const markAsRead = async (notificationId: string) => {
    await supabase
      .from("notifications")
      .update({ status: "read" })
      .eq("id", notificationId);
    fetchNotifications();
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (notification.work_order_id) {
      await markAsRead(notification.id);
      navigate(`/work-orders/${notification.work_order_id}`);
    }
  };

  const getPayload = (payload: any) => {
    if (typeof payload === 'string') {
      try {
        return JSON.parse(payload);
      } catch {
        return {};
      }
    }
    return payload || {};
  };

  if (notifications.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Notificações
          {unreadCount > 0 && (
            <Badge variant="destructive" className="ml-auto">
              {unreadCount}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {notifications.map((notification) => {
            const payload = getPayload(notification.payload);
            const request = requests[requestIdOf(notification) ?? ""];
            return (
              <div
                key={notification.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors cursor-pointer hover:bg-accent/50 ${
                  notification.status === "queued" ? "bg-primary/5 border-primary/20" : ""
                }`}
                onClick={() => handleNotificationClick(notification)}
              >
                <div className="flex-1 space-y-1">
                  <p className="text-sm font-medium">
                    {payload.message || "Nova notificação"}
                  </p>
                  {payload.client_name && (
                    <p className="text-xs text-muted-foreground">
                      Cliente: {payload.client_name}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {new Date(notification.created_at).toLocaleString("pt-PT")}
                  </p>
                  {request?.status === "pending" && (
                    <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                      <PendingUnavailabilityRequests requests={[request]} nameOf={() => undefined}
                        onChanged={() => markAsRead(notification.id)} />
                    </div>
                  )}
                  {request?.status === "approved" && <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Aprovado</Badge>}
                  {request?.status === "rejected" && <Badge variant="destructive">Recusado</Badge>}
                </div>
                {notification.status === "queued" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      markAsRead(notification.id);
                    }}
                  >
                    Marcar como lida
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
