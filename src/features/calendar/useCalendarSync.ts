import { useEffect, useState } from 'react';
import { CalendarSyncStatus } from '../../types';
import { subscribeToCalendarSync } from '../../services/firebase';

/** The Apps Script reports at least every 15 minutes; beyond this it is considered stopped */
const STALE_AFTER_MS = 30 * 60 * 1000;

/** Live status of the calendar Apps Script (sync/calendar.status) */
export function useCalendarSync(): CalendarSyncStatus | null {
  const [status, setStatus] = useState<CalendarSyncStatus | null>(null);
  useEffect(() => subscribeToCalendarSync(setStatus), []);
  return status;
}

export function isSyncScriptAlive(status: CalendarSyncStatus | null): boolean {
  const last = status?.lastCheckAt ? new Date(status.lastCheckAt).getTime() : 0;
  return Date.now() - last < STALE_AFTER_MS;
}
