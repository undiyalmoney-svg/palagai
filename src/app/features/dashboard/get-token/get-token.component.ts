import { Component, PLATFORM_ID, afterNextRender, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { buildKiteChecksum, sanitizeKiteCredential } from '../../../core/utils/sha256.util';
import { extractKiteApiError } from '../../../core/utils/kite-error.util';
import { KiteCredentialsService } from '../../../core/kite/kite-credentials.service';
import { KiteApiService } from '../../../core/kite/kite-api.service';
import { KiteSessionService, KiteSession } from '../../../core/kite/kite-session.service';
import { AuthService } from '../../../core/auth/auth.service';
import { KiteFundsService } from '../../../core/services/kite-funds.service';
import {
  captureKiteRequestTokenFromLocation,
  clearPendingKiteRequestToken,
  consumeKiteRequestToken,
  peekKiteRequestToken,
  setKiteBoundUsername,
  stashKiteRequestToken,
} from '../../../core/kite/kite-request-token.util';
import { environment } from '../../../../environments/environment';
import { AngelApiService } from '../../../core/angel/angel-api.service';
import {
  captureAngelCallbackFromLocation,
  consumeAngelCallback,
  peekAngelPrepare,
  stashAngelPrepare,
} from '../../../core/angel/angel-callback.util';

const KITE_LOGIN_URL = 'https://kite.zerodha.com/connect/login?v=3&api_key=';

interface CopyOption {
  id: string;
  label: string;
  value: string;
  hint: string;
}

@Component({
  selector: 'app-get-token',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './get-token.component.html',
  styleUrl: './get-token.component.css',
})
export class GetTokenComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly kiteApiService = inject(KiteApiService);
  private readonly kiteCredentialsService = inject(KiteCredentialsService);
  private readonly kiteSessionService = inject(KiteSessionService);
  private readonly authService = inject(AuthService);
  private readonly kiteFunds = inject(KiteFundsService);
  protected readonly angel = inject(AngelApiService);

  protected readonly isRedirecting = signal(false);
  protected readonly isGeneratingChecksum = signal(false);
  protected readonly isExchangingToken = signal(false);
  protected readonly isSavingCredentials = signal(false);
  protected readonly isEditingCredentials = signal(false);
  protected readonly hasStoredCredentials = signal(false);
  protected readonly hideApiSecret = signal(true);
  protected readonly credentialsSaveMessage = signal('');
  protected readonly checksumResult = signal('');
  protected readonly tokenExchangeResult = signal('');
  protected readonly tokenExchangeError = signal('');
  protected readonly sessionSavedMessage = signal('');
  protected readonly hideAccessToken = signal(true);
  protected readonly autoExchangeNote = signal('');
  protected readonly copyMessage = signal('');
  protected readonly selectedCopyId = signal('redirect-prod');
  protected readonly assignedApiKey = signal('');
  protected readonly publicPushBusy = signal(false);
  protected readonly publicPushMessage = signal('');

  private readonly allCopyOptions: CopyOption[] = [
    {
      id: 'public-ip',
      label: 'Public IP (order backend)',
      value: environment.orderEgressIp || '168.144.28.89',
      hint: 'Whitelist this IP in Kite Connect → API → IP whitelist',
    },
    {
      id: 'redirect-prod',
      label: 'Redirect URL (production)',
      value: 'https://palagai.app/kite-callback',
      hint: 'Add as Redirect URL in Kite developer app (required)',
    },
    {
      id: 'angel-redirect-prod',
      label: 'Angel Redirect URL (production)',
      value: 'https://palagai.app/angel-callback',
      hint: 'Add as Redirect URL on each Angel SmartAPI app (Login with Angel One)',
    },
    {
      id: 'angel-redirect-local',
      label: 'Angel Redirect URL (local)',
      value: 'http://localhost:4200/angel-callback',
      hint: 'Local ng serve — must match the SmartAPI app redirect for local tests',
    },
    {
      id: 'redirect-local',
      label: 'Redirect URL (local)',
      value: 'http://localhost:4200/kite-callback',
      hint: 'Local ng serve — must match Kite app redirect for local tests',
    },
    {
      id: 'redirect-prod-legacy',
      label: 'Redirect URL (legacy get-token)',
      value: 'https://palagai.app/dashboard/get-token',
      hint: 'Old URL still works — prefer /kite-callback',
    },
    {
      id: 'page-url',
      label: 'This page URL',
      value: '',
      hint: 'Current browser address (filled on load)',
    },
  ];

  /** Owner (Devil) sees static IP; customers do not. */
  protected readonly copyOptions = computed(() => {
    const isDevil = this.authService.currentUser()?.role === 'owner';
    return this.allCopyOptions.filter((o) => isDevil || o.id !== 'public-ip');
  });

  protected readonly selectedCopyOption = computed(() => {
    const opts = this.copyOptions();
    const id = this.selectedCopyId();
    const opt = opts.find((o) => o.id === id) ?? opts[0]!;
    if (opt.id === 'page-url') {
      const href =
        isPlatformBrowser(this.platformId) && typeof window !== 'undefined'
          ? (window.location.href.split('?')[0] ?? window.location.origin)
          : 'https://palagai.app/kite-callback';
      return { ...opt, value: href };
    }
    return opt;
  });

  protected readonly isOwner = computed(
    () => this.authService.currentUser()?.role === 'owner',
  );

  protected readonly todaySession = computed(() => {
    const session = this.kiteSessionService.storedSession();
    if (!session || !this.isSessionFromToday(session)) {
      return null;
    }
    return session;
  });

  protected readonly credentialsForm = this.formBuilder.nonNullable.group({
    apiKey: ['', [Validators.required, Validators.pattern(/\S+/)]],
    apiSecret: ['', [Validators.required, Validators.pattern(/\S+/)]],
  });

  protected readonly step1Form = this.formBuilder.nonNullable.group({
    apiKey: ['', [Validators.required, Validators.pattern(/\S+/)]],
  });

  protected readonly step2Form = this.formBuilder.nonNullable.group({
    apiKey: ['', [Validators.required, Validators.pattern(/\S+/)]],
    requestToken: ['', [Validators.required, Validators.pattern(/\S+/)]],
    apiSecret: ['', [Validators.required, Validators.pattern(/\S+/)]],
  });

  protected readonly step3Form = this.formBuilder.nonNullable.group({
    apiKey: ['', [Validators.required, Validators.pattern(/\S+/)]],
    requestToken: ['', [Validators.required, Validators.pattern(/\S+/)]],
    checksum: ['', [Validators.required, Validators.pattern(/\S+/)]],
  });

  /** Local/dev: paste access token without Kite redirect. */
  protected readonly manualTokenForm = this.formBuilder.nonNullable.group({
    apiKey: ['', [Validators.required, Validators.pattern(/\S+/)]],
    accessToken: ['', [Validators.required, Validators.pattern(/\S+/)]],
  });

  protected readonly manualTokenMessage = signal('');
  protected readonly manualTokenError = signal('');
  protected readonly hideManualAccessToken = signal(true);

  private readonly angelForms: Record<string, FormGroup> = {};
  protected readonly cloneForm = this.formBuilder.nonNullable.group({
    lots: ['1'],
    stopRs: ['1000'],
    targetRs: ['2150'],
  });

  private makeAngelForm() {
    return this.formBuilder.nonNullable.group({
      label: [''],
      apiKey: [''],
      clientcode: [''],
      pin: [''],
      totp: [''],
      totpSecret: [''],
      lossRs: [''],
      gainRs: [''],
    });
  }

  protected angelForm(id: string) {
    if (!this.angelForms[id]) {
      const acc = this.angel.view().accounts.find((a) => a.id === id);
      const form = this.makeAngelForm();
      form.patchValue({
        label: acc?.label || '',
        lossRs: acc?.lossRs ? String(acc.lossRs) : '',
        gainRs: acc?.gainRs ? String(acc.gainRs) : '',
      });
      this.angelForms[id] = form;
    }
    return this.angelForms[id];
  }

  constructor() {
    // Browser-only: load DB key → localStorage/UI first, then auto-exchange redirect token.
    afterNextRender(() => {
      void this.bootAndMaybeExchange();
      void this.angel.refresh().then(() => {
        this.syncCloneForm();
        void this.finishAngelCallback();
      });
    });
  }

  /** Refresh /me, sync Admin API key into localStorage + forms, then exchange Kite redirect if any. */
  private async bootAndMaybeExchange(): Promise<void> {
    await this.bootCredentials();
    const stored = this.kiteCredentialsService.reloadForActiveUser();
    const apiKey =
      this.assignedApiKey() ||
      stored?.apiKey ||
      sanitizeKiteCredential(this.credentialsForm.controls.apiKey.value) ||
      '';
    const apiSecret =
      stored?.apiSecret ||
      sanitizeKiteCredential(this.credentialsForm.controls.apiSecret.value) ||
      '';
    await this.bootstrapFromKiteRedirect(apiKey, apiSecret);
  }

  private async bootCredentials(): Promise<void> {
    this.authService.ensureHydratedFromStorage();
    await this.authService.refreshMe();
    const u = this.authService.currentUser();
    if (u?.id) {
      // Guarantees scoped localStorage keys before we save / exchange.
      this.kiteCredentialsService.bindSiteUser(u.id);
      this.kiteSessionService.bindSiteUser(u.id);
    }

    const fromAdmin = String(u?.kiteApiKey || '').trim();
    this.assignedApiKey.set(fromAdmin);

    if (u?.role === 'owner') {
      this.selectedCopyId.set('public-ip');
    } else {
      this.selectedCopyId.set('redirect-prod');
    }

    let stored = this.kiteCredentialsService.reloadForActiveUser();

    // Admin-assigned key from DB → localStorage (keep existing secret).
    if (fromAdmin && stored?.apiSecret) {
      if (stored.apiKey !== fromAdmin) {
        this.kiteCredentialsService.saveCredentials({
          apiKey: fromAdmin,
          apiSecret: stored.apiSecret,
        });
        stored = this.kiteCredentialsService.getCredentials();
      }
    }

    this.hasStoredCredentials.set(stored !== null);

    if (stored) {
      const apiKey = fromAdmin || stored.apiKey;
      const apiSecret = stored.apiSecret;
      this.credentialsForm.patchValue({ apiKey, apiSecret });
      this.prefillStepForms(apiKey, apiSecret);
      this.manualTokenForm.patchValue({ apiKey });
      this.setCredentialsFormEditable(false);
      this.isEditingCredentials.set(false);
    } else if (fromAdmin) {
      this.credentialsForm.patchValue({ apiKey: fromAdmin, apiSecret: '' });
      this.prefillStepForms(fromAdmin, '');
      this.manualTokenForm.patchValue({ apiKey: fromAdmin });
      this.setCredentialsFormEditable(true);
      this.isEditingCredentials.set(true);
    } else {
      this.setCredentialsFormEditable(true);
      this.isEditingCredentials.set(true);
    }
  }

  protected async onCopySelected(): Promise<void> {
    const value = this.selectedCopyOption().value?.trim();
    if (!value || !isPlatformBrowser(this.platformId)) {
      this.copyMessage.set('Nothing to copy.');
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      this.copyMessage.set(`Copied: ${value}`);
    } catch {
      this.copyMessage.set('Copy failed — select the value and copy manually.');
    }
  }

  protected onEditCredentials(): void {
    this.isEditingCredentials.set(true);
    this.credentialsSaveMessage.set('');
    this.setCredentialsFormEditable(true);
  }

  protected onCancelEditCredentials(): void {
    const stored = this.kiteCredentialsService.getCredentials();
    if (!stored) {
      return;
    }

    this.credentialsForm.patchValue(stored);
    this.credentialsSaveMessage.set('');
    this.isEditingCredentials.set(false);
    this.setCredentialsFormEditable(false);
  }

  protected async onSaveCredentials(): Promise<void> {
    if (this.credentialsForm.invalid) {
      this.credentialsForm.markAllAsTouched();
      return;
    }

    const { apiKey, apiSecret } = this.credentialsForm.getRawValue();
    this.isSavingCredentials.set(true);
    this.credentialsSaveMessage.set('');

    try {
      this.authService.ensureHydratedFromStorage();
      const u = this.authService.currentUser();
      if (u?.id) {
        this.kiteCredentialsService.bindSiteUser(u.id);
      }
      this.kiteCredentialsService.saveCredentials({ apiKey, apiSecret });
      this.hasStoredCredentials.set(true);
      this.prefillStepForms(apiKey.trim(), apiSecret.trim());
      this.manualTokenForm.patchValue({ apiKey: apiKey.trim() });
      this.isEditingCredentials.set(false);
      this.setCredentialsFormEditable(false);
      this.credentialsSaveMessage.set('API credentials saved locally for this Palagai user.');

      // If Kite redirect already dropped a request_token, exchange now.
      const pending =
        peekKiteRequestToken() ||
        sanitizeKiteCredential(this.step2Form.controls.requestToken.value);
      if (pending) {
        stashKiteRequestToken(pending);
        this.tokenExchangeError.set('');
        await this.bootstrapFromKiteRedirect(apiKey.trim(), apiSecret.trim());
      }
    } catch (err) {
      this.hasStoredCredentials.set(false);
      this.isEditingCredentials.set(true);
      this.setCredentialsFormEditable(true);
      this.credentialsSaveMessage.set(
        err instanceof Error ? err.message : 'Could not save API credentials.',
      );
    } finally {
      this.isSavingCredentials.set(false);
    }
  }

  protected onRedirect(): void {
    if (this.step1Form.invalid) {
      this.step1Form.markAllAsTouched();
      return;
    }

    // Fresh Kite login — drop pending request_token + old access token to avoid mix-ups.
    clearPendingKiteRequestToken();
    this.kiteSessionService.clearSession();
    this.sessionSavedMessage.set('');
    this.tokenExchangeResult.set('');
    this.tokenExchangeError.set('');
    this.autoExchangeNote.set('');

    const apiKey = sanitizeKiteCredential(this.step1Form.controls.apiKey.value);
    this.isRedirecting.set(true);
    window.location.href = `${KITE_LOGIN_URL}${encodeURIComponent(apiKey)}`;
  }

  protected async onGenerateChecksum(): Promise<void> {
    if (this.step2Form.invalid) {
      this.step2Form.markAllAsTouched();
      return;
    }

    const { apiKey, requestToken, apiSecret } = this.step2Form.getRawValue();
    const trimmedApiKey = sanitizeKiteCredential(apiKey);
    const trimmedRequestToken = sanitizeKiteCredential(requestToken);
    const trimmedApiSecret = sanitizeKiteCredential(apiSecret);

    this.isGeneratingChecksum.set(true);
    this.tokenExchangeResult.set('');
    this.tokenExchangeError.set('');

    try {
      const checksum = await buildKiteChecksum(
        trimmedApiKey,
        trimmedRequestToken,
        trimmedApiSecret,
      );
      this.checksumResult.set(checksum);
      this.step3Form.patchValue({
        apiKey: trimmedApiKey,
        requestToken: trimmedRequestToken,
        checksum,
      });
    } catch {
      this.checksumResult.set('');
      this.tokenExchangeError.set('Failed to generate checksum. Please try again.');
    } finally {
      this.isGeneratingChecksum.set(false);
    }
  }

  protected onExchangeToken(): void {
    if (this.step3Form.invalid) {
      this.step3Form.markAllAsTouched();
      return;
    }

    const { apiKey, requestToken, checksum } = this.step3Form.getRawValue();
    const apiSecret =
      sanitizeKiteCredential(this.step2Form.controls.apiSecret.value) ||
      this.kiteCredentialsService.getCredentials()?.apiSecret ||
      '';
    this.exchangeToken(
      sanitizeKiteCredential(apiKey),
      sanitizeKiteCredential(requestToken),
      sanitizeKiteCredential(checksum),
      apiSecret,
    );
  }

  protected onSaveManualAccessToken(): void {
    if (this.manualTokenForm.invalid) {
      this.manualTokenForm.markAllAsTouched();
      return;
    }

    const { apiKey, accessToken } = this.manualTokenForm.getRawValue();
    this.manualTokenMessage.set('');
    this.manualTokenError.set('');

    const saved = this.kiteSessionService.saveManualAccessToken({
      apiKey: sanitizeKiteCredential(apiKey),
      accessToken: sanitizeKiteCredential(accessToken),
    });

    if (!saved) {
      this.manualTokenError.set('Could not save — check API key and access token.');
      return;
    }

    const siteUser = this.authService.currentUser();
    if (siteUser?.username) {
      setKiteBoundUsername(siteUser.username);
    }

    this.manualTokenMessage.set(
      'Access token saved locally. Trade Desk and Order Test are ready — no redirect needed.',
    );
  }

  private async bootstrapFromKiteRedirect(
    apiKey?: string,
    apiSecret?: string,
  ): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    captureKiteRequestTokenFromLocation();
    const queryToken = this.route.snapshot.queryParamMap.get('request_token')?.trim();
    if (queryToken) {
      stashKiteRequestToken(queryToken);
    }

    // Peek first — only consume when we actually start the exchange.
    // Otherwise a missing secret would burn a one-time request_token.
    const requestToken =
      peekKiteRequestToken() ||
      sanitizeKiteCredential(this.step2Form.controls.requestToken.value);
    if (!requestToken) {
      return;
    }

    this.step2Form.patchValue({ requestToken });
    this.step3Form.patchValue({ requestToken });

    const key = sanitizeKiteCredential(
      apiKey ||
        this.assignedApiKey() ||
        this.kiteCredentialsService.getCredentials()?.apiKey ||
        this.credentialsForm.controls.apiKey.value ||
        '',
    );
    const secret = sanitizeKiteCredential(
      apiSecret ||
        this.kiteCredentialsService.getCredentials()?.apiSecret ||
        this.credentialsForm.controls.apiSecret.value ||
        '',
    );

    if (!key || !secret) {
      stashKiteRequestToken(requestToken);
      this.isEditingCredentials.set(true);
      this.setCredentialsFormEditable(true);
      if (key) {
        this.credentialsForm.patchValue({ apiKey: key });
        this.prefillStepForms(key, '');
      }
      this.autoExchangeNote.set('');
      this.tokenExchangeError.set(
        !key && !secret
          ? 'Kite code captured, but API Key + Secret are missing. Paste both above → Save — exchange will retry automatically (don’t click Kite Login again).'
          : !secret
            ? `Kite code captured · API Key ready (${key.slice(0, 4)}…) but Secret is missing. Paste API Secret above → Save — exchange retries automatically.`
            : 'Kite code captured, but API Key is missing. Save credentials above — exchange retries automatically.',
      );
      return;
    }

    // Ready to exchange — consume pending token now.
    consumeKiteRequestToken();
    this.autoExchangeNote.set(
      'Captured request_token from Kite redirect. Exchanging for access token…',
    );
    this.tokenExchangeError.set('');

    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {},
      replaceUrl: true,
    });

    try {
      this.isGeneratingChecksum.set(true);
      const checksum = await buildKiteChecksum(key, requestToken, secret);
      this.checksumResult.set(checksum);
      this.step2Form.patchValue({
        apiKey: key,
        apiSecret: secret,
        requestToken,
      });
      this.step3Form.patchValue({
        apiKey: key,
        requestToken,
        checksum,
      });
      this.isGeneratingChecksum.set(false);
      this.exchangeToken(key, requestToken, checksum, secret);
    } catch {
      this.isGeneratingChecksum.set(false);
      this.autoExchangeNote.set('');
      // Keep token for one retry after user fixes credentials.
      stashKiteRequestToken(requestToken);
      this.tokenExchangeError.set('Failed to generate checksum from redirect token.');
    }
  }

  private exchangeToken(
    apiKey: string,
    requestToken: string,
    checksum: string,
    apiSecret: string,
  ): void {
    this.isExchangingToken.set(true);
    this.tokenExchangeResult.set('');
    this.tokenExchangeError.set('');
    this.sessionSavedMessage.set('');

    this.kiteApiService
      .exchangeSessionToken({
        apiKey,
        requestToken,
        checksum,
        apiSecret,
      })
      .subscribe({
        next: (response) => {
          this.tokenExchangeResult.set(JSON.stringify(response, null, 2));
          const siteUser = this.authService.currentUser();
          if (!siteUser?.id) {
            this.tokenExchangeError.set(
              'Kite OK, but Palagai user id is missing — cannot save access token. Sign in again.',
            );
            this.autoExchangeNote.set('');
            this.isExchangingToken.set(false);
            return;
          }
          this.kiteCredentialsService.bindSiteUser(siteUser.id);
          this.kiteSessionService.bindSiteUser(siteUser.id);
          const saved = this.kiteSessionService.saveFromTokenResponse(response);
          if (saved) {
            if (siteUser.username) {
              setKiteBoundUsername(siteUser.username);
            }
            const creds = this.kiteCredentialsService.getCredentials();
            const sessionApiKey =
              this.kiteSessionService.getSession()?.data.api_key?.trim() || '';
            if (creds?.apiSecret && sessionApiKey) {
              this.kiteCredentialsService.saveCredentials({
                apiKey: sessionApiKey,
                apiSecret: creds.apiSecret,
              });
              this.hasStoredCredentials.set(true);
              this.prefillStepForms(sessionApiKey, creds.apiSecret);
              this.credentialsForm.patchValue({
                apiKey: sessionApiKey,
                apiSecret: creds.apiSecret,
              });
              this.setCredentialsFormEditable(false);
              this.isEditingCredentials.set(false);
            }
            this.sessionSavedMessage.set(
              `Access token saved locally as palagai_kite_session:${siteUser.id}`,
            );
            this.autoExchangeNote.set('Kite login complete.');
            void this.pushTokenToLiveServer();
          } else {
            this.tokenExchangeError.set(
              'Kite responded but access token was not saved to localStorage. Check the JSON below, then try again.',
            );
            this.autoExchangeNote.set('');
          }
          this.isExchangingToken.set(false);
        },
        error: (error) => {
          const kiteMessage = extractKiteApiError(error, 'session/token');
          let hint = '';
          if (/invalid or has expired|TokenException/i.test(kiteMessage)) {
            hint =
              ' Request tokens are one-time and expire in a few minutes — click Step 1 Login again for a fresh token.';
          } else if (/checksum/i.test(kiteMessage)) {
            hint =
              ' Re-save your API Key and API Secret from the Kite developer console (must be the matching pair), then login again.';
          }
          this.tokenExchangeError.set(`${kiteMessage}.${hint}`.replace(/\.\./g, '.'));
          this.autoExchangeNote.set('');
          this.isExchangingToken.set(false);
        },
      });
  }

  private prefillStepForms(apiKey: string, apiSecret: string): void {
    this.step1Form.patchValue({ apiKey });
    this.step2Form.patchValue({ apiKey, apiSecret });
    this.step3Form.patchValue({ apiKey });
    this.manualTokenForm.patchValue({ apiKey });
  }

  private setCredentialsFormEditable(editable: boolean): void {
    if (editable) {
      this.credentialsForm.enable({ emitEvent: false });
    } else {
      this.credentialsForm.disable({ emitEvent: false });
    }
  }

  protected formatSessionTime(session: KiteSession): string {
    const raw = session.data.login_time ?? session.savedAt;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) {
      return raw;
    }
    return date.toLocaleString();
  }

  private isSessionFromToday(session: KiteSession): boolean {
    const raw = session.data.login_time ?? session.savedAt;
    const sessionDate = new Date(raw);
    if (Number.isNaN(sessionDate.getTime())) {
      return true;
    }
    return sessionDate.toDateString() === new Date().toDateString();
  }

  protected async pushPublicView(): Promise<void> {
    this.publicPushBusy.set(true);
    this.publicPushMessage.set('');
    const out = await this.kiteFunds.pushPublicToken();
    this.publicPushMessage.set(out.message);
    this.publicPushBusy.set(false);
  }

  protected async angelLogin(id: string): Promise<void> {
    const form = this.angelForm(id);
    const v = form.getRawValue();
    await this.angel.login(id, {
      label: v.label.trim(),
      apiKey: v.apiKey.trim(),
      clientcode: v.clientcode.trim(),
      pin: v.pin.trim(),
      totp: v.totp.trim(),
      totpSecret: v.totpSecret.trim(),
    });
    form.patchValue({ pin: '', totp: '', totpSecret: '' });
  }

  protected async angelAppLogin(id: string): Promise<void> {
    const form = this.angelForm(id);
    const v = form.getRawValue();
    const apiKey = v.apiKey.trim();
    const acc = this.angel.view().accounts.find((a) => a.id === id);
    if (!apiKey && !acc?.hasApiKey) {
      this.angel.note.set('API key is required for Login with Angel One');
      return;
    }
    const redirectUrl = `${window.location.origin}/angel-callback`;
    stashAngelPrepare({ accountId: id, apiKey, label: v.label.trim() });
    try {
      const url = await this.angel.startAppLogin(id, {
        apiKey,
        label: v.label.trim(),
        redirectUrl,
      });
      window.location.href = url;
    } catch {
      /* note already set on the Angel service */
    }
  }

  private async finishAngelCallback(): Promise<void> {
    captureAngelCallbackFromLocation();
    const pending = consumeAngelCallback();
    if (!pending?.authToken) return;
    const prep = peekAngelPrepare();
    const accountId = pending.state || prep?.accountId || '';
    if (!accountId) {
      this.angel.note.set('Angel login came back but no account was selected');
      return;
    }
    await this.angel.completeAppLogin(accountId, {
      apiKey: prep?.apiKey,
      authToken: pending.authToken,
      feedToken: pending.feedToken,
      refreshToken: pending.refreshToken,
      label: prep?.label,
    });
  }

  protected cloneTotals() {
    const lots = Math.max(1, Math.floor(Number(this.cloneForm.controls.lots.value) || 1));
    const stop = Math.max(0, Number(this.cloneForm.controls.stopRs.value) || 0);
    const target = Math.max(0, Number(this.cloneForm.controls.targetRs.value) || 0);
    return { lots, stop, target, stopTotal: stop * lots, targetTotal: target * lots };
  }

  private syncCloneForm(): void {
    const v = this.angel.view();
    this.cloneForm.patchValue(
      {
        lots: String(v.lots || 1),
        stopRs: String(v.stopRs || 1000),
        targetRs: String(v.targetRs || 2150),
      },
      { emitEvent: false },
    );
  }

  protected angelSaveCloneSettings(): void {
    const t = this.cloneTotals();
    const v = this.angel.view();
    void this.angel.setCopy({
      copyOn: v.copyOn,
      copyFrom: v.copyFrom,
      copyTo: v.copyTo,
      stopRs: t.stop,
      targetRs: t.target,
      lots: t.lots,
    });
  }

  protected angelClone(on: boolean): void {
    const t = this.cloneTotals();
    const v = this.angel.view();
    void this.angel.setCopy({
      copyOn: on,
      copyFrom: v.copyFrom,
      copyTo: v.copyTo,
      stopRs: t.stop,
      targetRs: t.target,
      lots: t.lots,
    });
  }

  protected angelCopyRoute(from: string, to: string): void {
    const t = this.cloneTotals();
    void this.angel.setCopy({
      copyFrom: from,
      copyTo: to,
      copyOn: this.angel.view().copyOn,
      stopRs: t.stop,
      targetRs: t.target,
      lots: t.lots,
    });
  }

  protected async angelSecure(id: string, on: boolean): Promise<void> {
    const form = this.angelForm(id);
    const v = form.getRawValue();
    await this.angel.patchAccount(id, {
      label: v.label.trim() || undefined,
      lossRs: Number(v.lossRs) || 0,
      gainRs: Number(v.gainRs) || 0,
      secureExitOn: on,
    });
  }

  protected angelAddAccount(): void {
    void this.angel.addAccount();
  }

  protected angelRemoveAccount(id: string): void {
    void this.angel.removeAccount(id);
  }

  private async pushTokenToLiveServer(): Promise<void> {
    const ok = await this.kiteFunds.pushToken();
    if (ok) {
      this.sessionSavedMessage.update(
        (m) => `${m} · Pushed to the live server (no extra Push Token step).`,
      );
      void this.kiteFunds.refresh();
      return;
    }
    this.sessionSavedMessage.update(
      (m) => `${m} · Live server push will retry on Refresh funds or Start live.`,
    );
  }
}
