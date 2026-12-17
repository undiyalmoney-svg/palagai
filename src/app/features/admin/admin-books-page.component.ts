import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoryBook, StoryShopService } from '../stories/story-shop.service';

@Component({
  selector: 'app-admin-books-page',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  templateUrl: './admin-books-page.component.html',
  styleUrl: './admin-books-page.component.css',
})
export class AdminBooksPageComponent implements OnInit {
  protected readonly shop = inject(StoryShopService);
  protected readonly editingId = signal<string | null>(null);
  protected title = '';
  protected description = '';
  protected priceRs = 199;
  protected published = true;
  protected preview = '';
  protected coverFile: File | null = null;
  protected pdfFile: File | null = null;
  protected coverPreview = '';

  ngOnInit(): void {
    void this.shop.loadAdmin();
  }

  protected startNew(): void {
    this.editingId.set(null);
    this.title = '';
    this.description = '';
    this.priceRs = 199;
    this.published = true;
    this.preview = '';
    this.coverFile = null;
    this.pdfFile = null;
    this.coverPreview = '';
  }

  protected edit(book: StoryBook): void {
    this.editingId.set(book.id);
    this.title = book.title;
    this.description = book.description;
    this.priceRs = book.priceRs;
    this.published = book.published;
    this.preview = (book.previewPages || []).join('\n---\n');
    this.coverFile = null;
    this.pdfFile = null;
    this.coverPreview = this.shop.coverSrc(book);
  }

  protected onCover(ev: Event): void {
    const file = (ev.target as HTMLInputElement).files?.[0] || null;
    this.coverFile = file;
    if (this.coverPreview.startsWith('blob:')) URL.revokeObjectURL(this.coverPreview);
    this.coverPreview = file ? URL.createObjectURL(file) : this.coverPreview;
  }

  protected onPdf(ev: Event): void {
    this.pdfFile = (ev.target as HTMLInputElement).files?.[0] || null;
  }

  protected async save(): Promise<void> {
    const id = this.editingId();
    if (!this.title.trim() || this.description.trim().length < 20) {
      this.shop.note.set('Title and a story description (20+ characters) are required.');
      return;
    }
    if (!(this.priceRs >= 1)) {
      this.shop.note.set('Set a rupee price.');
      return;
    }
    if (!id && !this.coverFile) {
      this.shop.note.set('Cover card image is required.');
      return;
    }
    if (!id && !this.pdfFile) {
      this.shop.note.set('Story PDF is required.');
      return;
    }
    const body = new FormData();
    body.set('title', this.title.trim());
    body.set('description', this.description.trim());
    body.set('priceRs', String(this.priceRs));
    body.set('published', this.published ? 'true' : 'false');
    if (this.preview.trim()) body.set('preview', this.preview.trim());
    if (this.coverFile) body.set('cover', this.coverFile, this.coverFile.name);
    if (this.pdfFile) body.set('pdf', this.pdfFile, this.pdfFile.name);
    const book = await this.shop.save(body, id || undefined);
    if (book) this.startNew();
  }
}
