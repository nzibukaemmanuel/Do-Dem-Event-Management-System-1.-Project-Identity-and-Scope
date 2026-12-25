import { Component, inject } from '@angular/core';
import { ThemeService } from '../../core/services/theme.service';
import { IconComponent } from './icon';

@Component({
  selector: 'dd-theme-toggle',
  imports: [IconComponent],
  template: `<button type="button" class="tt" (click)="t.toggle()" [attr.aria-pressed]="t.theme() === 'dark'"
      [attr.aria-label]="t.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'" [title]="t.theme() === 'dark' ? 'Light theme' : 'Dark theme'">
      <dd-icon [name]="t.theme() === 'dark' ? 'sun' : 'moon'" [size]="18" /></button>`,
  styles: [`.tt{width:42px;height:42px;border-radius:50%;border:1px solid var(--dd-border);background:var(--dd-surface);color:var(--dd-text);display:grid;place-items:center;cursor:pointer}
    .tt:hover{border-color:var(--dd-primary)}.tt:focus-visible{outline:2px solid var(--dd-primary);outline-offset:2px}`],
})
export class ThemeToggleComponent { t = inject(ThemeService); }
