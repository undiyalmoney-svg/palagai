import { isPlatformBrowser } from '@angular/common';
import { Component, HostListener, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { StoryCoverComponent } from './story-cover.component';
import { paragraphsOf } from './brass-lamp-preview';
import { StoryShopService } from './story-shop.service';

@Component({
  selector: 'app-story-preview',
  standalone: true,
  imports: [RouterLink, StoryCoverComponent],
  templateUrl: './story-preview.component.html',
  styleUrl: './story-preview.component.css',
})
export class StoryPreviewComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  protected readonly shop = inject(StoryShopService);

  protected readonly index = signal(0);
  protected readonly page = computed(() => this.shop.pages()[this.index()] || '');
  protected readonly paras = computed(() => paragraphsOf(this.page()));
  protected readonly last = computed(() => Math.max(this.shop.pages().length - 1, 0));

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const slug = this.route.snapshot.paramMap.get('slug') || '';
    void this.shop.loadPreview(slug);
  }

  protected prev(): void {
    this.index.update((n) => Math.max(0, n - 1));
  }

  protected next(): void {
    this.index.update((n) => Math.min(this.last(), n + 1));
  }

  @HostListener('window:keydown', ['$event'])
  protected onKey(ev: KeyboardEvent): void {
    if (ev.key === 'ArrowLeft') this.prev();
    if (ev.key === 'ArrowRight') this.next();
  }
}
