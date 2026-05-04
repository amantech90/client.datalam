// Mirror of server-side types we care about on the client.
// Kept lean — only what UI consumes.

export interface ConnectionPublic {
  id: string;
  name: string;
  driver: string;
  createdAt: string;
}

export interface CreateConnection {
  name: string;
  driver: 'mongodb';
  uri: string;
}

// FieldKind is now BSON-aligned; FieldRole is dbt-aligned.
export type FieldKind = 'string' | 'number' | 'boolean' | 'date' | 'objectId' | 'array' | 'object' | 'null' | 'mixed' | 'unknown';
export type FieldRole = 'entity' | 'dimension' | 'measure' | 'label' | 'noise';

export interface AnnotatedCollection {
  name: string;
  role: string;
  description: string;
  primaryEntityName?: string;
  timestampField?: string;
  identifierField?: string;
  labelField?: string;
  secondaryLabels?: string[];
  recommendedMetrics: Array<{ title: string; rough: string; why?: string }>;
  fields: Array<{ path: string; kind: FieldKind; role: FieldRole; semantic?: string; references?: { entity: string; field: string } }>;
}

export interface AnnotatedSchema {
  domain: string;
  domainConfidence: number;
  collections: AnnotatedCollection[];
  relationships: Array<{ from: { entity: string; field: string }; to: { entity: string; field: string }; confidence: number }>;
  dataQualityIssues: Array<{ location: string; issue: string }>;
  fingerprint: string;
  generatedAt: string;
  annotatorModel: string;
}

export interface RecipeChart {
  id: string;
  title: string;
  type: 'kpi' | 'line' | 'bar' | 'area' | 'pie' | 'table' | 'heatmap' | 'scatter';
  source: { kind: 'base'; queryId: string } | { kind: 'derived'; derivationId: string };
  encoding: { x?: string; y?: string; series?: string; color?: string; size?: string };
  description?: string;
  labelField?: {
    groupBy: string;
    from: string;
    fromKey: string;
    show: string;
    as?: string;
    displayFields?: Array<{ field: string; as: string }>;
  };
}

export interface RecipeSection {
  id: string;
  title: string;
  question: string;
  narrative: string;
  charts: RecipeChart[];
}

export interface RecipeFilter {
  id: string;
  label: string;
  field: string;
  type: 'enum' | 'flag' | 'date_range' | 'numeric_range' | 'text';
  values?: Array<string | number | boolean>;
  appliesToEntities: string[];
  scope: 'global' | 'section';
  sectionId?: string;
}

export interface Recipe {
  version: string;
  driver: string;
  generatedFor: { detectedDomain: string; schemaFingerprint: string; generatedAt: string; generatedBy: string };
  dashboard: {
    id: string;
    title: string;
    description?: string;
    defaultTimeRange?: { field: string; from?: string; to?: string; relative?: { last: number; unit: string } };
    story?: RecipeSection[];
    filters?: RecipeFilter[];
    baseQueries: any[];
    derivations?: Array<{ id: string; expr: string; format?: string }>;
    charts?: RecipeChart[];   // legacy v1 fallback
  };
}

// Override body POSTed to /dashboards/:id/resolved when filters change.
export interface ResolveOverrides {
  timeRange?: { field: string; from?: string; to?: string; relative?: { last: number; unit: string } };
  granularity?: 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';
  filters?: Array<Record<string, unknown>>;
  includePriorPeriod?: boolean;
}

export interface DashboardRecord {
  id: string;
  connectionId: string;
  workspaceId?: string;
  recipe: Recipe;
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  connectionId: string;
  name: string;
  description: string;
  collections: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkspaceBody {
  name: string;
  description?: string;
  collections: string[];
}

export interface DeltaInfo {
  metricId: string;
  current: number;
  previous: number;
  delta: number;
  deltaPct: number | null;
  comparisonLabel: string;
}

export interface AnomalyMarker {
  t: string;
  metricId: string;
  value: number;
  expected: { lower: number; upper: number; median: number };
  deviationsFromMedian: number;
}

export interface TopContributor {
  groupValue: string;
  value: number;
  shareOfTotal: number;
}

export interface InsightSubstrate {
  byQuery: Record<string, {
    deltas: DeltaInfo[];
    anomalies: AnomalyMarker[];
    contributors?: { dimension: string; top: TopContributor[] };
  }>;
}

export interface ResolvedDashboard {
  recipe: Recipe;
  data: {
    base: Record<string, { rows: Array<Record<string, unknown>> }>;
    derived: Record<string, { rows: Array<Record<string, unknown>> }>;
    priorBase?: Record<string, { rows: Array<Record<string, unknown>> }>;
  };
  insights: InsightSubstrate;
  errors: Array<{ id: string; phase: string; message: string }>;
}

export interface SectionInsight {
  sectionId: string;
  headline: string;
  bullets: Array<{ text: string; metric_ref: string; delta?: string | null }>;
  confidence: 'high' | 'low';
}

export interface InsightsResponse {
  insights: SectionInsight[];
  model: string;
  tokensUsed?: number;
  generatedAt: string;
}

export interface GenerateDashboardResponse {
  dashboard: DashboardRecord;
  ai: { model: string; tokensUsed?: number; detectedDomain: string; intent?: string };
}

export interface AddChartResponse {
  dashboard: DashboardRecord;
  ai: { model: string; tokensUsed?: number; intent: string };
  patchSummary: { newSection: boolean; chartId: string; baseQueryId: string };
}
