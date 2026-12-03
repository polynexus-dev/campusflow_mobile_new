export interface Payslip {
  id: number;
  month: number;
  year: number;
  total_working_days: number;
  present_days: number;
  leave_days: number;
  absent_days: number;
  gross_salary: string;
  total_deductions: string;
  pf_deduction: string;
  esi_deduction: string;
  tds_deduction: string;
  absence_deduction: string;
  net_payable: string;
  status: string;
  generated_on: string;
}
