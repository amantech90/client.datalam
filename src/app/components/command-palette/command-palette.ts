import { Component, computed, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { ApiService } from '../../services/api.service';
import type { ConnectionPublic } from '../../services/api.types';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: string;
  action: () => void;
}

@Component({
  selector: 'app-command-palette',
  imports: [FormsModule, MatIconModule],
  templateUrl: './command-palette.html',
  styleUrl: './command-palette.scss',
})
export class CommandPalette {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly ref = inject(MatDialogRef<CommandPalette>);

  readonly query = signal('');
  readonly connections = signal<ConnectionPublic[]>([]);
  readonly activeIndex = signal(0);

  readonly items = computed<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    items.push({
      id: 'ask',
      group: 'Ask',
      label: this.query()
        ? `Ask: "${this.query()}"`
        : 'Ask a question in plain English…',
      hint: 'Natural language → SQL',
      icon: 'auto_awesome',
      action: () => this.close(),
    });

    items.push({
      id: 'nav-connections',
      group: 'Navigate',
      label: 'Go to Connections',
      icon: 'storage',
      action: () => { this.router.navigate(['/']); this.close(); },
    });

    for (const c of this.connections()) {
      items.push({
        id: `conn-${c.id}`,
        group: 'Dashboards',
        label: c.name,
        hint: c.driver,
        icon: 'dashboard',
        action: () => { this.router.navigate(['/dashboards', c.id]); this.close(); },
      });
    }

    const q = this.query().toLowerCase().trim();
    if (!q) return items;
    return items.filter((i) =>
      i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q),
    );
  });

  readonly grouped = computed(() => {
    const out: Record<string, PaletteItem[]> = {};
    let idx = 0;
    for (const item of this.items()) {
      (out[item.group] ??= []).push({ ...item, id: `${item.id}__${idx++}` });
    }
    return Object.entries(out).map(([group, items]) => ({ group, items }));
  });

  ngOnInit(): void {
    this.api.listConnections().subscribe({
      next: (rows) => this.connections.set(rows),
      error: () => {},
    });
  }

  onInput(v: string): void {
    this.query.set(v);
    this.activeIndex.set(0);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    const len = this.items().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.activeIndex.set((this.activeIndex() + 1) % len);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.activeIndex.set((this.activeIndex() - 1 + len) % len);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      this.items()[this.activeIndex()]?.action();
    } else if (e.key === 'Escape') {
      this.close();
    }
  }

  isActive(i: PaletteItem): boolean {
    return this.items().indexOf(i) === this.activeIndex();
  }

  flatIndex(i: PaletteItem): number {
    return this.items().indexOf(i);
  }

  selectIndex(idx: number): void {
    this.activeIndex.set(idx);
    this.items()[idx]?.action();
  }

  close(): void {
    this.ref.close();
  }
}
