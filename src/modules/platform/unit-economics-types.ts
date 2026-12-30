export type UnitEconomicsRange = "30" | "q3" | "90" | "fy";
export type UnitEconomicsPlanFilter = "ALL" | "ENTERPRISE" | "PROFESSIONAL" | "ESSENTIAL" | "CUSTOM";
export type UnitEfficiencyStatus = "OPTIMAL" | "HEALTHY" | "WATCH" | "UNAVAILABLE";
export type UnitEfficiencyFilter = "ALL" | "OPTIMAL" | "HEALTHY" | "WATCH";

export interface UnitEconomicsFilters {
  range: UnitEconomicsRange;
  plan: UnitEconomicsPlanFilter;
  channel: string; // "ALL" or channel name
  region: string; // "ALL" or region name
  status: UnitEfficiencyFilter;
  q: string;
}

export interface UnitEconomicsMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  ltvToCac: number | null;
  paybackMonths: number | null;
}

export interface UnitEconomicsCostDriver {
  channel: string;
  spendPaise: number;
  sharePct: number;
  avgPerSchoolPaise: number | null;
}

export interface UnitEconomicsPlanTierRow {
  plan: string;
  label: string;
  schoolsCount: number;
  payingCount: number;
  arpuPaise: number;
  cacPaise: number | null;
  ltvPaise: number | null;
  ltvToCac: number | null;
  paybackMonths: number | null;
  status: UnitEfficiencyStatus;
}

export interface UnitEconomicsCohortRow {
  id: string;
  channel: string;
  plan: string;
  planLabel: string;
  region: string;
  schoolsCount: number;
  cacPaise: number | null;
  ltvPaise: number | null;
  ltvToCac: number | null;
  paybackMonths: number | null;
  status: UnitEfficiencyStatus;
  note: string;
}

export interface UnitEconomicsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: UnitEconomicsFilters;
  availableChannels: string[];
  availableRegions: string[];
  dataFlags: {
    hasMarketingSpend: boolean;
    hasCogsVouchers: boolean;
    hasChurnHistory: boolean;
  };
  kpis: {
    blendedCacPaise: number | null;
    avgSchoolLtvPaise: number | null;
    ltvToCacRatio: number | null;
    cacPaybackMonths: number | null;
    magicNumber: number | null;
    monthlyArpuPaise: number;
    activePayingSchools: number;
  };
  efficiencyStrip: {
    smSpendPaise: number;
    newSchoolsInWindow: number;
    grossMarginPct: number | null;
    cogsSharePct: number | null;
    monthlyLogoChurnPct: number | null;
    annualContractValuePaise: number;
  };
  monthlySeries: UnitEconomicsMonthlyPoint[];
  costComposition: UnitEconomicsCostDriver[];
  planTiers: UnitEconomicsPlanTierRow[];
  cohorts: {
    totalInScope: number;
    matchingCount: number;
    rows: UnitEconomicsCohortRow[];
  };
}
