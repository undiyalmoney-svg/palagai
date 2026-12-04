import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { LoginComponent } from './login.component';

@Component({ standalone: true, template: '' })
class StubPageComponent {}

describe('LoginComponent desk resume', () => {
  it('renders the dark desk login, not the old Material card', async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([{ path: 'login', component: LoginComponent }]),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => false,
            isPublic: () => false,
            currentUser: () => null,
            ensureHydratedFromStorage: () => false,
            hasModule: () => false,
            login: async () => ({ ok: false, message: 'no' }),
            refreshMe: async () => false,
            logout: () => undefined,
          },
        },
      ],
    }).compileComponents();
    const fixture: ComponentFixture<LoginComponent> = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toMatch(/Palagai/);
    expect(el.querySelector('.ui-btn-primary')?.textContent).toMatch(/Sign in/);
    expect(el.querySelector('mat-form-field')).toBeNull();
    expect(el.querySelector('[data-testid="login-theme-toggle"]')).toBeTruthy();
  });

  it('continues a signed-in owner to the desk in returnUrl', async () => {
    const user = {
      id: '1',
      username: 'Devil',
      role: 'owner',
      modules: ['token', 'test'],
    };
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([
          { path: 'login', component: LoginComponent },
          { path: 'dashboard/order-test', component: StubPageComponent },
          { path: 'dashboard/get-token', component: StubPageComponent },
        ]),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            isPublic: () => false,
            currentUser: () => user,
            ensureHydratedFromStorage: () => true,
            hasModule: () => true,
            login: async () => ({ ok: true }),
            refreshMe: async () => true,
            logout: () => undefined,
          },
        },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/login?returnUrl=%2Fdashboard%2Forder-test');
    const fixture: ComponentFixture<LoginComponent> = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    fixture.componentInstance['resumeDeskIfPossible']();
    await fixture.whenStable();
    expect(router.url).toBe('/dashboard/order-test');
  });
});
