import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

// Bridges the dashboard-view page and the global NL query bar. The page sets the active
// dashboard id on activation; the bar reads it on submit and emits an event the page
// listens to so it can re-resolve after a successful add-chart.
@Injectable({ providedIn: 'root' })
export class ActiveDashboardService {
  readonly activeDashboardId = signal<string | null>(null);
  readonly chartAdded = new Subject<{ dashboardId: string; chartId: string }>();
}
