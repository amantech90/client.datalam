import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ApiService } from '../../services/api.service';
import { ActiveDashboardService } from '../../services/active-dashboard.service';

@Component({
  selector: 'app-nl-query-bar',
  imports: [FormsModule, MatIconModule],
  templateUrl: './nl-query-bar.html',
  styleUrl: './nl-query-bar.scss',
})
export class NlQueryBar {
  private readonly api = inject(ApiService);
  private readonly active = inject(ActiveDashboardService);

  readonly value = signal('');
  readonly focused = signal(false);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly hint = signal<string | null>(null);

  submit(): void {
    const intent = this.value().trim();
    if (!intent) return;
    const dashId = this.active.activeDashboardId();
    if (!dashId) {
      this.hint.set('Open a dashboard first to add a chart from a question.');
      return;
    }
    this.error.set(null);
    this.hint.set(null);
    this.submitting.set(true);
    this.api.addChart(dashId, intent).subscribe({
      next: (resp) => {
        this.value.set('');
        this.submitting.set(false);
        this.active.chartAdded.next({ dashboardId: dashId, chartId: resp.patchSummary.chartId });
      },
      error: (err) => {
        this.error.set(err?.error?.message ?? err?.message ?? 'Could not add chart.');
        this.submitting.set(false);
      },
    });
  }
}
