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
                slug: 'the-brass-lamp',
                title: 'The Brass Lamp',
                description: 'Meera finds a small brass lamp in a Mylapore window.',
                priceRs: 99,
                published: true,
                previewCount: 5,
              },
            ]),
            pay: signal({ ready: false, provider: 'razorpay', currency: 'INR', message: 'not yet' }),
            note: signal(''),
            busy: signal(false),
            loadPublic: async () => undefined,
            coverSrc: () => '/api/shop/books/1/cover',
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(StoryShopComponent);
    fixture.detectChanges();
  });

  it('opens the featured story as a five-page preview, not a buy button', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="story-shop"]')).toBeTruthy();
    expect(el.textContent).toMatch(/The Brass Lamp/);
    expect(el.textContent).toMatch(/Mylapore/);
    expect(el.textContent).toMatch(/₹99/);
    expect(el.textContent).toMatch(/Read the first five pages/);
    expect(el.querySelector('[data-testid="read-preview"]')?.getAttribute('href')).toBe('/stories/the-brass-lamp');
    expect(el.querySelector('.buy')).toBeNull();
    expect(el.querySelector('img')).toBeNull();
  });
});
