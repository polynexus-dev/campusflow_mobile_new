import httpClient from "@services/api/httpClient";
import type {
  BulkGenerateInvoicesPayload,
  CollectDuesPayload,
  CreateFeeInvoicePayload,
  FeeCategory,
  FeeCategoryPayload,
  FeeCounter,
  FeeInvoice,
  FeeInvoiceFilters,
  FeePaymentFilters,
  FeePaymentReceipt,
  FeesDashboardKPIs,
  FeeStructure,
  FeeStructurePayload,
  FeeStudentDuesResponse,
  FeeStudentSummary,
  InvoicePayPayload,
  ParentChildFeesResponse,
  PaymentOrder,
  PaymentVerifyResult,
  ScholarshipRecord,
} from "../types";

const unwrapList = <T>(data: any): T[] =>
  Array.isArray(data) ? data : data?.results || data?.value || [];

export const feeApi = {
  // 1-2. Fee Categories
  getCategories: async (): Promise<FeeCategory[]> => {
    const res = await httpClient.get("api/fees/categories/");
    return unwrapList<FeeCategory>(res.data);
  },

  createCategory: async (payload: FeeCategoryPayload): Promise<FeeCategory> => {
    const res = await httpClient.post("api/fees/categories/", payload);
    return res.data;
  },

  getCategory: async (id: number): Promise<FeeCategory> => {
    const res = await httpClient.get(`api/fees/categories/${id}/`);
    return res.data;
  },

  updateCategory: async (
    id: number,
    payload: Partial<FeeCategoryPayload>
  ): Promise<FeeCategory> => {
    const res = await httpClient.put(`api/fees/categories/${id}/`, payload);
    return res.data;
  },

  deleteCategory: async (id: number): Promise<void> => {
    await httpClient.delete(`api/fees/categories/${id}/`);
  },

  // 3-4. Fee Structures
  getStructures: async (): Promise<FeeStructure[]> => {
    const res = await httpClient.get("api/fees/structures/");
    return unwrapList<FeeStructure>(res.data);
  },

  createStructure: async (payload: FeeStructurePayload): Promise<FeeStructure> => {
    const res = await httpClient.post("api/fees/structures/", payload);
    return res.data;
  },

  getStructure: async (id: number): Promise<FeeStructure> => {
    const res = await httpClient.get(`api/fees/structures/${id}/`);
    return res.data;
  },

  updateStructure: async (
    id: number,
    payload: Partial<FeeStructurePayload>
  ): Promise<FeeStructure> => {
    const res = await httpClient.put(`api/fees/structures/${id}/`, payload);
    return res.data;
  },

  deleteStructure: async (id: number): Promise<void> => {
    await httpClient.delete(`api/fees/structures/${id}/`);
  },

  // 5-8. Invoices & Payments
  getInvoices: async (params?: FeeInvoiceFilters): Promise<FeeInvoice[]> => {
    const res = await httpClient.get("api/fees/invoices/", { params });
    return unwrapList<FeeInvoice>(res.data);
  },

  createInvoice: async (payload: CreateFeeInvoicePayload): Promise<FeeInvoice> => {
    const res = await httpClient.post("api/fees/invoices/", payload);
    return res.data;
  },

  getInvoice: async (id: number): Promise<FeeInvoice> => {
    const res = await httpClient.get(`api/fees/invoices/${id}/`);
    return res.data;
  },

  updateInvoice: async (
    id: number,
    payload: Partial<CreateFeeInvoicePayload>
  ): Promise<FeeInvoice> => {
    const res = await httpClient.put(`api/fees/invoices/${id}/`, payload);
    return res.data;
  },

  deleteInvoice: async (id: number): Promise<void> => {
    await httpClient.delete(`api/fees/invoices/${id}/`);
  },

  bulkGenerateInvoices: async (payload: BulkGenerateInvoicesPayload): Promise<any> => {
    const res = await httpClient.post("api/fees/invoices/bulk-generate/", payload);
    return res.data;
  },

  payInvoice: async (invoiceId: number, payload: InvoicePayPayload): Promise<any> => {
    const res = await httpClient.post(`api/fees/invoices/${invoiceId}/pay/`, payload);
    return res.data;
  },

  // 9. Payment Transactions
  getPayments: async (filters?: FeePaymentFilters): Promise<FeePaymentReceipt[]> => {
    const res = await httpClient.get("api/fees/payments/", { params: filters });
    return unwrapList<FeePaymentReceipt>(res.data);
  },

  // 10-14. Fee Counter, Student Dues & Dashboard KPIs
  searchFeeStudents: async (search?: string): Promise<FeeStudentSummary[]> => {
    const res = await httpClient.get("api/fees/students/", {
      params: search ? { search } : undefined,
    });
    return unwrapList<FeeStudentSummary>(res.data);
  },

  getStudentDues: async (userId: number): Promise<FeeStudentDuesResponse> => {
    const res = await httpClient.get(`api/fees/students/${userId}/dues/`);
    const data = res.data;
    if (Array.isArray(data)) {
      return { invoices: data };
    }
    return {
      student: data?.student,
      invoices: unwrapList<FeeInvoice>(data?.invoices ?? data),
      total_due: data?.total_due,
    };
  },

  collectDues: async (payload: CollectDuesPayload): Promise<any> => {
    const res = await httpClient.post("api/fees/collect-dues/", payload);
    return res.data;
  },

  getCounters: async (): Promise<FeeCounter[]> => {
    const res = await httpClient.get("api/fees/counters/");
    return unwrapList<FeeCounter>(res.data);
  },

  getDashboardKPIs: async (): Promise<FeesDashboardKPIs> => {
    const res = await httpClient.get("api/fees/dashboard/");
    return res.data;
  },

  // 15. Parent / Guardian Child Fees
  getParentChildFees: async (studentId: number | string): Promise<ParentChildFeesResponse> => {
    const res = await httpClient.get(`api/parent/children/${studentId}/fees/`);
    const data = res.data;
    return {
      student: data?.student,
      invoices: unwrapList<FeeInvoice>(data?.invoices ?? data),
      total_due: data?.total_due,
    };
  },

  // 16. Scholarship Records
  getScholarships: async (): Promise<ScholarshipRecord[]> => {
    const res = await httpClient.get("api/scholarship-records/");
    return unwrapList<ScholarshipRecord>(res.data);
  },

  // Razorpay Online Checkout Helpers
  createOrder: async (invoiceId: number): Promise<PaymentOrder> => {
    const res = await httpClient.post("api/payments/orders/", { invoice_id: invoiceId });
    return res.data;
  },

  verifyPayment: async (payload: {
    transaction_id: number;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<PaymentVerifyResult> => {
    const res = await httpClient.post("api/payments/verify/", payload);
    return res.data;
  },
};
