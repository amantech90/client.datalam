import { Component, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ApiService } from '../../services/api.service';
import type { AnnotatedSchema, ConnectionPublic, Workspace } from '../../services/api.types';

interface CollectionPick {
  name: string;
  description: string;
  role: string;
  selected: boolean;
}

@Component({
  selector: 'app-workspaces',
  imports: [RouterLink, FormsModule, MatIconModule],
  templateUrl: './workspaces.html',
  styleUrl: './workspaces.scss',
})
export class WorkspacesPage {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly connectionId = signal<string>('');
  readonly connection = signal<ConnectionPublic | null>(null);
  readonly workspaces = signal<Workspace[]>([]);
  readonly annotated = signal<AnnotatedSchema | null>(null);
  readonly loading = signal(true);
  readonly status = signal<'browse' | 'create' | 'creating' | 'error'>('browse');
  readonly errorMessage = signal<string | null>(null);

  // Create-form state
  readonly newName = signal('');
  readonly newDescription = signal('');
  readonly picks = signal<CollectionPick[]>([]);
  readonly selectedCount = computed(() => this.picks().filter((p) => p.selected).length);

  ngOnInit(): void {
    const cid = this.route.snapshot.paramMap.get('connectionId');
    if (!cid) return;
    this.connectionId.set(cid);
    this.api.listConnections().subscribe((rows) => {
      this.connection.set(rows.find((r) => r.id === cid) ?? null);
    });
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    this.api.listWorkspaces(this.connectionId()).subscribe({
      next: (rows) => {
        this.workspaces.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  startCreate(): void {
    this.errorMessage.set(null);
    this.newName.set('');
    this.newDescription.set('');
    if (!this.annotated()) {
      this.loading.set(true);
      this.api.getAnnotatedSchema(this.connectionId()).subscribe({
        next: (a) => {
          this.annotated.set(a);
          this.picks.set(a.collections.map((c) => ({
            name: c.name,
            description: c.description ?? '',
            role: c.role,
            selected: false,
          })));
          this.loading.set(false);
          this.status.set('create');
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.message ?? err?.message ?? 'Could not load schema');
          this.loading.set(false);
          this.status.set('error');
        },
      });
    } else {
      this.status.set('create');
    }
  }

  togglePick(name: string): void {
    this.picks.update((rows) =>
      rows.map((r) => (r.name === name ? { ...r, selected: !r.selected } : r)),
    );
  }

  cancelCreate(): void {
    this.status.set('browse');
  }

  submitCreate(): void {
    if (!this.newName().trim() || this.selectedCount() === 0) return;
    const collections = this.picks().filter((p) => p.selected).map((p) => p.name);
    this.status.set('creating');
    this.errorMessage.set(null);
    this.api.createWorkspace(this.connectionId(), {
      name: this.newName().trim(),
      description: this.newDescription().trim() || undefined,
      collections,
    }).subscribe({
      next: (ws) => this.router.navigate(['/workspaces', ws.id]),
      error: (err) => {
        this.errorMessage.set(err?.error?.message ?? err?.message ?? 'Could not create workspace');
        this.status.set('create');
      },
    });
  }

  openWorkspace(ws: Workspace): void {
    this.router.navigate(['/workspaces', ws.id]);
  }
}
