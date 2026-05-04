import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from '../../services/api.service';
import type { ConnectionPublic } from '../../services/api.types';
import { AddDbDialog } from '../../components/add-db-dialog/add-db-dialog';

@Component({
  selector: 'app-home',
  imports: [DatePipe, MatButtonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  readonly connections = signal<ConnectionPublic[]>([]);
  readonly loading = signal(false);

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    this.api.listConnections().subscribe({
      next: (rows) => {
        this.connections.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  openAddDialog(): void {
    const ref = this.dialog.open(AddDbDialog);
    ref.afterClosed().subscribe((created?: ConnectionPublic) => {
      if (created) this.refresh();
    });
  }

  openConnection(c: ConnectionPublic): void {
    // Land on the workspaces picker. The page handles "no workspaces yet" with a CTA.
    this.router.navigate(['/connections', c.id, 'workspaces']);
  }
}
