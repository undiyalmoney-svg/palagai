import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { NiftyDeskComponent } from './nifty-desk.component';
import { UiDialogService } from '../../../shared/ui/dialog/ui-dialog.service';
import { KiteFundsService } from '../../../core/services/kite-funds.service';

describe('NiftyDeskComponent', () => {
  let fixture: ComponentFixture<NiftyDeskComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NiftyDeskComponent],
      providers: [
        { provide: UiDialogService, useValue: { confirm: async () => false } },
        {
          provide: KiteFundsService,
          useValue: { funds: signal(null), busy: signal(false), error: signal('') },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(NiftyDeskComponent);
    fixture.detectChanges();
  });

  it('renders the mockup desk without fake P&L', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nifty-desk"]')).toBeTruthy();
    expect(el.textContent).toMatch(/Trading Dashboard|Algo Trading Dashboard/);
    expect(el.textContent).toMatch(/Fixed ₹2,000/);
    expect(el.textContent).not.toMatch(/₹ 2,150/);
  });
});
