import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-story-cover',
  standalone: true,
  template: `
    <div class="cover" [attr.aria-label]="'Cover for ' + title">
      <p class="press">Palagai Stories</p>
      <span class="rule" aria-hidden="true"></span>
      <h3>{{ title }}</h3>
      <p class="kind">{{ kicker }}</p>
      <span class="flame" aria-hidden="true"></span>
      <p class="city">Chennai</p>
    </div>
  `,
  styleUrl: './story-cover.component.css',
})
export class StoryCoverComponent {
  @Input({ required: true }) title = '';
  @Input() kicker = 'A short story';
}
