import { Component, ElementRef, Input, ViewChild, computed, signal, OnChanges } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import embed from 'vega-embed';
import type { DeltaInfo } from '../../services/api.types';
import { VL_THEME } from '../chart-renderer/chart-theme';

type Row = Record<string, unknown>;

@Component({
  selector: 'app-kpi-card',
  imports: [MatIconModule],
  templateUrl: './kpi-card.html',
  styleUrl: './kpi-card.scss',
})
export class KpiCard implements OnChanges {
  @Input({ required: true }) title!: string;
  @Input() description?: string;
  @Input() set value(v: unknown) {
    if (v === null || v === undefined) this._value.set(null);
    else if (typeof v === 'number') this._value.set(v);
    else if (typeof v === 'string') this._value.set(v);
    else this._value.set(null);
  }
  @Input() delta?: DeltaInfo | null;
  @Input() trendRows?: Row[];           // optional time-series for sparkline
  @Input() trendField?: string;         // metric column in trendRows

  @ViewChild('spark', { static: false }) spark?: ElementRef<HTMLDivElement>;

  private readonly _value = signal<number | string | null>(null);
  readonly displayValue = computed(() => {
    const v = this._value();
    if (v === null || v === undefined) return '—';
    if (typeof v === 'number') return formatNumber(v);
    return String(v);
  });

  readonly deltaDisplay = computed(() => {
    if (!this.delta) return null;
    const d = this.delta;
    if (d.deltaPct === null) return { sign: 0 as const, text: 'no prior data' };
    const sign = d.delta > 0 ? 1 : d.delta < 0 ? -1 : 0;
    const pct = Math.abs(d.deltaPct * 100);
    const text = pct < 0.05 ? '~0%' : `${sign > 0 ? '+' : sign < 0 ? '−' : ''}${pct.toFixed(pct < 1 ? 2 : 1)}%`;
    return { sign, text } as { sign: 1 | -1 | 0; text: string };
  });

  ngOnChanges(): void {
    if (!this.spark || !this.trendRows || !this.trendField) return;
    if (this.trendRows.length < 2) return;
    const values = this.trendRows
      .map((r) => Number(r[this.trendField!]))
      .filter((v) => Number.isFinite(v));
    if (values.length < 2) return;
    const data = values.map((v, i) => ({ i, v }));
    embed(this.spark.nativeElement, {
      $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
      data: { values: data },
      width: 'container',
      height: 36,
      padding: 0,
      layer: [
        {
          mark: { type: 'area', line: { stroke: '#5e6ad2', strokeWidth: 1.5 }, opacity: 0.18, color: '#5e6ad2' },
          encoding: {
            x: { field: 'i', type: 'ordinal', axis: null },
            y: { field: 'v', type: 'quantitative', axis: null },
          },
        },
        {
          transform: [{ filter: `datum.i === ${data.length - 1}` }],
          mark: { type: 'circle', size: 36, color: '#5e6ad2', stroke: 'white', strokeWidth: 1 },
          encoding: {
            x: { field: 'i', type: 'ordinal' },
            y: { field: 'v', type: 'quantitative' },
          },
        },
      ],
    } as any, { actions: false, renderer: 'svg', config: VL_THEME as any }).catch(() => {});
  }
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (Math.abs(n) >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  if (Number.isInteger(n)) return n.toLocaleString();
  return n.toFixed(2);
}
