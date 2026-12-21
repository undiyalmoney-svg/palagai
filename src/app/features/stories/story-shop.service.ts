import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { seedPreview } from './brass-lamp-preview';

export interface StoryPay {
  ready: boolean;
  provider: string;
  currency: string;
  message: string;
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
  previewCount?: number;
  previewPages?: string[];
  pages?: string[];
}

@Injectable({ providedIn: 'root' })
export class StoryShopService {
  private readonly http = inject(HttpClient);
  readonly base =
    (environment as { shopApiBaseUrl?: string }).shopApiBaseUrl || '/api/shop';

  readonly books = signal<StoryBook[]>([]);
  readonly adminBooks = signal<StoryBook[]>([]);
  readonly previewBook = signal<StoryBook | null>(null);
  readonly pages = signal<string[]>([]);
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

  async loadPreview(slug: string): Promise<void> {
    this.busy.set(true);
    this.note.set('');
    try {
      const res = await firstValueFrom(
        this.http.get<{ book?: StoryBook; pages?: string[]; pay?: StoryPay }>(
          `${this.base}/books/${encodeURIComponent(slug)}`,
        ),
      );
      const book = res?.book || null;
      const fromApi = (res?.pages || book?.pages || []).filter(Boolean).slice(0, 5);
      this.previewBook.set(book);
      this.pages.set(fromApi.length ? fromApi : seedPreview(slug));
      this.pay.set(res?.pay || this.pay());
    } catch {
      if (!this.books().length) await this.loadPublic();
      const listed = this.books().find((b) => b.slug === slug) || null;
      this.previewBook.set(listed);
      this.pages.set(seedPreview(slug));
      if (!listed && !seedPreview(slug).length) {
        this.note.set('Story not found.');
      }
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
