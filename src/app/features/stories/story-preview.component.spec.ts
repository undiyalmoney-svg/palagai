import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { BRASS_LAMP_PREVIEW } from './brass-lamp-preview';
import { StoryPreviewComponent } from './story-preview.component';
import { StoryShopService } from './story-shop.service';

describe('StoryPreviewComponent', () => {
  let fixture: ComponentFixture<StoryPreviewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StoryPreviewComponent],
      providers: [
        provideRouter([{ path: 'stories/:slug', component: StoryPreviewComponent }]),
        {
          provide: StoryShopService,
          useValue: {
            previewBook: signal({
              id: '1',
              slug: 'the-brass-lamp',
              title: 'The Brass Lamp',
              description: 'A short.',
              priceRs: 99,
              published: true,
            }),
            pages: signal(BRASS_LAMP_PREVIEW),
            note: signal(''),
            busy: signal(false),
            loadPreview: async () => undefined,
          },
        },
      ],
    }).compileComponents();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/stories/the-brass-lamp');
    fixture = TestBed.createComponent(StoryPreviewComponent);
    fixture.detectChanges();
  });

  it('sets the first page of the short on the reader', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="story-preview"]')).toBeTruthy();
    expect(el.textContent).toMatch(/Mylapore/);
    expect(el.textContent).toMatch(/1 \/ 5/);
    expect(el.querySelector('[data-testid="story-page"]')?.textContent).toMatch(/old school books/);
  });
});
