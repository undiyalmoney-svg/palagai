import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { loadRazorpayScript, openRazorpayCheckout } from './razorpay-checkout';

export interface StoryPay {
  ready: boolean;
  provider: string;
  currency: string;
  message: string;
  testMode?: boolean;
  keyId?: string | null;
}

export interface StoryCheckoutOrder {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  bookId?: string;
  title?: string;
}

export interface StoryBook {
  id: string;
  slug: string;
  title: string;
  description: string;
  priceRs: number;
  published: boolean;
  coverUrl?: string;
  hasCover?: boolean;
  hasPdf?: boolean;
}

@Injectable({ providedIn: 'root' })
export class StoryShopService {
  private readonly http = inject(HttpClient);
  readonly base =
    (environment as { shopApiBaseUrl?: string }).shopApiBaseUrl || '/api/shop';

  readonly books = signal<StoryBook[]>([]);
  readonly adminBooks = signal<StoryBook[]>([]);
  readonly pay = signal<StoryPay | null>(null);
  readonly busy = signal(false);
  readonly note = signal('');

  coverSrc(book: StoryBook): string {
    return `${this.base}/books/${book.id}/cover`;
  }

  async loadPublic(): Promise<void> {
    this.busy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ books?: StoryBook[]; pay?: StoryPay }>(`${this.base}/books`),
      );
      this.books.set(res?.books || []);
      this.pay.set(res?.pay || null);
      this.note.set('');
    } catch (err) {
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  async loadAdmin(): Promise<void> {
    this.busy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ books?: StoryBook[]; pay?: StoryPay }>(`${this.base}/admin/books`),
      );
      this.adminBooks.set(res?.books || []);
      this.pay.set(res?.pay || null);
      this.note.set('');
    } catch (err) {
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  async checkout(book: StoryBook): Promise<void> {
    if (!this.pay()?.ready) {
      this.note.set(this.pay()?.message || 'Razorpay is not on yet.');
      return;
    }
    this.busy.set(true);
    this.note.set('');
    try {
      const created = await firstValueFrom(
        this.http.post<{ order?: StoryCheckoutOrder }>(`${this.base}/orders`, { bookId: book.id }),
      );
      const order = created?.order;
      if (!order?.orderId || !order.keyId) {
        this.note.set('Could not start Razorpay Checkout.');
        return;
      }
      const Razorpay = await loadRazorpayScript();
      openRazorpayCheckout(Razorpay, { ...order, title: order.title || book.title }, (payload) => {
        void this.finishPay(payload);
      });
    } catch (err) {
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  private async finishPay(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<void> {
    this.busy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{ downloadUrl?: string }>(`${this.base}/orders/verify`, payload),
      );
      const raw = res?.downloadUrl || '';
      const url = raw.startsWith('/shop/') ? raw.replace(/^\/shop/, this.base) : raw;
      if (url) window.location.assign(url);
      else this.note.set('Paid, but the PDF link is missing.');
    } catch (err) {
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  async save(body: FormData, id?: string): Promise<StoryBook | null> {
    this.busy.set(true);
    this.note.set('');
    try {
      const url = id ? `${this.base}/admin/books/${id}` : `${this.base}/admin/books`;
      const res = await firstValueFrom(
        this.http.request<{ book?: StoryBook }>(id ? 'PATCH' : 'POST', url, { body }),
      );
      await this.loadAdmin();
      return res?.book || null;
    } catch (err) {
      this.note.set(this.err(err));
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  private err(err: unknown): string {
    if (err && typeof err === 'object' && 'error' in err) {
      const body = (err as { error?: { message?: string; why?: string[] } }).error;
      if (body?.why?.length) return body.why.join(' ');
      if (body?.message) return body.message;
    }
    return err instanceof Error ? err.message : 'Could not talk to the story shop.';
  }
}
