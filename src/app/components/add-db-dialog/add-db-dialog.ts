import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-add-db-dialog',
  imports: [
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './add-db-dialog.html',
  styleUrl: './add-db-dialog.scss',
})
export class AddDbDialog {
  private readonly api = inject(ApiService);
  private readonly ref = inject(MatDialogRef<AddDbDialog>);

  readonly name = signal('');
  readonly driver = signal<'mongodb'>('mongodb');
  readonly uri = signal('');
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  submit(): void {
    if (!this.name() || !this.uri()) return;
    this.submitting.set(true);
    this.error.set(null);
    this.api.createConnection({ name: this.name(), driver: this.driver(), uri: this.uri() }).subscribe({
      next: (created) => this.ref.close(created),
      error: (err) => {
        this.error.set(err?.error?.message ?? err?.message ?? 'Could not create connection');
        this.submitting.set(false);
      },
    });
  }

  cancel(): void {
    this.ref.close();
  }
}
