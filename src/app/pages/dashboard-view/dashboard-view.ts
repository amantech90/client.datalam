import { Component, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, switchMap, tap } from 'rxjs/operators';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { ApiService } from '../../services/api.service';
import { ActiveDashboardService } from '../../services/active-dashboard.service';
import type {
  AnomalyMarker, ConnectionPublic, DashboardRecord, DeltaInfo, RecipeChart, RecipeFilter, RecipeSection,
  ResolveOverrides, ResolvedDashboard, SectionInsight,
} from '../../services/api.types';
import { ChartRenderer } from '../../components/chart-renderer/chart-renderer';
import { KpiCard } from '../../components/kpi-card/kpi-card';
import { FilterBar } from '../../components/filter-bar/filter-bar';
import { InsightBanner } from '../../components/insight-banner/insight-banner';

type Row = Record<string, unknown>;

interface ChartView {
  chart: RecipeChart;
  rows: Row[];
  kpiValue?: unknown;
  delta?: DeltaInfo;
  trendRows?: Row[];
  trendField?: string;
  anomalies?: AnomalyMarker[];
  priorRows?: Row[];
}

interface SectionView {
  section: RecipeSection;
  charts: ChartView[];
  insight?: SectionInsight;
}

@Component({
  selector: 'app-dashboard-view',
  imports: [RouterLink, MatIconModule, MatMenuModule, ChartRenderer, KpiCard, FilterBar, InsightBanner],
  templateUrl: './dashboard-view.html',
  styleUrl: './dashboard-view.scss',
})
export class DashboardView {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly active = inject(ActiveDashboardService);

  readonly connectionId = signal<string>('');
  readonly connection = signal<ConnectionPublic | null>(null);
  readonly status = signal<'idle' | 'introspecting' | 'annotating' | 'generating' | 'resolving' | 'ready' | 'refreshing' | 'error'>('idle');
  readonly statusText = signal<string>('');
  readonly errorMessage = signal<string | null>(null);
  readonly resolved = signal<ResolvedDashboard | null>(null);
  readonly dashboard = signal<DashboardRecord | null>(null);
  readonly lastUpdated = signal<Date | null>(null);

  readonly currentOverrides = signal<ResolveOverrides>({});
  readonly insightsLoading = signal(false);
  readonly insightsByForSection = signal<Record<string, SectionInsight>>({});
  readonly availableDashboards = signal<DashboardRecord[]>([]);
  // Workspace context — non-null when route is /workspaces/:id
  readonly workspaceId = signal<string | null>(null);
  readonly workspaceName = signal<string | null>(null);

  // Re-resolve with debounce when overrides change.
  private readonly overridesStream = new Subject<ResolveOverrides>();

  readonly sectionViews = computed<SectionView[]>(() => {
    const r = this.resolved();
    if (!r) return [];
    const insightMap = this.insightsByForSection();
    const story = r.recipe.dashboard.story;
    if (Array.isArray(story) && story.length > 0) {
      return story.map((s) => ({
        section: s,
        charts: s.charts.map((c) => this.viewForChart(r, c)),
        insight: insightMap[s.id],
      }));
    }
    // legacy v1 fallback — wrap flat charts in a single synthetic section
    const flat = r.recipe.dashboard.charts ?? [];
    return [{
      section: { id: 'main', title: r.recipe.dashboard.title, question: '', narrative: '', charts: flat },
      charts: flat.map((c) => this.viewForChart(r, c)),
      insight: insightMap['main'],
    }];
  });

  readonly filters = computed<RecipeFilter[]>(() => this.resolved()?.recipe?.dashboard?.filters ?? []);
  readonly defaultTimeField = computed<string>(() => this.resolved()?.recipe?.dashboard?.defaultTimeRange?.field ?? 'createdAt');

  readonly stepIndex = computed<number>(() => {
    switch (this.status()) {
      case 'introspecting': return 0;
      case 'annotating':    return 1;
      case 'generating':    return 2;
      case 'resolving':     return 3;
      default:              return 4;
    }
  });

  ngOnInit(): void {
    const wid = this.route.snapshot.paramMap.get('workspaceId');
    const cid = this.route.snapshot.paramMap.get('connectionId');

    if (wid) {
      // Workspace-scoped route — resolve workspace first, then drive bootstrap from its connectionId.
      this.workspaceId.set(wid);
      this.api.getWorkspace(wid).subscribe({
        next: (ws) => {
          this.connectionId.set(ws.connectionId);
          this.workspaceName.set(ws.name);
          this.bootstrap();
        },
        error: (err) => {
          this.status.set('error');
          this.errorMessage.set(err?.error?.message ?? 'Workspace not found');
        },
      });
    } else if (cid) {
      // Legacy connection-scoped route.
      this.connectionId.set(cid);
      this.bootstrap();
    } else {
      return;
    }

    this.overridesStream.pipe(debounceTime(300)).subscribe((overrides) => {
      this.currentOverrides.set(overrides);
      const dashId = this.dashboard()?.id;
      if (!dashId) return;
      this.status.set('refreshing');
      this.api.resolveDashboardWithOverrides(dashId, overrides).subscribe({
        next: (r) => {
          this.resolved.set(r);
          this.lastUpdated.set(new Date());
          this.status.set('ready');
          this.fetchInsights(dashId);
        },
        error: (err) => {
          this.status.set('error');
          this.errorMessage.set(err?.error?.message ?? err?.message ?? 'Failed to resolve dashboard');
        },
      });
    });

    // React to NL bar additions: re-resolve to surface the new chart immediately.
    this.active.chartAdded.subscribe(({ dashboardId }) => {
      if (this.dashboard()?.id !== dashboardId) return;
      this.refresh();
    });
  }

  ngOnDestroy(): void {
    this.active.activeDashboardId.set(null);
  }

  bootstrap(): void {
    this.api.listConnections().subscribe((rows) => {
      this.connection.set(rows.find((r) => r.id === this.connectionId()) ?? null);
    });
    const wid = this.workspaceId();
    const list$ = wid
      ? this.api.listDashboardsForWorkspace(wid)
      : this.api.listDashboardsForConnection(this.connectionId());
    list$.subscribe({
      next: (records) => {
        this.availableDashboards.set(records);
        if (records.length > 0) {
          const latest = [...records].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
          this.dashboard.set(latest);
          this.active.activeDashboardId.set(latest.id);
          this.resolveCurrent(latest.id);
        } else {
          this.generateAndResolve();
        }
      },
      error: () => this.generateAndResolve(),
    });
  }

  switchDashboard(dashboardId: string): void {
    const target = this.availableDashboards().find((d) => d.id === dashboardId);
    if (!target || target.id === this.dashboard()?.id) return;
    this.dashboard.set(target);
    this.active.activeDashboardId.set(target.id);
    this.resolveCurrent(target.id);
  }

  newDashboard(): void {
    // Trigger fresh generation. Today this creates a brand-new dashboard via POST
    // /generate-dashboard since that endpoint always inserts a new row.
    this.generateAndResolve();
    // After it lands, refresh the list.
    setTimeout(() => {
      this.api.listDashboardsForConnection(this.connectionId()).subscribe((records) => {
        this.availableDashboards.set(records);
      });
    }, 1000);
  }

  generateAndResolve(): void {
    const cid = this.connectionId();

    // Real four-step cascade — each step transitions when its server call completes.
    // Cached steps (after first run) flash through; first-time runs show genuine progress.
    this.status.set('introspecting');
    this.statusText.set('Reading collections and field shapes…');

    this.api.getSchema(cid).pipe(
      tap(() => {
        this.status.set('annotating');
        this.statusText.set('Inferring entities, roles, relationships…');
      }),
      switchMap(() => this.api.getAnnotatedSchema(cid)),
      tap(() => {
        this.status.set('generating');
        this.statusText.set('Composing the dashboard story…');
      }),
      switchMap(() => this.api.generateDashboard(cid, { workspaceId: this.workspaceId() ?? undefined })),
    ).subscribe({
      next: ({ dashboard }) => {
        this.dashboard.set(dashboard);
        this.active.activeDashboardId.set(dashboard.id);
        // resolveCurrent flips status to 'resolving' then 'ready'.
        this.resolveCurrent(dashboard.id);
      },
      error: (err) => {
        this.status.set('error');
        this.errorMessage.set(err?.error?.message ?? err?.message ?? 'Failed to generate dashboard');
      },
    });
  }

  regenerate(): void {
    this.api.invalidateSchema(this.connectionId()).subscribe({
      next: () => this.generateAndResolve(),
      error: () => this.generateAndResolve(),
    });
  }

  refresh(): void {
    const id = this.dashboard()?.id;
    if (!id) return;
    this.status.set('refreshing');
    this.api.resolveDashboardWithOverrides(id, this.currentOverrides()).subscribe({
      next: (r) => {
        this.resolved.set(r);
        this.lastUpdated.set(new Date());
        this.status.set('ready');
      },
    });
  }

  onOverridesChange(o: ResolveOverrides): void {
    this.overridesStream.next(o);
  }

  back(): void {
    this.router.navigate(['/']);
  }

  formatAgo(t: Date): string {
    const sec = Math.round((Date.now() - t.getTime()) / 1000);
    if (sec < 5) return 'just now';
    if (sec < 60) return `${sec}s ago`;
    const min = Math.round(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return `${Math.round(hr / 24)}d ago`;
  }

  private resolveCurrent(dashboardId: string): void {
    this.status.set('resolving');
    this.statusText.set('Running the dashboard against your database…');
    this.api.resolveDashboard(dashboardId).subscribe({
      next: (r) => {
        this.resolved.set(r);
        this.lastUpdated.set(new Date());
        this.status.set('ready');
        this.fetchInsights(dashboardId);
      },
      error: (err) => {
        this.status.set('error');
        this.errorMessage.set(err?.error?.message ?? err?.message ?? 'Failed to resolve dashboard');
      },
    });
  }

  // ─── Chart-level actions (3-dot menu) ───────────────────────────────

  changeChartType(chartId: string, type: 'line' | 'bar' | 'table'): void {
    const id = this.dashboard()?.id;
    if (!id) return;
    this.api.patchChart(id, chartId, { type }).subscribe({
      next: (updated) => {
        this.dashboard.set(updated);
        this.refresh();
      },
    });
  }

  hideChart(chartId: string): void {
    const id = this.dashboard()?.id;
    if (!id) return;
    this.api.hideChart(id, chartId).subscribe({
      next: () => this.refresh(),
    });
  }

  downloadCsv(view: ChartView): void {
    if (!view.rows || view.rows.length === 0) return;
    const headers = Object.keys(view.rows[0]);
    const escape = (v: unknown): string => {
      if (v === null || v === undefined) return '';
      const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(',')];
    for (const row of view.rows) lines.push(headers.map((h) => escape(row[h])).join(','));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    this.triggerDownload(blob, `${view.chart.id}.csv`);
  }

  downloadPng(view: ChartView): void {
    // Find the rendered SVG inside this chart card. Vega-embed renders into a div with class .chart-host.
    // We grab the first matching SVG by chart.id-keyed wrapper if available, else fall back to a
    // best-effort lookup by chart title.
    const cards = Array.from(document.querySelectorAll<HTMLElement>('.chart-card'));
    const target = cards.find((el) => el.querySelector('.chart-title')?.textContent?.trim() === view.chart.title);
    const svg = target?.querySelector('svg');
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    const blob = new Blob([xml], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const w = svg.clientWidth || 800;
      const h = svg.clientHeight || 400;
      canvas.width = w * 2;
      canvas.height = h * 2;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob((png) => {
        if (png) this.triggerDownload(png, `${view.chart.id}.png`);
      }, 'image/png');
    };
    img.src = url;
  }

  private triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  private viewForChart(r: ResolvedDashboard, chart: RecipeChart): ChartView {
    const rows = chart.source.kind === 'base'
      ? (r.data.base[chart.source.queryId]?.rows ?? [])
      : (r.data.derived[chart.source.derivationId]?.rows ?? []);
    const view: ChartView = { chart, rows };

    // Anomalies — only attach for line/area charts on a specific metric.
    if (chart.source.kind === 'base' && (chart.type === 'line' || chart.type === 'area')) {
      const sig = r.insights?.byQuery?.[chart.source.queryId];
      const yField = chart.encoding.y;
      if (sig && yField) {
        view.anomalies = sig.anomalies.filter((a) => a.metricId === yField);
      }
      // Prior-period overlay when Compare mode is on (server returns priorBase only then).
      if (r.data.priorBase && chart.source.kind === 'base') {
        view.priorRows = r.data.priorBase[chart.source.queryId]?.rows ?? [];
      }
    }

    if (chart.type === 'kpi') {
      const last = rows[rows.length - 1] ?? rows[0];
      const yField = chart.encoding.y;
      const valueKey = yField ?? (last ? Object.keys(last).find((k) => k !== 't') : null) ?? 'value';
      view.kpiValue = last ? last[valueKey] : null;

      // Delta + sparkline for KPIs sourced from a base query with prior-period data.
      if (chart.source.kind === 'base') {
        const sig = r.insights?.byQuery?.[chart.source.queryId];
        const matched = sig?.deltas.find((d) => d.metricId === valueKey);
        if (matched) view.delta = matched;
        if (rows.length >= 2 && yField) {
          view.trendRows = rows;
          view.trendField = yField;
        }
      }
    }
    return view;
  }

  private fetchInsights(dashboardId: string): void {
    this.insightsLoading.set(true);
    const ov = this.currentOverrides();
    const call = Object.keys(ov).length > 0
      ? this.api.getInsightsWithOverrides(dashboardId, ov)
      : this.api.getInsights(dashboardId);
    call.subscribe({
      next: (resp) => {
        const map: Record<string, SectionInsight> = {};
        for (const i of resp.insights) map[i.sectionId] = i;
        this.insightsByForSection.set(map);
        this.insightsLoading.set(false);
      },
      error: () => this.insightsLoading.set(false),
    });
  }
}
