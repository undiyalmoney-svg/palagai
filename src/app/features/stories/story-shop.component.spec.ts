import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { StoryShopComponent } from './story-shop.component';
import { StoryShopService } from './story-shop.service';

describe('StoryShopComponent', () => {
  let fixture: ComponentFixture<StoryShopComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StoryShopComponent],
      providers: [
        provideRouter([]),
        {
          provide: StoryShopService,
          useValue: {
            books: signal([
              {
                id: '1',
                slug: 'moon-well',
                title: 'Moon Well',
                description: 'She lowered a bucket and pulled up a handful of night sky.',
                priceRs: 199,
                published: true,
              },
            ]),
            pay: signal({ ready: false, provider: 'razorpay', currency: 'INR', message: 'not yet' }),
            note: signal(''),
            busy: signal(false),
            loadPublic: async () => undefined,
            checkout: async () => undefined,
            coverSrc: () => '/api/shop/books/1/cover',
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(StoryShopComponent);
    fixture.detectChanges();
  });

  it('shows a cover card, story description and rupee price', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="story-shop"]')).toBeTruthy();
    expect(el.textContent).toMatch(/Moon Well/);
    expect(el.textContent).toMatch(/night sky/);
    expect(el.textContent).toMatch(/₹199/);
    expect(el.querySelector('img')?.getAttribute('alt')).toMatch(/Cover for Moon Well/);
    expect(el.querySelector('.buy')?.hasAttribute('disabled')).toBe(true);
  });
});
