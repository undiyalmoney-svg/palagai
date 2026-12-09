import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { AngelConnectComponent } from './angel-connect.component';

describe('AngelConnectComponent', () => {
  let fixture: ComponentFixture<AngelConnectComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AngelConnectComponent],
      providers: [provideHttpClient()],
    }).compileComponents();
    fixture = TestBed.createComponent(AngelConnectComponent);
    fixture.detectChanges();
  });

  it('shows both Angel books on one page so they can stay connected together', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="angel-live-arm"]')?.textContent).toMatch(/Live Crude Mini/);
    expect(el.querySelector('[data-testid="angel-live-start"]')?.textContent).toMatch(/Start live/);
    expect(el.textContent).toMatch(/stay connected together/i);
    expect(el.textContent).toMatch(/only the 6-digit TOTP/i);
    expect(el.querySelector('[data-testid="angel-pill-mine"]')?.textContent).toMatch(/My Angel One/);
    expect(el.querySelector('[data-testid="angel-pill-wife"]')?.textContent).toMatch(/Wife's Angel One/);
    const cards = el.querySelectorAll('.ac-card');
    expect(cards.length).toBeGreaterThanOrEqual(2);
    expect(el.querySelector('[data-testid="angel-busy"]')?.textContent).toMatch(/Talking to Angel One/);
  });
});
