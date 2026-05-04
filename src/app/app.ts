import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { Router, RouterOutlet, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { filter } from 'rxjs/operators';
import { CommandPalette } from './components/command-palette/command-palette';
import { NlQueryBar } from './components/nl-query-bar/nl-query-bar';
import { AuthService } from './services/auth.service';

const AUTH_ROUTES = ['/login', '/signup'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule, NlQueryBar],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly sidebarOpen = signal(true);
  private readonly currentUrl = signal(this.router.url);

  // Don't render the app shell (sidebar + NL bar) on auth pages.
  readonly showShell = computed(() => !AUTH_ROUTES.some((p) => this.currentUrl().startsWith(p)));

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe((e) => this.currentUrl.set((e as NavigationEnd).urlAfterRedirects));
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
  }

  openPalette(): void {
    this.dialog.open(CommandPalette, {
      width: '640px',
      maxWidth: '95vw',
      panelClass: 'dl-palette-panel',
      backdropClass: 'dl-palette-backdrop',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      position: { top: '15vh' },
    });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.openPalette();
    }
  }
}
