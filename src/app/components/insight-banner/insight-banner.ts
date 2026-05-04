import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { SectionInsight } from '../../services/api.types';

@Component({
  selector: 'app-insight-banner',
  imports: [MatIconModule],
  templateUrl: './insight-banner.html',
  styleUrl: './insight-banner.scss',
})
export class InsightBanner {
  @Input({ required: true }) insight!: SectionInsight;
}
