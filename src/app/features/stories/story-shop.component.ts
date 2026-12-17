import { isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoryBook, StoryShopService } from './story-shop.service';

@Component({
  selector: 'app-story-shop',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './story-shop.component.html',
  styleUrl: './story-shop.component.css',
})
export class StoryShopComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly shop = inject(StoryShopService);

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) void this.shop.loadPublic();
  }

  protected rupees(n: number): string {
    return `₹${n.toLocaleString('en-IN')}`;
  }

  protected buy(book: StoryBook): void {
    void this.shop.checkout(book);
  }
}
