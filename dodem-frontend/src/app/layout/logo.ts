import { Component } from '@angular/core';

@Component({
  selector: 'dd-logo',
  template: `<span class="mark"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M3 4h5l4 10 4-10h5l-7 16h-4z" fill="currentColor"/></svg></span><span class="n">Do-Dem</span>`,
  styles: [`:host{display:inline-flex;align-items:center;gap:8px}.mark{color:var(--dd-primary-text);display:grid}.n{font-size:20px;font-weight:700;letter-spacing:-.3px}`],
})
export class LogoComponent {}
