import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { AngelLiveArmComponent } from './angel-live-arm.component';

describe('AngelLiveArmComponent', () => {
  let fixture: ComponentFixture<AngelLiveArmComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AngelLiveArmComponent],
      providers: [provideHttpClient()],
    }).compileComponents();
    fixture = TestBed.createComponent(AngelLiveArmComponent);
    fixture.detectChanges();
  });

  it('shows Start live for 1 lot Crude Mini on Angel One', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="angel-live-arm"]')).toBeTruthy();
    expect(el.textContent).toMatch(/Live Crude Mini/);
    expect(el.textContent).toMatch(/No Kite/);
    expect(el.querySelector('[data-testid="angel-live-start"]')?.textContent).toMatch(/Start live/);
    expect(el.querySelector('[data-testid="angel-live-confirm"]')).toBeTruthy();
  });
});
