import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { AdminBooksPageComponent } from './admin-books-page.component';
import { StoryShopService } from '../stories/story-shop.service';

describe('AdminBooksPageComponent', () => {
  let fixture: ComponentFixture<AdminBooksPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminBooksPageComponent],
      providers: [
        {
          provide: StoryShopService,
          useValue: {
            adminBooks: signal([]),
            pay: signal({
              ready: false,
              provider: 'razorpay',
              currency: 'INR',
              message: 'Razorpay keys are not on the droplet yet. Catalog and admin still work.',
            }),
            note: signal(''),
            busy: signal(false),
            loadAdmin: async () => undefined,
            coverSrc: () => '',
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminBooksPageComponent);
    fixture.detectChanges();
  });

  it('requires cover card, story description, PDF and rupee price', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="admin-books"]')?.textContent).toMatch(/Cover card/);
    expect(el.textContent).toMatch(/Story description/);
    expect(el.textContent).toMatch(/First five pages/);
    expect(el.textContent).toMatch(/Story PDF/);
    expect(el.textContent).toMatch(/Price \(₹\)/);
    expect(el.querySelector('[data-testid="admin-pay-status"]')?.textContent).toMatch(/Razorpay/);
  });
});
