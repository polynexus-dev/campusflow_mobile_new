import httpClient from "@services/api/httpClient";
import type { Payslip } from "../types";

export const payrollApi = {
  // Always the caller's own payslips — `mine` stops the backend returning
  // every employee's payslip when the caller is a College Admin.
  getPayslips: async (params?: { year?: number }): Promise<Payslip[]> => {
    const response = await httpClient.get("/payroll/payslips/", { params: { ...params, mine: 1 } });
    return response.data;
  },

  /** Only the signed-in employee's own payslips, even for admins (?mine=1). */
  getMyPayslips: async (): Promise<Payslip[]> => {
    const response = await httpClient.get("/payroll/payslips/", { params: { mine: 1 } });
    return response.data;
  },

  getSalaryStructure: async (userId: number | string) => {
    const response = await httpClient.get(`/payroll/structures/${userId}/`);
    return response.data;
  },
};
