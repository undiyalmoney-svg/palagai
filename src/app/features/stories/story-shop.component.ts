import { isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoryCoverComponent } from './story-cover.component';
import { StoryShopService } from './story-shop.service';

@Component({
  selector: 'app-story-shop',
  standalone: true,
  imports: [RouterLink, StoryCoverComponent],
  templateUrl: './story-shop.component.html',
  styleUrl: './story-shop.component.css',
})
export class StoryShopComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly shop = inject(StoryShopService);
  protected readonly featured = computed(() => this.shop.books()[0] || null);
  protected readonly rest = computed(() => this.shop.books().slice(1));

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) void this.shop.loadPublic();
  }

  protected rupees(n: number): string {
    return `₹${n.toLocaleString('en-IN')}`;
  }
}
