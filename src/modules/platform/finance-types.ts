export type FinanceRange = "30" | "fy" | "q3" | "90" | "365";
export type FinanceBasis = "ACCRUAL" | "CASH";
export type FinanceEntryType = "INCOME" | "EXPENSE" | "TAX";
export type FinanceEntryFilter = "ALL" | FinanceEntryType;

export const FINANCE_COST_CENTERS = [
  "SaaS Revenue",
  "Payroll & HR",
  "Cloud & Infra",
  "Sales & Marketing",
  "G&A & Tax",
] as const;

export type FinanceCostCenter = (typeof FINANCE_COST_CENTERS)[number];

export interface FinanceAnalyticsFilters {
  range: FinanceRange;
  basis: FinanceBasis;
  costCenter: string; // "ALL" or cost center
  account: string; // "ALL" or account label
  type: FinanceEntryFilter;
  q: string;
}

export interface FinanceMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  incomePaise: number;
  expensePaise: number;
  taxPaise: number;
  netProfitPaise: number;
  cashInPaise: number;
  cashOutPaise: number;
}

export interface FinanceCostCenterRow {
  costCenter: string;
  amountPaise: number;
  sharePct: number;
}

export interface FinanceAccountFlowRow {
  account: string;
  inflowPaise: number;
  outflowPaise: number;
  netPaise: number;
  entryCount: number;
}

export interface FinanceLedgerEntry {
  id: string;
  voucherCode: string;
  party: string;
  costCenter: string;
  account: string;
  entryType: FinanceEntryType;
  amountPaise: number; // positive magnitude
  signedAmountPaise: number; // + for INCOME, - for EXPENSE/TAX
  gstPaise: number;
  postingDate: string;
  statusLabel: string;
  source: "INVOICE" | "MANUAL_VOUCHER";
}

export interface FinancialAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: FinanceAnalyticsFilters;
  availableAccounts: string[];
  gstTaxPercent: number;
  hasManualExpenseVouchers: boolean;
  kpis: {
    totalIncomePaise: number;
    operatingExpensePaise: number;
    netProfitPaise: number;
    profitMarginPct: number | null;
    grossMarginPct: number | null;
    directCogsPaise: number;
    netCashFlowPaise: number;
    receivablesArPaise: number;
    receivablesInvoiceCount: number;
    overdueOver30dPaise: number;
    taxOutflowPaise: number;
    outputGstPaise: number;
    inputTaxCreditPaise: number;
    netGstPayablePaise: number;
    payrollPaise: number;
    payrollSharePct: number;
    couponDiscountsPaise: number;
  };
  monthlySeries: FinanceMonthlyPoint[];
  sixMonthNetProfitPaise: number;
  expenseBreakdown: FinanceCostCenterRow[];
  accountFlows: FinanceAccountFlowRow[];
  ledger: {
    totalInScope: number;
    matchingCount: number;
    rows: FinanceLedgerEntry[];
  };
}
