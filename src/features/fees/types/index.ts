export interface FeeCategory {
  id: number;
  name: string;
  description?: string;
  created_at?: string;
}

export interface FeeCategoryPayload {
  name: string;
  description?: string;
}

export interface FeeDiscountItem {
  type: string;
  amount: number;
}

export interface FeeStructureItem {
  id?: number;
  category: number;
  category_name?: string;
  amount: string | number;
}

export interface FeeStructure {
  id: number;
  name: string;
  department?: number | null;
  program?: number | null;
  batch?: number | null;
  semester_number?: number | null;
  academic_year_ref?: number | null;
  caste_category?: string | null;
  admission_type?: string | null;
  discount?: FeeDiscountItem[];
  total_amount?: string | number;
  items?: FeeStructureItem[];
  created_at?: string;
}

export interface FeeStructurePayload {
  name: string;
  department?: number | null;
  program?: number | null;
  batch?: number | null;
  semester_number?: number | null;
  academic_year_ref?: number | null;
  caste_category?: string | null;
  admission_type?: string | null;
  discount?: FeeDiscountItem[];
  items: FeeStructureItem[];
}

export interface FeeInvoice {
  id: number;
  invoice_number: string;
  student?: number;
  student_name?: string;
  fee_structure?: number | null;
  due_date: string;
  total_amount: string;
  discount_amount: string;
  paid_amount: string;
  remaining_balance: string;
  status: "unpaid" | "partially_paid" | "paid";
  remarks?: string;
  items?: FeeStructureItem[];
  created_at: string;
}

export interface FeeInvoiceFilters {
  q?: string;
  date_from?: string;
  date_to?: string;
  status?: string;
  student?: number;
}

export interface CreateFeeInvoicePayload {
  student: number;
  fee_structure?: number;
  due_date: string;
  total_amount?: string | number;
  discount_amount?: string | number;
  items?: FeeStructureItem[];
}

export interface BulkGenerateInvoicesPayload {
  fee_structure_id: number;
  due_date: string;
  department_id?: number;
  program_id?: number;
  batch_id?: number;
  semester_number?: number;
  force?: boolean;
}

export type FeePaymentMethod =
  | "cash"
  | "upi"
  | "card"
  | "net_banking"
  | "cheque"
  | "dd"
  | string;

export interface InvoicePayPayload {
  amount_paid: string | number;
  payment_method: FeePaymentMethod;
  transaction_reference?: string;
  remarks?: string;
}

export interface FeePaymentReceipt {
  id: number;
  receipt_number: string;
  amount_paid: string;
  payment_method: string;
  payment_date: string;
  transaction_reference: string;
  remarks: string;
  invoice_number: string;
}

export interface FeePaymentFilters {
  q?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

export interface FeeStudentSummary {
  id: number;
  user_id?: number;
  username?: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  roll_number?: string;
  department?: string;
  program?: string;
  semester?: number | string;
  total_dues?: string | number;
}

export interface FeeStudentDuesResponse {
  student?: FeeStudentSummary;
  invoices: FeeInvoice[];
  total_due?: string | number;
}

export interface CollectDuesPayload {
  student_user_id: number;
  category: string;
  amount: string | number;
  payment_method: FeePaymentMethod;
  book_issue_id?: number;
  transaction_reference?: string;
  remarks?: string;
}

export interface FeeCounter {
  id: number;
  name: string;
  code?: string;
  location?: string;
  is_active?: boolean;
}

export interface FeesDashboardKPIs {
  total_billed: string | number;
  total_collected: string | number;
  pending_dues: string | number;
  collection_rate?: number;
  invoices_count?: number;
  paid_count?: number;
  unpaid_count?: number;
}

export interface ParentChildFeesResponse {
  student?: FeeStudentSummary;
  invoices: FeeInvoice[];
  total_due?: string | number;
}

export interface PaymentOrder {
  transaction_id: number;
  gateway: string;
  key_id: string | null;
  order_id: string;
  amount: string;
  convenience_fee_amount: string;
  total_amount: string;
  currency: string;
}

export interface PaymentVerifyResult {
  message: string;
  status: string;
  remaining_balance: string;
}

export interface ScholarshipRecord {
  id: number;
  student?: number;
  student_name?: string;
  scheme?: number;
  scheme_name: string;
  financial_year?: number;
  financial_year_label?: string;
  application_reference?: string;
  sanctioned_amount?: string | number | null;
  disbursed_amount?: string | number | null;
  disbursed_date?: string | null;
  applied_fee_waiver_amount?: string | number | null;
  reconciliation_gap?: string | number | null;
  status: "applied" | "sanctioned" | "disbursed" | "rejected" | string;
  remarks?: string;
  created_at?: string;
}
