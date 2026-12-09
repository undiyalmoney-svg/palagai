import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AngelAccountView, AngelConnectService } from '../../../core/angel/angel-connect.service';
import { AngelLiveArmComponent } from '../../../core/angel/angel-live-arm.component';

@Component({
  selector: 'app-angel-connect',
  standalone: true,
  imports: [ReactiveFormsModule, DecimalPipe, AngelLiveArmComponent],
  templateUrl: './angel-connect.component.html',
  styleUrl: './angel-connect.component.css',
})
export class AngelConnectComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly angel = inject(AngelConnectService);
  private poll: ReturnType<typeof setInterval> | null = null;
  protected readonly hidePin = { mine: true, wife: true } as Record<string, boolean>;
  protected readonly editKeys = signal<Record<string, boolean>>({ mine: false, wife: false });

  protected formOf(id: string) {
    return this.forms[id] ?? this.forms['mine']!;
  }

  protected saved(acc: AngelAccountView): boolean {
    if (this.editKeys()[acc.id]) return false;
    if (acc.saved) return true;
    const local = this.angel.loadLocal(acc.id);
    return !!(local.apiKey && local.clientcode);
  }

  private readonly forms: Record<string, FormGroup> = {
    mine: this.fb.nonNullable.group({
      label: ['My Angel One'],
      apiKey: [''],
      clientcode: [''],
      pin: [''],
      totp: [''],
    }),
    wife: this.fb.nonNullable.group({
      label: ["Wife's Angel One"],
      apiKey: [''],
      clientcode: [''],
      pin: [''],
      totp: [''],
    }),
  };

  ngOnInit(): void {
    for (const id of ['mine', 'wife']) {
      const local = this.angel.loadLocal(id);
      this.formOf(id).patchValue({
        label: local.label || this.formOf(id).getRawValue().label,
        apiKey: local.apiKey,
        clientcode: local.clientcode,
      });
    }
    void this.angel.refresh();
    if (isPlatformBrowser(this.platformId)) {
      this.poll = setInterval(() => void this.angel.refresh(), 20_000);
    }
  }

  ngOnDestroy(): void {
    if (this.poll) clearInterval(this.poll);
  }

  protected toggleEdit(id: string): void {
    this.editKeys.update((cur) => ({ ...cur, [id]: !cur[id] }));
  }

  protected async login(id: string): Promise<void> {
    const body = this.payload(id);
    await this.angel.login(id, body);
    this.persistIfOk(id, body);
    this.formOf(id).patchValue({ totp: '' });
    if (this.angel.view().accounts.find((a) => a.id === id)?.saved) {
      this.formOf(id).patchValue({ pin: '' });
      this.editKeys.update((cur) => ({ ...cur, [id]: false }));
    }
  }

  protected async test(id: string): Promise<void> {
    const body = this.payload(id);
    await this.angel.test(id, body);
    const tests = this.angel.tests();
    const ok = tests.some((row) => row.name === 'API authentication' && row.ok === true);
    if (ok) this.persistIfOk(id, body);
    this.formOf(id).patchValue({ totp: '' });
    if (ok) {
      this.formOf(id).patchValue({ pin: '' });
      this.editKeys.update((cur) => ({ ...cur, [id]: false }));
    }
  }

  private payload(id: string) {
    const v = this.formOf(id).getRawValue();
    const local = this.angel.loadLocal(id);
    return {
      label: v.label.trim() || local.label,
      apiKey: v.apiKey.trim() || local.apiKey,
      clientcode: v.clientcode.trim() || local.clientcode,
      pin: v.pin.trim(),
      totp: v.totp.trim(),
    };
  }

  private persistIfOk(id: string, body: { label?: string; apiKey?: string; clientcode?: string }): void {
    const local = this.angel.loadLocal(id);
    const apiKey = (body.apiKey || local.apiKey || '').trim();
    const clientcode = (body.clientcode || local.clientcode || '').trim();
    if (!apiKey || !clientcode) return;
    this.angel.saveLocal(id, {
      label: (body.label || local.label || '').trim(),
      apiKey,
      clientcode,
    });
  }
}
