"use client";

import type { EmployeeDto, PunchLocation, PunchNetwork, PunchRule, PunchRuleDto } from "@nodedr-restaurant/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type EmpPayType = "MONTHLY" | "DAILY" | "HOURLY";
export type EmpDayKind = "PAID_LEAVE" | "UNPAID_LEAVE" | "HOLIDAY" | "ABSENT";
export type EmpLedgerType = "ADVANCE" | "RECOVERY" | "BONUS" | "DUE" | "FINE" | "OTHER_EARNING" | "OTHER_DEDUCTION";
export type PayRunStatus = "DRAFT" | "FINALIZED" | "PAID";

export interface PayComponent {
  name: string;
  kind: "EARNING" | "DEDUCTION";
  amount?: number;
  percent?: number;
}

export interface Punch {
  id: string;
  employeeId: string;
  inAt: string;
  outAt: string | null;
  source: "SELF" | "PIN" | "MANUAL";
  note: string | null;
  date?: string;
}

/** Prisma decimals arrive as strings. */
type Dec = string | number;

export interface Employee {
  id: string;
  name: string;
  code: string | null;
  phone: string | null;
  designation: string | null;
  joinedOn: string | null;
  leftOn: string | null;
  isActive: boolean;
  userId: string | null;
  user: { id: string; name: string; email: string } | null;
  hasPin: boolean;
  payType: EmpPayType;
  rate: Dec;
  monthDays: number;
  weeklyOffs: number[];
  deductAbsent: boolean;
  shiftHours: Dec;
  overtimeRate: Dec;
  pfEnabled: boolean;
  pfPercent: Dec;
  pfEmployerPercent: Dec;
  pfWageCap: Dec;
  esiEnabled: boolean;
  esiPercent: Dec;
  esiEmployerPercent: Dec;
  tdsPercent: Dec;
  professionalTax: Dec;
  insurance: Dec;
  components: PayComponent[];
  bankName: string | null;
  bankAccount: string | null;
  ifsc: string | null;
  upiId: string | null;
  pan: string | null;
  uan: string | null;
  notes: string | null;
  openPunch?: Punch | null;
  advanceDue: number;
}

export interface LedgerItem {
  id: string;
  date: string;
  type: EmpLedgerType;
  amount: number;
  installment: number | null;
  note: string | null;
  runId: string | null;
  refId: string | null;
  run: { id: string; name: string } | null;
  outstanding?: number;
}

export interface EmployeeDetail extends Employee {
  ledger: { items: LedgerItem[]; advanceDue: number };
  payslips: {
    lineId: string;
    run: { id: string; name: string; periodStart: string; periodEnd: string; status: PayRunStatus };
    gross: number;
    deductions: number;
    net: number;
  }[];
}

export interface PayItem {
  code: string;
  label: string;
  amount: number;
  note?: string;
  ledgerId?: string;
}

export interface PayAdjustment {
  label: string;
  kind: "EARNING" | "DEDUCTION";
  amount: number;
}

export interface PayLine {
  id: string;
  employeeId: string;
  employee: {
    id: string;
    name: string;
    code: string | null;
    designation: string | null;
    bankAccount: string | null;
    ifsc: string | null;
    upiId: string | null;
  };
  payType: EmpPayType;
  rate: Dec;
  periodDays: number;
  payableDays: Dec;
  presentDays: number;
  hours: Dec;
  overtimeHours: Dec;
  gross: Dec;
  deductions: Dec;
  net: Dec;
  employerCost: Dec;
  earnings: PayItem[];
  deductionItems: PayItem[];
  employer: PayItem[];
  attendance: {
    present: number;
    paidLeave: number;
    unpaidLeave: number;
    holiday: number;
    absent: number;
    noPunch: number;
    weeklyOff: number;
    notEmployed: number;
  };
  adjustments: PayAdjustment[];
  warnings: string[];
}

export interface PayRun {
  id: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  status: PayRunStatus;
  totalGross: Dec;
  totalDeductions: Dec;
  totalNet: Dec;
  totalEmployerCost: Dec;
  roundNet: boolean;
  note: string | null;
  createdAt: string;
  finalizedAt: string | null;
  paidAt: string | null;
  paidVia: string | null;
  _count?: { lines: number };
}
export interface PayRunDetail extends PayRun {
  lines: PayLine[];
}

export interface Payslip extends PayLine {
  run: PayRun;
  employee: Employee & { pinHash?: never };
  advanceDueAfter: number;
  branch: {
    name: string;
    address: string | null;
    phone: string | null;
    gstNumber: string | null;
    restaurantName: string;
    logoUrl: string | null;
  };
}

export interface AttendanceData {
  employees: { id: string; name: string; designation: string | null; weeklyOffs: number[]; shiftHours: Dec }[];
  punches: Punch[];
  days: { id: string; employeeId: string; date: string; kind: EmpDayKind; note: string | null }[];
}

export interface PunchResult {
  action: "IN" | "OUT";
  punch: Punch;
  employee: { id: string; name: string; designation: string | null };
  forgotten: Punch | null;
}

export interface MyPunch {
  employee: { id: string; name: string; designation: string | null } | null;
  open: Punch | null;
  today: Punch[];
  /** Where punching is allowed; RADIUS needs the device's location. */
  rule?: { rule: PunchRule; needsLocation: boolean };
}

export interface PunchRuleView {
  rule: PunchRule;
  lat: number | null;
  lng: number | null;
  radiusM: number;
  networks: PunchNetwork[];
  /** The internet address this device is on right now. */
  yourIp: string | null;
  restaurantLat: number | null;
  restaurantLng: number | null;
}

export function usePunchRule(branchId: string | null, enabled = true) {
  return useQuery({
    queryKey: [KEY, "punch-rule", branchId],
    queryFn: () => api.get<PunchRuleView>(`/payroll/punch-rule?${q(branchId)}`),
    enabled: !!branchId && enabled,
  });
}

const q = (b: string | null) => `branchId=${b}`;
const KEY = "payroll";

export function useMyPunch(branchId: string | null) {
  return useQuery({
    queryKey: [KEY, "me", branchId],
    queryFn: () => api.get<MyPunch>(`/payroll/punch/me?${q(branchId)}`),
    enabled: !!branchId,
  });
}

export function useEmployees(branchId: string | null, all = false, enabled = true) {
  return useQuery({
    queryKey: [KEY, "employees", branchId, all],
    queryFn: () => api.get<Employee[]>(`/payroll/employees?${q(branchId)}${all ? "&all=1" : ""}`),
    enabled: !!branchId && enabled,
  });
}

export function useEmployee(branchId: string | null, id: string | null) {
  return useQuery({
    queryKey: [KEY, "employee", branchId, id],
    queryFn: () => api.get<EmployeeDetail>(`/payroll/employees/${id}?${q(branchId)}`),
    enabled: !!branchId && !!id,
  });
}

export function useLinkableUsers(branchId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: [KEY, "linkable", branchId],
    queryFn: () => api.get<{ id: string; name: string; email: string }[]>(`/payroll/employees/linkable-users?${q(branchId)}`),
    enabled: !!branchId && enabled,
  });
}

export function useAttendance(branchId: string | null, from: string, to: string) {
  return useQuery({
    queryKey: [KEY, "attendance", branchId, from, to],
    queryFn: () => api.get<AttendanceData>(`/payroll/attendance?${q(branchId)}&from=${from}&to=${to}`),
    enabled: !!branchId,
  });
}

export function usePayRuns(branchId: string | null) {
  return useQuery({
    queryKey: [KEY, "runs", branchId],
    queryFn: () => api.get<PayRun[]>(`/payroll/runs?${q(branchId)}`),
    enabled: !!branchId,
  });
}

export function usePayRun(branchId: string | null, id: string | null) {
  return useQuery({
    queryKey: [KEY, "run", branchId, id],
    queryFn: () => api.get<PayRunDetail>(`/payroll/runs/${id}?${q(branchId)}`),
    enabled: !!branchId && !!id,
  });
}

export function usePayslip(branchId: string | null, lineId: string | null) {
  return useQuery({
    queryKey: [KEY, "payslip", branchId, lineId],
    queryFn: () => api.get<Payslip>(`/payroll/payslips/${lineId}?${q(branchId)}`),
    enabled: !!branchId && !!lineId,
  });
}

export function usePayrollActions(branchId: string | null) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: [KEY] });
  const m = <A, R = unknown>(fn: (a: A) => Promise<R>) => ({ mutationFn: fn, onSuccess: done });
  return {
    punchSelf: useMutation(m((location?: PunchLocation) => api.post<PunchResult>(`/payroll/punch/me?${q(branchId)}`, { location }))),
    punchPin: useMutation(m((v: { pin: string; location?: PunchLocation }) => api.post<PunchResult>(`/payroll/punch/pin?${q(branchId)}`, v))),
    savePunchRule: useMutation(m((dto: PunchRuleDto) => api.put<PunchRuleView>(`/payroll/punch-rule?${q(branchId)}`, dto))),
    saveEmployee: useMutation(
      m(({ id, dto }: { id?: string; dto: EmployeeDto }) =>
        id ? api.put<EmployeeDetail>(`/payroll/employees/${id}?${q(branchId)}`, dto) : api.post<EmployeeDetail>(`/payroll/employees?${q(branchId)}`, dto),
      ),
    ),
    deleteEmployee: useMutation(m((id: string) => api.delete<{ deactivated: boolean }>(`/payroll/employees/${id}?${q(branchId)}`))),
    addPunch: useMutation(
      m((dto: { employeeId: string; inAt: string; outAt?: string | null; note?: string | null }) => api.post(`/payroll/punches?${q(branchId)}`, dto)),
    ),
    editPunch: useMutation(
      m(({ id, ...dto }: { id: string; employeeId: string; inAt: string; outAt?: string | null; note?: string | null }) =>
        api.put(`/payroll/punches/${id}?${q(branchId)}`, dto),
      ),
    ),
    deletePunch: useMutation(m((id: string) => api.delete(`/payroll/punches/${id}?${q(branchId)}`))),
    setDay: useMutation(
      m((dto: { employeeId: string; date: string; kind: EmpDayKind | null; note?: string | null }) => api.put(`/payroll/days?${q(branchId)}`, dto)),
    ),
    addLedger: useMutation(
      m((dto: { employeeId: string; date: string; type: Exclude<EmpLedgerType, "RECOVERY">; amount: number; installment?: number | null; note?: string | null }) =>
        api.post(`/payroll/ledger?${q(branchId)}`, dto),
      ),
    ),
    deleteLedger: useMutation(m((id: string) => api.delete(`/payroll/ledger/${id}?${q(branchId)}`))),
    createRun: useMutation(
      m((dto: { name?: string; periodStart: string; periodEnd: string; employeeIds?: string[]; roundNet: boolean; note?: string }) =>
        api.post<PayRunDetail>(`/payroll/runs?${q(branchId)}`, dto),
      ),
    ),
    recalculate: useMutation(m((id: string) => api.post<PayRunDetail>(`/payroll/runs/${id}/recalculate?${q(branchId)}`))),
    setAdjustments: useMutation(
      m(({ runId, lineId, adjustments }: { runId: string; lineId: string; adjustments: PayAdjustment[] }) =>
        api.put<PayRunDetail>(`/payroll/runs/${runId}/lines/${lineId}/adjustments?${q(branchId)}`, { adjustments }),
      ),
    ),
    removeLine: useMutation(m(({ runId, lineId }: { runId: string; lineId: string }) => api.delete(`/payroll/runs/${runId}/lines/${lineId}?${q(branchId)}`))),
    finalize: useMutation(m((id: string) => api.post<PayRunDetail>(`/payroll/runs/${id}/finalize?${q(branchId)}`))),
    reopen: useMutation(m((id: string) => api.post<PayRunDetail>(`/payroll/runs/${id}/reopen?${q(branchId)}`))),
    markPaid: useMutation(m(({ id, paidVia, paidOn }: { id: string; paidVia?: string; paidOn?: string }) => api.post(`/payroll/runs/${id}/paid?${q(branchId)}`, { paidVia, paidOn }))),
    deleteRun: useMutation(m((id: string) => api.delete(`/payroll/runs/${id}?${q(branchId)}`))),
  };
}
