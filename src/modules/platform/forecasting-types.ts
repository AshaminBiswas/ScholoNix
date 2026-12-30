export type ForecastHorizon = "q4" | "6m" | "12m" | "24m";
export type ForecastScenario = "base" | "bull" | "bear";
export type ForecastPlanFilter = "ALL" | "ENTERPRISE" | "PROFESSIONAL" | "ESSENTIAL" | "CUSTOM";
export type ForecastConfidence = "HIGH_CONFIDENCE" | "STRETCH";
export type ForecastConfidenceFilter = "ALL" | ForecastConfidence;

export interface ForecastingFilters {
  horizon: ForecastHorizon;
  scenario: ForecastScenario;
  plan: ForecastPlanFilter;
  status: ForecastConfidenceFilter;
  q: string;
}

export interface ForecastPoint {
  key: string;
  label: string;
  shortLabel: string;
  arrPaise: number;
  schools: number;
  isActual: boolean;
}

export interface ForecastScenarioSummary {
  scenario: ForecastScenario;
  label: string;
  projectedArrPaise: number;
  projectedSchools: number;
  yoyGrowthPct: number | null;
  assumptionsLabel: string;
  expectedBookingsPaise: number;
}

export interface ForecastQuarterRow {
  id: string;
  quarter: string;
  planFocus: string;
  startingArrPaise: number;
  newAndExpansionPaise: number;
  churnedArrPaise: number;
  endingArrPaise: number;
  status: ForecastConfidence;
  note: string;
}

export interface ForecastingSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  filters: ForecastingFilters;
  horizonMonths: number;
  horizonLabel: string;
  dataFlags: {
    hasPayingSchools: boolean;
    hasObservedNewRate: boolean;
    hasObservedChurn: boolean;
    hasOpenPipeline: boolean;
    hasCashBalance: boolean;
    hasGrossMargin: boolean;
  };
  currentBaseline: {
    currentArrPaise: number;
    currentMrrPaise: number;
    currentSchools: number;
    avgAcvPaise: number;
    observedNewPerMonth: number;
    observedMonthlyChurnPct: number;
    weightedPipelinePaise: number;
    openPipelineDealsCount: number;
    grossMarginPct: number | null;
  };
  kpis: {
    projectedArrPaise: number;
    projectedGrowthPct: number | null;
    projectedSchools: number;
    netNewSchools: number;
    expectedBookingsPaise: number;
    runwayMonths: number | null;
    confidenceLabel: string;
    projectedNrrPct: number;
  };
  assumptionsStrip: {
    weightedPipelinePaise: number;
    openDealsCount: number;
    grossMarginPct: number | null;
    monthlyBurnPaise: number | null;
  };
  projectionSeries: ForecastPoint[];
  scenarios: ForecastScenarioSummary[];
  quarters: {
    totalInScope: number;
    matchingCount: number;
    rows: ForecastQuarterRow[];
  };
}
