import { Component, ElementRef, Input, OnChanges, ViewChild, signal } from '@angular/core';
import embed, { type VisualizationSpec } from 'vega-embed';
import type { AnomalyMarker, RecipeChart } from '../../services/api.types';
import { VL_THEME, DATALAM_PALETTE } from './chart-theme';

type Row = Record<string, unknown>;

export interface TableColumn {
  key: string;
  label: string;
  kind: 'number' | 'date' | 'enum' | 'text';
}

@Component({
  selector: 'app-chart-renderer',
  imports: [],
  templateUrl: './chart-renderer.html',
  styleUrl: './chart-renderer.scss',
})
export class ChartRenderer implements OnChanges {
  @Input({ required: true }) chart!: RecipeChart;
  @Input({ required: true }) rows!: Row[];
  @Input() anomalies?: AnomalyMarker[];
  @Input() priorRows?: Row[];   // when Compare mode is on, prior-period series for overlay

  @ViewChild('host', { static: true }) host!: ElementRef<HTMLDivElement>;

  readonly state = signal<'loading' | 'empty' | 'error' | 'ready' | 'table'>('loading');
  readonly tableColumns = signal<TableColumn[]>([]);
  readonly tableRows = signal<Row[]>([]);
  readonly tableSort = signal<{ key: string; dir: 'asc' | 'desc' } | null>(null);

  ngOnChanges(): void {
    if (!this.rows) {
      this.state.set('loading');
      return;
    }
    if (this.rows.length === 0) {
      this.state.set('empty');
      return;
    }

    // Tables render as native HTML; charts go through Vega-Lite.
    if (this.chart.type === 'table' || this.shouldFallbackToTable()) {
      this.renderTable();
      return;
    }

    const spec = this.buildSpec();
    if (!spec) {
      this.renderTable();
      return;
    }
    this.state.set('ready');
    embed(this.host.nativeElement, spec, {
      actions: false,
      renderer: 'svg',
      config: VL_THEME as any,
    }).catch(() => this.state.set('error'));
  }

  /** Polaris-style heuristic: too many distinct categories on a bar → fall back to table. */
  private shouldFallbackToTable(): boolean {
    const enc = this.chart.encoding ?? {};
    if (this.chart.type === 'bar') {
      const xField = enc.x;
      if (!xField) return false;
      const distinct = new Set(this.rows.map((r) => r[xField])).size;
      if (distinct > 30) return true;
    }
    return false;
  }

  private renderTable(): void {
    const sample = this.rows.slice(0, 50);
    const keys = Object.keys(sample[0] ?? {});
    const cols: TableColumn[] = keys.map((k) => {
      const vals = sample.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
      const isNum = vals.length > 0 && vals.every((v) => typeof v === 'number');
      const isDate = vals.length > 0 && vals.every((v) =>
        v instanceof Date || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v as string)),
      );
      const distinct = new Set(vals.map((v) => String(v))).size;
      const isEnum = !isNum && !isDate && distinct > 0 && distinct <= 12;
      const kind: TableColumn['kind'] = isNum ? 'number' : isDate ? 'date' : isEnum ? 'enum' : 'text';
      return { key: k, label: this.humanize(k), kind };
    });
    this.tableColumns.set(cols);
    this.tableRows.set(this.rows.slice(0, 200));
    this.tableSort.set(null);
    this.state.set('table');
  }

  sortBy(col: TableColumn): void {
    const cur = this.tableSort();
    const dir: 'asc' | 'desc' =
      cur?.key === col.key ? (cur.dir === 'asc' ? 'desc' : 'asc') : 'asc';
    const sorted = [...this.tableRows()].sort((a, b) => {
      const av = a[col.key], bv = b[col.key];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const cmp = (av as any) < (bv as any) ? -1 : 1;
      return dir === 'asc' ? cmp : -cmp;
    });
    this.tableRows.set(sorted);
    this.tableSort.set({ key: col.key, dir });
  }

  formatCell(v: unknown, kind: TableColumn['kind']): string {
    if (v === null || v === undefined) return '—';
    if (kind === 'number' && typeof v === 'number') {
      if (Math.abs(v) >= 1_000_000) return (v / 1_000_000).toFixed(1) + 'M';
      if (Math.abs(v) >= 1_000) return (v / 1_000).toFixed(1) + 'K';
      return Number.isInteger(v) ? v.toLocaleString() : v.toFixed(2);
    }
    if (kind === 'date') {
      const d = new Date(v as string);
      if (!isNaN(d.getTime())) return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    }
    return String(v);
  }

  private buildSpec(): VisualizationSpec | null {
    let rows = this.normaliseRows(this.rows);
    const enc = { ...(this.chart.encoding ?? {}) } as Record<string, string | undefined>;

    const labelField = this.chart.labelField;
    if (labelField) {
      const labelCol = labelField.as ?? `${this.sanitizeColumn(labelField.groupBy)}_label`;
      if (rows.length > 0 && labelCol in rows[0]) enc['x'] = labelCol;
    }

    // Resolve missing/invalid x and y fields against the actual row keys.
    // Otherwise Vega-Lite renders literal "undefined" axis labels.
    const keys = rows.length > 0 ? Object.keys(rows[0]) : [];
    if (enc['x'] && !keys.includes(enc['x'])) delete enc['x'];
    if (enc['y'] && !keys.includes(enc['y'])) delete enc['y'];
    if (!enc['x']) enc['x'] = keys.find((k) => !this.isNumericColumn(rows, k)) ?? keys[0];
    if (!enc['y']) enc['y'] = keys.find((k) => k !== enc['x'] && this.isNumericColumn(rows, k)) ?? keys[1] ?? keys[0];

    if (enc['series'] && this.isNumericColumn(rows, enc['series']) && enc['y']) {
      const yField = enc['y']!;
      const seriesField = enc['series']!;
      const xField = enc['x'] ?? 't';
      const yMetrics = [yField, seriesField].filter((f, i, arr) => arr.indexOf(f) === i);
      rows = rows.flatMap((r) =>
        yMetrics.map((m) => ({ [xField]: r[xField], metric: this.humanize(m), value: r[m] })),
      );
      enc['y'] = 'value';
      enc['series'] = 'metric';
    } else if (enc['series'] && rows.length > 0 && !(enc['series']! in rows[0])) {
      delete enc['series'];
    }

    const baseSpec = {
      $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
      data: { values: rows },
      width: 'container' as const,
      height: 240,
      autosize: { type: 'fit', contains: 'padding' },
    } satisfies Partial<VisualizationSpec>;

    switch (this.chart.type) {
      case 'line':
      case 'area': {
        const xField = enc['x'] ?? 't';
        const yField = enc['y'] ?? 'value';
        const xType = this.timeOrOrdinal(xField, rows);
        const showPoints = rows.length <= 12;

        // Hover crosshair param
        const hover = {
          name: 'hover',
          select: { type: 'point', encodings: ['x'], on: 'mouseover', clear: 'mouseout', nearest: true },
        };

        const mainEncoding = {
          x: { ...xType, title: this.humanize(xField) },
          y: { field: yField, type: 'quantitative', title: this.humanize(yField) },
          ...(enc['series']
            ? { color: { field: enc['series'], type: 'nominal', title: '' } }
            : {}),
        };

        const layers: object[] = [];

        // Period-over-period or anomaly band
        const myAnomalies = (this.anomalies ?? []).filter((a) => a.metricId === yField);
        if (myAnomalies.length > 0 && rows.length > 0) {
          const exp = myAnomalies[0].expected;
          layers.push({
            data: { values: rows.map((r) => ({ [xField]: r[xField], lower: exp.lower, upper: exp.upper })) },
            mark: { type: 'area', opacity: 0.06, color: '#5e6ad2' },
            encoding: {
              x: { field: xField, type: 'temporal' },
              y: { field: 'lower', type: 'quantitative' },
              y2: { field: 'upper' },
            },
          });
        }

        // Prior-period overlay (Compare mode). Faded, dashed when line.
        if (this.priorRows && this.priorRows.length > 0) {
          const priorNorm = this.normaliseRows(this.priorRows);
          if (priorNorm.length > 0 && yField in priorNorm[0]) {
            layers.push({
              data: { values: priorNorm },
              mark: this.chart.type === 'area'
                ? { type: 'area', opacity: 0.06, color: '#9aa0c8' }
                : { type: 'line', strokeDash: [4, 4], color: '#9aa0c8', opacity: 0.7 },
              encoding: {
                x: { ...this.timeOrOrdinal(xField, priorNorm), title: this.humanize(xField) },
                y: { field: yField, type: 'quantitative' },
              },
            });
          }
        }

        // Main line/area
        layers.push({
          mark: this.chart.type === 'area'
            ? { type: 'area', line: true, opacity: 0.14 }
            : { type: 'line' },
          encoding: mainEncoding,
        });

        // Hover points
        layers.push({
          params: [hover],
          mark: { type: 'point', filled: true, size: 60, stroke: 'white', strokeWidth: 1.5 },
          encoding: {
            ...mainEncoding,
            opacity: { condition: { param: 'hover', value: 1, empty: showPoints }, value: 0 },
            tooltip: this.tooltipFields(rows),
          },
        });

        // Vertical crosshair rule on hover
        layers.push({
          transform: [{ filter: { param: 'hover', empty: false } }],
          mark: { type: 'rule', color: '#5e6ad2', opacity: 0.4, strokeDash: [] },
          encoding: { x: { field: xField, type: xType.type as any } },
        });

        // Anomaly breach dots (above main line)
        if (myAnomalies.length > 0) {
          layers.push({
            data: { values: myAnomalies.map((a) => ({
              [xField]: a.t,
              [yField]: a.value,
              dev: a.deviationsFromMedian,
              direction: a.value > a.expected.upper ? '↑' : '↓',
            })) },
            mark: { type: 'circle', size: 90, color: '#ef4444', stroke: 'white', strokeWidth: 1.5 },
            encoding: {
              x: { field: xField, type: 'temporal' },
              y: { field: yField, type: 'quantitative' },
              tooltip: [
                { field: xField, type: 'temporal', title: 'When' },
                { field: yField, type: 'quantitative', title: this.humanize(yField), format: ',' },
                { field: 'dev', type: 'quantitative', title: 'σ from median', format: '.2f' },
              ],
            },
          });
          // Anomaly callout text — pinned to top-right of breach
          layers.push({
            data: { values: myAnomalies.slice(0, 3).map((a) => ({
              [xField]: a.t,
              [yField]: a.value,
              label: `${a.value > a.expected.upper ? '↑' : '↓'} ${Math.abs(a.deviationsFromMedian).toFixed(1)}σ`,
            })) },
            mark: { type: 'text', dx: 8, dy: -8, align: 'left', fontSize: 10, fontWeight: 600, fill: '#ef4444' },
            encoding: {
              x: { field: xField, type: 'temporal' },
              y: { field: yField, type: 'quantitative' },
              text: { field: 'label', type: 'nominal' },
            },
          });
        }

        return { ...baseSpec, layer: layers } as unknown as VisualizationSpec;
      }
      case 'bar': {
        const xField = enc['x']!;
        const yField = enc['y']!;
        const horizontal = rows.length > 8;
        // Hide axis label entirely when the field is meaningless (single category, or x === '_id').
        const hideCatLabel = rows.length <= 1 || xField === '_id';
        // Cap bar thickness so a single bar doesn't fill the entire plot.
        const barSize = rows.length <= 4 ? 56 : undefined;
        const cat = { field: xField, type: 'nominal', sort: '-x' };
        const val = { field: yField, type: 'quantitative' };
        return {
          ...baseSpec,
          height: horizontal ? Math.min(360, rows.length * 22 + 32) : 280,
          mark: { type: 'bar', cornerRadiusEnd: 3, ...(barSize ? { size: barSize } : {}) },
          encoding: horizontal
            ? {
                y: { ...cat, sort: '-x', title: null, axis: hideCatLabel ? null : { labelLimit: 160 } },
                x: { ...val, title: this.humanize(yField) },
                ...(enc['color'] ? { color: { field: enc['color'], type: 'nominal' } } : {}),
                tooltip: this.tooltipFields(rows),
              }
            : {
                x: { ...cat, sort: '-y', title: null, axis: hideCatLabel ? null : { labelAngle: -30, labelLimit: 140 } },
                y: { ...val, title: this.humanize(yField) },
                ...(enc['color'] ? { color: { field: enc['color'], type: 'nominal' } } : {}),
                tooltip: this.tooltipFields(rows),
              },
        } as unknown as VisualizationSpec;
      }
      case 'pie': {
        const yField = enc['y'] ?? 'value';
        const xField = enc['x'] ?? 'category';
        return {
          ...baseSpec,
          mark: { type: 'arc', innerRadius: 60, padAngle: 0.01, cornerRadius: 2 },
          encoding: {
            theta: { field: yField, type: 'quantitative' },
            color: { field: xField, type: 'nominal', title: this.humanize(xField),
              scale: { range: DATALAM_PALETTE } },
            tooltip: this.tooltipFields(rows),
          },
        } as VisualizationSpec;
      }
      case 'scatter': {
        const xField = enc['x'] ?? 'x';
        const yField = enc['y'] ?? 'y';
        return {
          ...baseSpec,
          mark: { type: 'point', filled: true, size: 64, stroke: 'white', strokeWidth: 1 },
          encoding: {
            x: { field: xField, type: 'quantitative', title: this.humanize(xField) },
            y: { field: yField, type: 'quantitative', title: this.humanize(yField) },
            ...(enc['size'] ? { size: { field: enc['size'], type: 'quantitative' } } : {}),
            tooltip: this.tooltipFields(rows),
          },
        } as VisualizationSpec;
      }
      case 'heatmap': {
        return {
          ...baseSpec,
          mark: { type: 'rect' },
          encoding: {
            x: { field: enc['x'] ?? 'x', type: 'nominal', title: this.humanize(enc['x'] ?? 'x') },
            y: { field: enc['series'] ?? 'y', type: 'nominal', title: this.humanize(enc['series'] ?? 'y') },
            color: { field: enc['y'] ?? 'value', type: 'quantitative', legend: { title: null } },
            tooltip: this.tooltipFields(rows),
          },
        } as VisualizationSpec;
      }
      default:
        return null;
    }
  }

  private timeOrOrdinal(field: string, rows: Row[]): { field: string; type: 'temporal' | 'nominal' | 'ordinal' } {
    if (field === 't') return { field, type: 'temporal' };
    const sample = rows[0]?.[field];
    if (typeof sample === 'string' && /^\d{4}-\d{2}-\d{2}/.test(sample)) return { field, type: 'temporal' };
    return { field, type: 'nominal' };
  }

  private isNumericColumn(rows: Row[], field: string): boolean {
    for (const r of rows.slice(0, 10)) {
      const v = r[field];
      if (v === null || v === undefined) continue;
      if (typeof v === 'number') return true;
      return false;
    }
    return false;
  }

  private normaliseRows(rows: Row[]): Row[] {
    return rows.map((r) => {
      const out: Row = {};
      for (const [k, v] of Object.entries(r)) {
        if (v && typeof v === 'object' && !(v instanceof Date)) out[k] = JSON.stringify(v);
        else out[k] = v as unknown;
      }
      return out;
    });
  }

  private tooltipFields(rows: Row[]): Array<{ field: string; type: string; title: string; format?: string }> {
    if (rows.length === 0) return [];
    // Build an ordered key list: primary label first, then any labelField.displayFields columns,
    // then everything else. Putting identifiers at the top of the tooltip makes "two users named
    // Alex" actually disambiguable in one glance.
    const lf = this.chart.labelField;
    const allKeys = Object.keys(rows[0]);
    const priority: string[] = [];
    if (lf) {
      const primaryCol = lf.as ?? `${this.sanitizeColumn(lf.groupBy)}_label`;
      if (allKeys.includes(primaryCol)) priority.push(primaryCol);
      for (const d of lf.displayFields ?? []) {
        if (allKeys.includes(d.as) && !priority.includes(d.as)) priority.push(d.as);
      }
    }
    const ordered = [...priority, ...allKeys.filter((k) => !priority.includes(k))];
    return ordered.slice(0, 10).map((k) => {
      const v = rows[0][k];
      const isDate = v instanceof Date || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v));
      const isNum = typeof v === 'number';
      return {
        field: k,
        type: isDate ? 'temporal' : isNum ? 'quantitative' : 'nominal',
        title: this.humanize(k),
        ...(isNum ? { format: ',' } : {}),
      };
    });
  }

  private humanize(s: string): string {
    if (!s) return s;
    if (s === 't') return 'Time';
    if (s === '_id') return 'ID';
    return s
      .replace(/^_+/, '')
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\b\w/g, (m) => m.toUpperCase());
  }

  private sanitizeColumn(field: string): string {
    return field.replace(/[.\[\]]/g, '_');
  }
}
