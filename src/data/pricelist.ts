/**
 * Official Tandasapa price list 2026 (Soft Opening, versi B), as published in the client-facing PDF.
 * Defaults for new projects and fallback rates read from here; the editable source of truth
 * at runtime is Master Data (Firestore `master_data`), which was aligned to these values.
 */
export const PRICELIST_2026 = {
  packages: {
    Basic: { price: 1_500_000, quota: 50, hours: 3 },
    Standard: { price: 2_800_000, quota: 200, hours: 3 },
    Premium: { price: 5_000_000, quota: 400, hours: 5 }
  },
  quotaBlockPax: 50,
  quotaBlockStandard: 150_000,
  quotaBlockPremium: 230_000,
  upgradeRsvp: 500_000,
  extraDevicePerUnit: 1_000_000,
  /** One check-in device serves at most this many guests; above it an extra device is mandatory */
  maxGuestsPerDevice: 300,
  overtimeSpvPerHour: 150_000,
  overtimeOperatorPerHourPerDevice: 100_000,
  manualCallPerGuest: 3_000,
  rsvpStandaloneWaPerGuest: 10_000,
  rsvpStandaloneWebPerGuest: 8_000,
  rsvpStandaloneMinGuests: 75
} as const;

/**
 * Rata-rata pesan WhatsApp berbayar per tamu, sudah termasuk balasan (respons 85%) dan cadangan 5%.
 * Tarif per pesannya diisi di Master Paket → Biaya WA / pesan.
 */
export const PESAN_WA = { tanpa: 0, undangan: 1.26, rsvpWebsite: 2.63, rsvpWhatsapp: 4.98, rsvpMandiri: 5.71 } as const;
export type LayananWa = keyof typeof PESAN_WA;
