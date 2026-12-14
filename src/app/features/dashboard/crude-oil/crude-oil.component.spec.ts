import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { CrudeOilComponent } from './crude-oil.component';

describe('CrudeOilComponent', () => {
  let fixture: ComponentFixture<CrudeOilComponent>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CrudeOilComponent],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(CrudeOilComponent);
    fixture.detectChanges();
  });

  it('is Crude Mini live only on Arise', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(fixture.nativeElement.querySelector('[data-testid="crude-oil-page"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-arm"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-now"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-manager"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-ticket"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-ticket"] table')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-ticket-charges"]')?.textContent).toMatch(
      /Angel ₹40/,
    );
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-manager-entry"]')?.textContent).toMatch(
      /Entry suggest|Hunt|Start live|CE/,
    );
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-path"]')?.textContent).toMatch(/Path/);
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-scout"]')?.textContent).toMatch(/Scout/);
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-skeptic"]')?.textContent).toMatch(/Skeptic/);
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-pay"]')?.textContent).toMatch(/Pay/);
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-judge"]')?.textContent).toMatch(/Judge/);
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-improve"]')?.textContent).toMatch(/Improve/);
    expect(fixture.nativeElement.querySelector('[data-testid="angel-live-exit"]')?.textContent).toMatch(/Exit/);
    expect(text).toMatch(/Start live/);
    expect(text).toMatch(/Arise/);
    expect(text).toMatch(/Crude Mini/);
    expect(text).not.toMatch(/Bank Nifty/);
    expect(text).not.toMatch(/Nifty 50/);
    expect(text).not.toMatch(/Sensex/);
    expect(text).not.toMatch(/HDFC Bank/);
    expect(text).not.toMatch(/Reliance/);
    expect(text).not.toMatch(/needs Token/);
    expect(text).not.toMatch(/Live Kite/);
    expect(fixture.nativeElement.querySelector('[data-testid="paper-live-kite"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="paper-live-book-bank"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="paper-live-book-nifty"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="book-bank"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="book-nifty"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="book-sensex"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="book-reliance"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="book-crude"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="live-paper-fills"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="paper-hunt"]')).toBeNull();
    expect(fixture.componentInstance['paper'].liveBooks().crude).toBe(true);
    expect(fixture.componentInstance['paper'].liveBooks().nifty).toBe(false);
    expect(fixture.componentInstance['paper'].liveBooks().bank).toBe(false);
    expect(fixture.componentInstance['paper'].liveArmed()).toBe(false);
  });

  it('does not ask for a Kite token on Arise', () => {
    const paper = fixture.componentInstance['paper'];
    paper.session.set({ ...paper.session(), kiteError: 'Kite fetch failed' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).not.toMatch(/needs Token/);
    expect(fixture.nativeElement.querySelector('[data-testid="crude-now-badge"]')?.textContent).not.toMatch(/needs Token/);
  });
});
