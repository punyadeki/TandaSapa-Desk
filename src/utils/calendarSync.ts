import { Project, CalendarSettings, MasterPaket } from '../types';
import { formatCurrencyIDR, formatDate } from './formatters';

export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = {
  connected: true,
  accountEmail: 'tandasapainvitation@gmail.com',
  calendarId: '', // diisi di Pengaturan → Google Calendar, tersimpan di Firestore
  embedUrl: '',
  embedCode: '',
  autoCreateEvent: true,
  includeInvoiceDesc: true,
  includeCrew: true,
  includeContact: true,
  eventPrefix: '[Tandasapa]',
  defaultDurationHours: 3,
  enableAlarms: true,
  lastSyncedAt: new Date().toISOString()
};

const STORAGE_KEY = 'tanda_sapa_calendar_settings';

/**
 * Ambil ID kalender dari teks yang ditempel: ID langsung, link berlangganan (cid=…) atau alamat iCal. Bagian
 * "private-…" di alamat iCal adalah kunci baca rahasia, jadi sengaja dibuang.
 */
export function parseCalendarId(text: string): string {
  const t = text.trim();
  const raw = /\/calendar\/ical\/([^/]+)\//.exec(t)?.[1] ?? /[?&](?:cid|src)=([^&#]+)/.exec(t)?.[1];
  if (!raw) return t;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

// Bump when the default team calendar changes: saved calendarId/embed values from older
// versions are discarded once so every browser switches to the current default calendar
const CALENDAR_CONFIG_VERSION = 2;

/**
 * Resolves standard event duration based on package selection or master packages.
 * Standard package: 3 hours after start time
 * Premium package: 5 hours after start time
 * Or customized via Master Paket durationHours
 */
export function getPackageDurationHours(
  packageName?: string,
  masterPaketList?: MasterPaket[],
  fallbackHours = 3
): number {
  if (!packageName) return fallbackHours;

  // 1. Check provided masterPaketList
  if (masterPaketList && masterPaketList.length > 0) {
    const matched = masterPaketList.find(
      p => p.namaPaket.toLowerCase().trim() === packageName.toLowerCase().trim()
    );
    if (matched && matched.durationHours && matched.durationHours > 0) {
      return matched.durationHours;
    }
  }

  // 2. Check saved master paket in localStorage (if updated in Master Data view)
  try {
    // App keeps the v11 key in sync with Firestore; the legacy key is only a fallback
    const stored = localStorage.getItem('tandasapa_tracker_paket_v11') || localStorage.getItem('tanda_sapa_master_paket');
    if (stored) {
      const parsed: MasterPaket[] = JSON.parse(stored);
      const matched = parsed.find(
        p => p.namaPaket.toLowerCase().trim() === packageName.toLowerCase().trim()
      );
      if (matched && matched.durationHours && matched.durationHours > 0) {
        return matched.durationHours;
      }
    }
  } catch (e) {
    // Ignore error
  }

  // 3. Built-in defaults (pricelist 2026): Basic 3 jam, Standard 3 jam, Premium 5 jam (long shift)
  const lower = packageName.toLowerCase();
  if (lower.includes('standard')) return 3;
  if (lower.includes('premium')) return 5;
  if (lower.includes('basic')) return 3;
  if (lower.includes('exclusive') || lower.includes('vip')) return 5;

  return fallbackHours;
}

/**
 * Returns Google Calendar Search URL for removing/finding an event
 */
export function getGoogleCalendarSearchUrl(clientName: string, calendarId?: string): string {
  const query = clientName ? `"${clientName}"` : '';
  const baseUrl = `https://calendar.google.com/calendar/r/search?q=${encodeURIComponent(query)}`;
  if (calendarId) {
    return `${baseUrl}&cid=${encodeURIComponent(calendarId)}`;
  }
  return baseUrl;
}

export function getCalendarSettings(): CalendarSettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed.configVersion !== CALENDAR_CONFIG_VERSION) {
        delete parsed.calendarId;
        delete parsed.embedUrl;
        delete parsed.embedCode;
        if (parsed.eventPrefix === '[Istopila]') parsed.eventPrefix = DEFAULT_CALENDAR_SETTINGS.eventPrefix;
        parsed.configVersion = CALENDAR_CONFIG_VERSION;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      }
      return {
        ...DEFAULT_CALENDAR_SETTINGS,
        ...parsed,
        calendarId: parsed.calendarId || DEFAULT_CALENDAR_SETTINGS.calendarId,
        embedUrl: parsed.embedUrl || DEFAULT_CALENDAR_SETTINGS.embedUrl,
        embedCode: parsed.embedCode || DEFAULT_CALENDAR_SETTINGS.embedCode
      };
    }
    // Backward compatibility with previous keys
    const legacyConnected = localStorage.getItem('tanda_sapa_gcal_connected') === 'true';
    const legacyAuto = localStorage.getItem('tanda_sapa_gcal_auto_event') !== 'false';
    const legacyInvoice = localStorage.getItem('tanda_sapa_gcal_include_invoice') === 'true';
    return {
      ...DEFAULT_CALENDAR_SETTINGS,
      connected: legacyConnected || true,
      autoCreateEvent: legacyAuto,
      includeInvoiceDesc: legacyInvoice
    };
  } catch (e) {
    return DEFAULT_CALENDAR_SETTINGS;
  }
}

export function saveCalendarSettings(settings: CalendarSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, configVersion: CALENDAR_CONFIG_VERSION }));
    localStorage.setItem('tanda_sapa_gcal_connected', String(settings.connected));
    localStorage.setItem('tanda_sapa_gcal_auto_event', String(settings.autoCreateEvent));
    localStorage.setItem('tanda_sapa_gcal_include_invoice', String(settings.includeInvoiceDesc));
  } catch (e) {
    console.error('Failed to save calendar settings:', e);
  }
}

/**
 * Normalizes a date string into standard Date objects for start and end
 */
export function parseProjectEventTimes(
  dateStr: string,
  timeStr?: string,
  durationHours = 4
): { startDate: Date; endDate: Date } {
  let start = new Date();

  if (dateStr) {
    // Check if YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
      const parts = dateStr.split('-');
      start = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    } else if (/^\d{2}\/\d{2}\/\d{4}/.test(dateStr)) {
      // DD/MM/YYYY
      const parts = dateStr.split('/');
      start = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
    } else {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) start = d;
    }
  }

  // Parse time
  let hours = 10;
  let minutes = 0;
  if (timeStr) {
    const cleanTime = timeStr.replace('.', ':').trim();
    const timeParts = cleanTime.split(':');
    if (timeParts.length >= 2) {
      const parsedH = parseInt(timeParts[0], 10);
      const parsedM = parseInt(timeParts[1], 10);
      if (!isNaN(parsedH) && parsedH >= 0 && parsedH <= 23) hours = parsedH;
      if (!isNaN(parsedM) && parsedM >= 0 && parsedM <= 59) minutes = parsedM;
    }
  }

  start.setHours(hours, minutes, 0, 0);

  const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
  return { startDate: start, endDate: end };
}

/**
 * Formats a Date object for Google Calendar URL (YYYYMMDDTHHmmss)
 */
function formatForGoogleCal(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  const s = pad(date.getSeconds());
  return `${y}${m}${d}T${h}${min}${s}`;
}

/**
 * Builds formatted text description for the calendar event
 */
export function buildEventDescription(
  project: Project,
  settings: CalendarSettings = getCalendarSettings()
): string {
  const duration = getPackageDurationHours(
    project.packageName,
    undefined,
    settings.defaultDurationHours || 3
  );
  const { startDate, endDate } = parseProjectEventTimes(
    project.eventDate,
    project.startTime,
    duration
  );

  const pad = (n: number) => n.toString().padStart(2, '0');
  const startHours = `${pad(startDate.getHours())}:${pad(startDate.getMinutes())}`;
  const endHours = `${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`;

  const lines: string[] = [
    `📅 JADWAL EVENT DIGITAL GUESTBOOK TANDA SAPA`,
    `----------------------------------------`,
    `👰🤵 Klien: ${project.client || 'Klien Tanda Sapa'}`,
    `📍 Lokasi / Venue: ${project.venue || 'Belum diisi'}`,
    `📆 Tanggal Event: ${formatDate(project.eventDate)} (${startHours} s/d ${endHours} WIB, Durasi: ${duration} Jam)`,
    `📦 Layanan & Paket: ${project.packageName || project.serviceType || 'Standard'} (${project.guestCount || 0} pax)`
  ];

  if (project.weddingOrganizer) {
    lines.push(`🏢 Partner Wedding Organizer: ${project.weddingOrganizer}`);
  }
  if (project.clientSource) {
    lines.push(`🔗 Source of Client: ${project.clientSource}`);
  }

  if (settings.includeContact && project.clientContact) {
    lines.push(`📞 Kontak Klien / WA: ${project.clientContact}`);
  }

  lines.push(
    `----------------------------------------`,
    `👥 TIM PENANGGUNG JAWAB:`,
    `• SPV / Lead PIC: ${project.picTandaSapa || 'Deki'}`,
    `• Backend Support: ${project.picBackend || 'Yoghi'}`
  );

  if (settings.includeCrew && project.picScans && project.picScans.length > 0) {
    lines.push(`• Kru Scanner Bertugas: ${project.picScans.filter(Boolean).join(', ')}`);
  }

  if (settings.includeInvoiceDesc) {
    lines.push(
      `----------------------------------------`,
      `💰 STATUS KEUANGAN & INVOICE:`,
      `• Total Kontrak: ${formatCurrencyIDR(project.totalFinal || project.totalAwal || 0)}`,
      `• DP Diterima: ${formatCurrencyIDR(project.dpAmount || 0)} (${project.dpDate ? formatDate(project.dpDate) : '-'})`,
      `• Sisa Tagihan: ${formatCurrencyIDR(project.sisaTagihanTotal || 0)}`,
      `• Status Deal: ${project.dealStatus || 'Deal'}`,
      `• Status Pembayaran: ${project.paymentStatus || 'Belum Lunas'}`
    );
  }

  if (project.briefingNotes || project.notes) {
    lines.push(
      `----------------------------------------`,
      `📝 CATATAN KHUSUS & BRIEFING:`,
      project.briefingNotes ? `[Briefing] ${project.briefingNotes}` : '',
      project.notes ? `[Internal] ${project.notes}` : ''
    );
  }

  lines.push(
    `----------------------------------------`,
    `⚡ Dibuat otomatis via Tanda Sapa Event Tracker & Management System`,
    `🌐 Akun Pengelola: ${settings.accountEmail}`,
    `🗓️ ID Kalender Tim: ${settings.calendarId}`
  );

  return lines.filter(line => line !== '').join('\n');
}

/**
 * Generates direct Google Calendar URL with pre-filled fields
 */
export function generateGoogleCalendarUrl(
  project: Project,
  customSettings?: Partial<CalendarSettings>
): string {
  const settings: CalendarSettings = {
    ...getCalendarSettings(),
    ...(customSettings || {})
  };

  const duration = getPackageDurationHours(
    project.packageName,
    undefined,
    settings.defaultDurationHours || 3
  );

  const { startDate, endDate } = parseProjectEventTimes(
    project.eventDate,
    project.startTime,
    duration
  );

  const prefix = settings.eventPrefix ? `${settings.eventPrefix.trim()} ` : '';
  const title = `${prefix}${project.client} - ${project.venue || 'Event Venue'}`;
  const dates = `${formatForGoogleCal(startDate)}/${formatForGoogleCal(endDate)}`;
  const details = buildEventDescription(project, settings);
  const location = project.venue || '';

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: dates,
    details: details,
    location: location,
    crm: 'AVAILABLE'
  });

  if (settings.calendarId) {
    params.set('src', settings.calendarId);
    params.set('add', settings.calendarId);
  }

  if (settings.accountEmail) {
    params.set('authuser', settings.accountEmail);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Safely opens Google Calendar event creator in a new tab
 */
export function openGoogleCalendar(
  project: Project,
  customSettings?: Partial<CalendarSettings>
): Window | null {
  const url = generateGoogleCalendarUrl(project, customSettings);
  return window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Opens Google Calendar to search or remove an event corresponding to a deleted/modified project
 */
export function openCalendarForDeletion(
  project: Project,
  customSettings?: Partial<CalendarSettings>
): Window | null {
  const settings: CalendarSettings = {
    ...getCalendarSettings(),
    ...(customSettings || {})
  };
  const searchUrl = getGoogleCalendarSearchUrl(project.client, settings.calendarId);
  return window.open(searchUrl, '_blank', 'noopener,noreferrer');
}

/**
 * Copies Google Calendar URL to clipboard
 */
export async function copyGoogleCalendarUrl(project: Project): Promise<boolean> {
  try {
    const url = generateGoogleCalendarUrl(project);
    await navigator.clipboard.writeText(url);
    return true;
  } catch (err) {
    console.error('Failed to copy calendar URL:', err);
    return false;
  }
}

/**
 * Formats a Date object for standard iCalendar UTC (YYYYMMDDTHHmmssZ)
 */
function formatForICS(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

/**
 * Escapes characters for iCalendar string fields
 */
function escapeIcsText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/**
 * Generates an iCalendar (RFC 5545) VEVENT block for a single project
 */
export function generateIcsEvent(
  project: Project,
  settings: CalendarSettings = getCalendarSettings()
): string {
  const duration = getPackageDurationHours(
    project.packageName,
    undefined,
    settings.defaultDurationHours || 3
  );

  const { startDate, endDate } = parseProjectEventTimes(
    project.eventDate,
    project.startTime,
    duration
  );

  const prefix = settings.eventPrefix ? `${settings.eventPrefix.trim()} ` : '';
  const summary = escapeIcsText(`${prefix}${project.client} - ${project.venue || 'Event Venue'}`);
  const description = escapeIcsText(buildEventDescription(project, settings));
  const location = escapeIcsText(project.venue || '');
  const dtStamp = formatForICS(new Date());
  const dtStart = formatForICS(startDate);
  const dtEnd = formatForICS(endDate);
  const uid = `tandasapa-${project.id || Date.now()}@tandasapa.com`;

  let alarmBlock = '';
  if (settings.enableAlarms) {
    alarmBlock = [
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      `DESCRIPTION:H-1 Briefing Acara: ${summary}`,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-PT2H',
      'ACTION:DISPLAY',
      `DESCRIPTION:Standby Hari-H Kru Tanda Sapa: ${summary}`,
      'END:VALARM'
    ].join('\r\n');
  }

  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${location}`,
    'STATUS:CONFIRMED',
    'TRANSP:OPAQUE',
    alarmBlock ? alarmBlock : null,
    'END:VEVENT'
  ]
    .filter(Boolean)
    .join('\r\n');
}

/**
 * Generates a full .ics iCalendar file string for multiple projects
 */
export function generateIcsCalendar(
  projects: Project[],
  settings: CalendarSettings = getCalendarSettings(),
  calendarTitle = 'Tanda Sapa Event Calendar'
): string {
  const events = projects
    .filter(p => p.eventDate)
    .map(p => generateIcsEvent(p, settings))
    .join('\r\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tanda Sapa//Digital Guestbook Management//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${calendarTitle}`,
    'X-WR-TIMEZONE:Asia/Jakarta',
    events,
    'END:VCALENDAR'
  ].join('\r\n');
}

/**
 * Triggers browser download of a single project's .ics file
 */
export function downloadSingleIcs(project: Project): void {
  const icsContent = generateIcsCalendar([project], getCalendarSettings(), `Tanda Sapa - ${project.client}`);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeClient = (project.client || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeDate = (project.eventDate || 'Date').replace(/[^a-zA-Z0-9_-]/g, '-');
  link.href = url;
  link.setAttribute('download', `TandaSapa_${safeClient}_${safeDate}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Triggers browser download of all projects' events in a single master .ics file
 */
export function downloadAllIcs(
  projects: Project[],
  fileName = 'Jadwal_Event_Tanda_Sapa.ics'
): void {
  const icsContent = generateIcsCalendar(projects, getCalendarSettings(), 'Tanda Sapa Master Event Calendar');
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
