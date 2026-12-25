import { IndividualCrewPayment, MasterCrewRate, MasterPaket, PaidByPerson, Project } from '../../types';
import { PRICELIST_2026 } from '../../data/pricelist';

export interface CrewSlot {
  id: string; // 'spv' | 'backend' | 'teknisi' | 'crew-0' …
  role: string;
  person: string;
  baseFee: number;
  overtimeFee: number;
  total: number;
  payment?: IndividualCrewPayment;
  paid: boolean;
}

const rateOf = (rates: MasterCrewRate[], id: string, fallback: number) => rates.find(r => r.id === id)?.feePerEvent ?? fallback;
const otRateOf = (rates: MasterCrewRate[], id: string, fallback: number) => rates.find(r => r.id === id)?.feeOvertimePerJam ?? fallback;

/**
 * Who is paid what for one event. Fees come from the same package costing as the HPP
 * (locked projects use their snapshot), so the honor paid equals the cost that was budgeted.
 */
export function getCrewSlots(project: Project, paketList: MasterPaket[], crewRates: MasterCrewRate[]): CrewSlot[] {
  const paket = paketList.find(p => p.namaPaket?.toLowerCase().trim() === (project.packageName || '').toLowerCase().trim());
  const snap = project.hppSnapshot?.isLocked ? project.hppSnapshot : undefined;
  const isBasic = project.packageName === 'Basic';
  const isRsvpOnly = project.serviceType === 'RSVP Saja';
  const payments = project.crewPayments || {};
  const legacyAllPaid = project.crewPayrollStatus === 'Paid' && Object.keys(payments).length === 0;

  const spvRateId = paket?.recipe?.spvRateId || 'cr1';
  const spvFee = isBasic || isRsvpOnly ? 0 : snap?.snapshotRates.spvBaseFee ?? paket?.hppGajiSpv ?? rateOf(crewRates, spvRateId, 200_000);
  const backendFee = snap ? snap.breakdown.find(b => b.label.startsWith('Gaji Backend'))?.amount ?? 0 : paket?.hppBackend ?? rateOf(crewRates, 'cr3', 100_000);
  const operatorFee = isRsvpOnly ? 0 : snap?.snapshotRates.crewBaseFee ?? paket?.hppGajiCrew ?? rateOf(crewRates, isBasic ? 'cr5' : 'cr4', 200_000);
  const teknisi = project.picTeknisi && project.picTeknisi !== '-' ? project.picTeknisi : null;

  const slots: Omit<CrewSlot, 'paid' | 'payment'>[] = [];
  if (spvFee > 0) {
    const ot = (project.overtimeSpvHours || 0) * otRateOf(crewRates, spvRateId, 100_000);
    slots.push({ id: 'spv', role: 'SPV', person: project.picTandaSapa || 'Deki', baseFee: spvFee, overtimeFee: ot, total: spvFee + ot });
  }
  if (backendFee > 0) {
    slots.push({ id: 'backend', role: 'Backend · data & QR', person: project.picBackend && project.picBackend !== '-' ? project.picBackend : 'Yoghi', baseFee: backendFee, overtimeFee: 0, total: backendFee });
  }
  if (teknisi) {
    const fee = snap?.snapshotRates.teknisiFee ?? rateOf(crewRates, 'cr6', 200_000);
    slots.push({ id: 'teknisi', role: 'Teknisi', person: teknisi, baseFee: fee, overtimeFee: 0, total: fee });
  }
  if (operatorFee > 0) {
    const devices = Math.max(1, paket?.recipe?.operatorCount ?? 1) + (project.extraDeviceQty || 0);
    // Operator overtime is billed per device-hour; the crew share is the operator OT rate × those hours
    const otTotal = (project.overtimeOperatorHours || 0) * otRateOf(crewRates, 'cr4', PRICELIST_2026.overtimeOperatorPerHourPerDevice / 2);
    for (let i = 0; i < devices; i++) {
      const name = project.picScans?.[i];
      const ot = otTotal / devices;
      slots.push({
        id: `crew-${i}`,
        role: `Operator device ${i + 1}`,
        person: name && name !== '-' ? name : 'Belum ditentukan',
        baseFee: operatorFee,
        overtimeFee: ot,
        total: operatorFee + ot
      });
    }
  }

  return slots.map(s => {
    const payment = payments[s.id];
    return { ...s, payment, paid: payment ? payment.status === 'Paid' : legacyAllPaid };
  });
}

export function recordPayments(
  project: Project,
  slots: CrewSlot[],
  slotIds: string[],
  info: { date: string; paidBy: PaidByPerson; reference?: string; proof?: string; notes?: string }
): Pick<Project, 'crewPayments' | 'crewPayrollStatus' | 'crewPayrollPaidDate' | 'crewPayrollPaidBy'> {
  const payments: Record<string, IndividualCrewPayment> = { ...(project.crewPayments || {}) };
  // Materialise slots that were implicitly paid under the old all-or-nothing flag
  slots.forEach(s => {
    if (s.paid && !payments[s.id]) payments[s.id] = { id: s.id, roleName: s.role, personName: s.person, amount: s.total, status: 'Paid', paidDate: project.crewPayrollPaidDate };
  });
  slotIds.forEach(id => {
    const s = slots.find(x => x.id === id);
    if (!s) return;
    payments[id] = {
      id,
      roleName: s.role,
      personName: s.person,
      amount: s.total,
      status: 'Paid',
      paidDate: info.date,
      paidBy: info.paidBy,
      proof: info.proof || info.reference,
      notes: info.notes
    };
  });
  const allPaid = slots.every(s => payments[s.id]?.status === 'Paid');
  return { crewPayments: payments, crewPayrollStatus: allPaid ? 'Paid' : 'Unpaid', crewPayrollPaidDate: info.date, crewPayrollPaidBy: info.paidBy };
}

export function cancelPayment(project: Project, slots: CrewSlot[], slotId: string): Pick<Project, 'crewPayments' | 'crewPayrollStatus'> {
  const payments: Record<string, IndividualCrewPayment> = {};
  slots.forEach(s => {
    if (s.id === slotId) return;
    const p = project.crewPayments?.[s.id];
    if (p) payments[s.id] = p;
    else if (s.paid) payments[s.id] = { id: s.id, roleName: s.role, personName: s.person, amount: s.total, status: 'Paid', paidDate: project.crewPayrollPaidDate };
  });
  return { crewPayments: payments, crewPayrollStatus: 'Unpaid' };
}

/** Links a logged expense to the crew slot it paid, so a payment can be undone cleanly */
export const honorSourceId = (projectId: string, slotId: string) => `honor:${projectId}:${slotId}`;
