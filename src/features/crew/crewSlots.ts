import { IndividualCrewPayment, PaidByPerson, Project } from '../../types';
import { projectRates } from '../../utils/hpp';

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

/**
 * Who is paid what for one event. Same rates and quantities as the HPP lines, so the honor paid always equals
 * the cost that was budgeted.
 */
export function getCrewSlots(project: Project): CrewSlot[] {
  const r = projectRates(project);
  const onSite = project.serviceType !== 'RSVP Saja';
  const payments = project.crewPayments || {};
  const legacyAllPaid = project.crewPayrollStatus === 'Paid' && Object.keys(payments).length === 0;
  const named = (name: string | undefined, fallback: string) => (name && name !== '-' ? name : fallback);

  const slots: Omit<CrewSlot, 'paid' | 'payment'>[] = [];
  const add = (id: string, role: string, person: string, baseFee: number, overtimeFee = 0) => {
    if (baseFee + overtimeFee > 0) slots.push({ id, role, person, baseFee, overtimeFee, total: baseFee + overtimeFee });
  };
  if (onSite) add('spv', 'SPV', named(project.picTandaSapa, 'Deki'), r.spvBaseFee, (project.overtimeSpvHours || 0) * r.spvOtRate);
  add('backend', 'Backend · data & QR', named(project.picBackend, 'Yoghi'), r.backendFee ?? 0);
  if (onSite) {
    if (project.picTeknisi && project.picTeknisi !== '-') add('teknisi', 'Teknisi', project.picTeknisi, r.teknisiFee);
    const devices = (r.operatorCount ?? 1) + (project.extraDeviceQty || 0);
    // Operator overtime is entered in device-hours, so it is spread over the devices
    const ot = ((project.overtimeOperatorHours || 0) * r.crewOtRate) / devices;
    for (let i = 0; i < devices; i++) add(`crew-${i}`, `Operator device ${i + 1}`, named(project.picScans?.[i], 'Belum ditentukan'), r.crewBaseFee, ot);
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
