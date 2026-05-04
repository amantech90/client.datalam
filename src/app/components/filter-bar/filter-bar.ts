import { Component, Input, Output, EventEmitter, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import type { RecipeFilter, ResolveOverrides } from '../../services/api.types';

interface RangePreset {
  label: string;
  fn: () => { from: Date; to: Date };
}

const RANGE_PRESETS: RangePreset[] = [
  { label: 'Last 7 days',  fn: () => ({ from: daysAgo(7),  to: now() }) },
  { label: 'Last 30 days', fn: () => ({ from: daysAgo(30), to: now() }) },
  { label: 'Last 90 days', fn: () => ({ from: daysAgo(90), to: now() }) },
  { label: 'Last 12 months', fn: () => ({ from: daysAgo(365), to: now() }) },
  { label: 'All time',     fn: () => ({ from: new Date(0), to: now() }) },
];

@Component({
  selector: 'app-filter-bar',
  imports: [
    CommonModule, FormsModule,
    MatButtonModule, MatChipsModule, MatDatepickerModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, MatSlideToggleModule,
  ],
  providers: [provideNativeDateAdapter()],
  templateUrl: './filter-bar.html',
  styleUrl: './filter-bar.scss',
})
export class FilterBar {
  @Input({ required: true }) set filters(f: RecipeFilter[] | null | undefined) {
    this._filters.set(f ?? []);
  }
  @Input() set timeRangeField(field: string | null | undefined) {
    this.dateField.set(field ?? '');
  }
  @Output() readonly overridesChange = new EventEmitter<ResolveOverrides>();

  readonly _filters = signal<RecipeFilter[]>([]);
  readonly globalFilters = computed(() => this._filters().filter((f) => f.scope === 'global' && (f.type === 'enum' || f.type === 'flag')));
  readonly enumState = signal<Record<string, Array<string | number | boolean>>>({});
  readonly flagState = signal<Record<string, boolean | undefined>>({});

  readonly dateField = signal('');
  readonly rangeLabel = signal<string>('Last 30 days');
  readonly rangeFrom = signal<Date | null>(daysAgo(30));
  readonly rangeTo = signal<Date | null>(now());
  readonly granularity = signal<'day' | 'week' | 'month'>('day');
  readonly compareEnabled = signal<boolean>(false);

  readonly presets = RANGE_PRESETS;

  toggleCompare(): void {
    this.compareEnabled.update((v) => !v);
    this.emit();
  }

  selectPreset(p: RangePreset): void {
    const r = p.fn();
    this.rangeFrom.set(r.from);
    this.rangeTo.set(r.to);
    this.rangeLabel.set(p.label);
    this.emit();
  }

  customRangeChanged(): void {
    this.rangeLabel.set('Custom');
    this.emit();
  }

  setGranularity(g: 'day' | 'week' | 'month'): void {
    this.granularity.set(g);
    this.emit();
  }

  toggleEnum(filter: RecipeFilter, value: string | number | boolean): void {
    const state = { ...this.enumState() };
    const current = state[filter.id] ?? [];
    state[filter.id] = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    this.enumState.set(state);
    this.emit();
  }

  enumSelected(filter: RecipeFilter, value: string | number | boolean): boolean {
    return (this.enumState()[filter.id] ?? []).includes(value);
  }

  setFlag(filter: RecipeFilter, value: boolean | undefined): void {
    this.flagState.update((s) => ({ ...s, [filter.id]: value }));
    this.emit();
  }

  flagValue(filter: RecipeFilter): 'on' | 'off' | 'either' {
    const v = this.flagState()[filter.id];
    if (v === true) return 'on';
    if (v === false) return 'off';
    return 'either';
  }

  reset(): void {
    this.enumState.set({});
    this.flagState.set({});
    this.granularity.set('day');
    this.rangeFrom.set(daysAgo(30));
    this.rangeTo.set(now());
    this.rangeLabel.set('Last 30 days');
    this.emit();
  }

  hasActiveFilters(): boolean {
    return Object.values(this.enumState()).some((v) => v.length > 0)
      || Object.values(this.flagState()).some((v) => v !== undefined);
  }

  private emit(): void {
    const overrides: ResolveOverrides = {};
    if (this.dateField() && this.rangeFrom() && this.rangeTo()) {
      overrides.timeRange = {
        field: this.dateField(),
        from: this.rangeFrom()!.toISOString(),
        to: this.rangeTo()!.toISOString(),
      };
    }
    overrides.granularity = this.granularity();

    const allFilters: Array<Record<string, unknown>> = [];
    for (const f of this._filters()) {
      if (f.type === 'enum') {
        const vals = this.enumState()[f.id];
        if (vals && vals.length > 0) {
          allFilters.push({ op: 'in', field: f.field, value: vals, appliesToEntities: f.appliesToEntities });
        }
      } else if (f.type === 'flag') {
        const v = this.flagState()[f.id];
        if (v !== undefined) {
          allFilters.push({ op: 'eq', field: f.field, value: v, appliesToEntities: f.appliesToEntities });
        }
      }
    }
    if (allFilters.length > 0) overrides.filters = allFilters;
    if (this.compareEnabled()) overrides.includePriorPeriod = true;
    this.overridesChange.emit(overrides);
  }
}

function now(): Date { return new Date(); }
function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}
