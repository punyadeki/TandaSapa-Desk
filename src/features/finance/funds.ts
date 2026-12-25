import { MonthlyOmzetDistribution, MutationRecord, Project } from '../../types';
import { daysFromToday, isCancelled } from '../../utils/status';

/** Payments for events further away than this stay in escrow */
export const ESCROW_DAYS = 14;

export interface HeldFunds {
  project: Project;
  /** Client money received so far */
  paid: number;
  inEscrow: number;
  /** Days until the event (negative once it has passed) */
  days: number;
  /** Event still ahead and not cancelled — its money is a client deposit, not yet earned */
  upcoming: boolean;
  /** secure: operasional → escrow · release: escrow → operasional */
  action: 'secure' | 'release' | null;
  amount: number;
}

/**
 * Client money per event and what should move between operasional and escrow. Covers upcoming events with
 * payments, plus past or cancelled events that still have money parked in escrow (those only need releasing).
 */
export function heldClientFunds(projects: Project[], mutations: MutationRecord[]): HeldFunds[] {
  return projects
    .filter(p => p.eventDate)
    .map(p => {
      const paid = (p.dpAmount || 0) + (p.pelunasan1Amount || 0) + (p.pelunasanFinalAmount || 0);
      const inEscrow = mutations
        .filter(m => m.projectId === p.id)
        .reduce((s, m) => s + (m.keRekening === 'ESCROW' ? m.nominal : m.dariRekening === 'ESCROW' ? -m.nominal : 0), 0);
      const days = daysFromToday(p.eventDate) ?? 0;
      const upcoming = days >= 0 && !isCancelled(p);
      const action: HeldFunds['action'] =
        upcoming && days > ESCROW_DAYS && paid > inEscrow ? 'secure' : (!upcoming || days <= ESCROW_DAYS) && inEscrow > 0 ? 'release' : null;
      return { project: p, paid, inEscrow, days, upcoming, action, amount: action === 'secure' ? paid - inEscrow : inEscrow };
    })
    .filter(x => (x.upcoming && x.paid > 0) || x.inEscrow > 0)
    .sort((a, b) => a.days - b.days);
}

/** Year-to-date 30/20 transfers still owed: the target from cash received minus what was actually moved */
export function allocationShortfall(months: MonthlyOmzetDistribution[], uptoMonthIndex: number): { gaji: number; laba: number } {
  const ytd = months.slice(0, uptoMonthIndex + 1);
  const sum = (k: keyof MonthlyOmzetDistribution) => ytd.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  return {
    gaji: Math.max(0, sum('targetGajiFounder30') - sum('gajiFounderAktual')),
    laba: Math.max(0, sum('targetLabaDitahan20') - sum('labaDitahanAktual'))
  };
}
