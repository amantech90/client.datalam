import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AddChartResponse,
  AnnotatedSchema,
  ConnectionPublic,
  CreateConnection,
  CreateWorkspaceBody,
  DashboardRecord,
  GenerateDashboardResponse,
  InsightsResponse,
  ResolveOverrides,
  ResolvedDashboard,
  Workspace,
} from './api.types';

const BASE_URL = 'http://localhost:3000';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  // ─── Connections ────────────────────────────────────────────────────
  listConnections(): Observable<ConnectionPublic[]> {
    return this.http.get<ConnectionPublic[]>(`${BASE_URL}/connections`);
  }

  createConnection(body: CreateConnection): Observable<ConnectionPublic> {
    return this.http.post<ConnectionPublic>(`${BASE_URL}/connections`, body);
  }

  // ─── Schema ─────────────────────────────────────────────────────────
  getSchema(id: string): Observable<unknown> {
    return this.http.get(`${BASE_URL}/connections/${id}/schema`);
  }

  getAnnotatedSchema(id: string): Observable<AnnotatedSchema> {
    return this.http.get<AnnotatedSchema>(`${BASE_URL}/connections/${id}/annotated-schema`);
  }

  invalidateSchema(id: string): Observable<void> {
    return this.http.delete<void>(`${BASE_URL}/connections/${id}/schema`);
  }

  // ─── Workspaces ─────────────────────────────────────────────────────
  listWorkspaces(connectionId: string): Observable<Workspace[]> {
    return this.http.get<Workspace[]>(`${BASE_URL}/connections/${connectionId}/workspaces`);
  }

  createWorkspace(connectionId: string, body: CreateWorkspaceBody): Observable<Workspace> {
    return this.http.post<Workspace>(`${BASE_URL}/connections/${connectionId}/workspaces`, body);
  }

  getWorkspace(id: string): Observable<Workspace> {
    return this.http.get<Workspace>(`${BASE_URL}/workspaces/${id}`);
  }

  updateWorkspace(id: string, body: CreateWorkspaceBody): Observable<Workspace> {
    return this.http.put<Workspace>(`${BASE_URL}/workspaces/${id}`, body);
  }

  deleteWorkspace(id: string): Observable<void> {
    return this.http.delete<void>(`${BASE_URL}/workspaces/${id}`);
  }

  // ─── Dashboards ─────────────────────────────────────────────────────
  generateDashboard(connectionId: string, opts: { intent?: string; workspaceId?: string } = {}): Observable<GenerateDashboardResponse> {
    return this.http.post<GenerateDashboardResponse>(
      `${BASE_URL}/connections/${connectionId}/generate-dashboard`,
      { intent: opts.intent, workspaceId: opts.workspaceId },
    );
  }

  listDashboardsForWorkspace(workspaceId: string): Observable<DashboardRecord[]> {
    return this.http.get<DashboardRecord[]>(`${BASE_URL}/dashboards/by-workspace/${workspaceId}`);
  }

  listDashboards(): Observable<DashboardRecord[]> {
    return this.http.get<DashboardRecord[]>(`${BASE_URL}/dashboards`);
  }

  listDashboardsForConnection(connectionId: string): Observable<DashboardRecord[]> {
    return this.http.get<DashboardRecord[]>(`${BASE_URL}/dashboards/by-connection/${connectionId}`);
  }

  getDashboard(id: string): Observable<DashboardRecord> {
    return this.http.get<DashboardRecord>(`${BASE_URL}/dashboards/${id}`);
  }

  resolveDashboard(id: string): Observable<ResolvedDashboard> {
    return this.http.get<ResolvedDashboard>(`${BASE_URL}/dashboards/${id}/resolved`);
  }

  resolveDashboardWithOverrides(id: string, overrides: ResolveOverrides): Observable<ResolvedDashboard> {
    return this.http.post<ResolvedDashboard>(`${BASE_URL}/dashboards/${id}/resolved`, { overrides });
  }

  addChart(dashboardId: string, intent: string, sectionId?: string): Observable<AddChartResponse> {
    return this.http.post<AddChartResponse>(`${BASE_URL}/dashboards/${dashboardId}/add-chart`, { intent, sectionId });
  }

  patchChart(dashboardId: string, chartId: string, body: { hidden?: boolean; type?: string; title?: string }): Observable<DashboardRecord> {
    return this.http.patch<DashboardRecord>(`${BASE_URL}/dashboards/${dashboardId}/charts/${chartId}`, body);
  }

  hideChart(dashboardId: string, chartId: string): Observable<void> {
    return this.http.delete<void>(`${BASE_URL}/dashboards/${dashboardId}/charts/${chartId}`);
  }

  // ─── Insights ───────────────────────────────────────────────────────
  getInsights(id: string): Observable<InsightsResponse> {
    return this.http.get<InsightsResponse>(`${BASE_URL}/dashboards/${id}/insights`);
  }

  getInsightsWithOverrides(id: string, overrides: ResolveOverrides): Observable<InsightsResponse> {
    return this.http.post<InsightsResponse>(`${BASE_URL}/dashboards/${id}/insights`, { overrides });
  }
}
