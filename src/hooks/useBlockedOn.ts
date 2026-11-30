import { useMemo } from "react";
import { useUnavailabilities } from "@/hooks/useUnavailabilities";
import { blockLabel, blockedUserIds, toDay } from "@/lib/unavailability";

/** Today-onwards unavailabilities plus a lookup of who is blocked on a given date. */
export function useBlockedLookup() {
  const today = toDay(new Date());
  const { data } = useUnavailabilities(today);
  return useMemo(() => ({
    data,
    blockedOn: (date?: string | Date | null) =>
      date ? blockedUserIds(data, toDay(new Date(date))) : new Set<string>(),
    labelFor: (userId: string, date?: string | Date | null) =>
      date ? blockLabel(data, userId, toDay(new Date(date))) : null,
  }), [data]);
}
