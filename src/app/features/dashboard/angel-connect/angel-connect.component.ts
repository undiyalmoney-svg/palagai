import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import { BrokerProfileService } from '../../../core/broker-profile/broker-profile.service';

@Component({
  selector: 'app-angel-connect',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './angel-connect.component.html',
  styleUrl: './angel-connect.component.css',
})
export class AngelConnectComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  protected readonly angel = inject(AngelConnectService);
  protected readonly profiles = inject(BrokerProfileService);
  protected readonly hidePin = { mine: true, wife: true } as Record<string, boolean>;

  protected formOf(id: string) {
    return this.forms[id] ?? this.forms['mine']!;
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
    void this.angel.refresh();
  }

  protected async login(id: string): Promise<void> {
    const v = this.formOf(id).getRawValue();
    await this.angel.login(id, {
      label: v.label.trim(),
      apiKey: v.apiKey.trim(),
      clientcode: v.clientcode.trim(),
      pin: v.pin.trim(),
      totp: v.totp.trim(),
    });
    this.formOf(id).patchValue({ pin: '', totp: '' });
  }

  protected async test(id: string): Promise<void> {
    const v = this.formOf(id).getRawValue();
    await this.angel.test(id, {
      apiKey: v.apiKey.trim(),
      clientcode: v.clientcode.trim(),
      pin: v.pin.trim(),
      totp: v.totp.trim(),
    });
    this.formOf(id).patchValue({ pin: '', totp: '' });
  }
}
