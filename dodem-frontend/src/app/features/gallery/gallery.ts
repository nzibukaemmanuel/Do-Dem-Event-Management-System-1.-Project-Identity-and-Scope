import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GalleryImage } from '../../core/models/api.models';
import { ApiService } from '../../core/services/api.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { errorMessage } from '../../core/services/error.util';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon';
import { LookupService } from '../../shared/components/lookup';
import { PAGE_CSS } from '../../shared/components/page-styles';
import { EmptyStateComponent, LoadingComponent } from '../../shared/components/ui';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX = 5 * 1024 * 1024;

@Component({
  selector: 'dd-gallery',
  imports: [FormsModule, IconComponent, EmptyStateComponent, LoadingComponent],
  template: `
  <div class="toolbar">
    <div class="fld"><label for="ge">Event</label><select id="ge" [(ngModel)]="eventId" (ngModelChange)="load()"><option value="">All events</option>
      @for (e of lookup.events(); track e.id) {<option [value]="e.id">{{ e.title }}</option>}</select></div>
    <div class="fld"><label for="ga">Album</label><select id="ga" [(ngModel)]="album" (ngModelChange)="load()"><option value="">All albums</option>
      @for (a of albums(); track a) {<option [value]="a">{{ a }}</option>}</select></div>
    <span class="grow"></span>
    <button class="btn" (click)="uploadOpen.set(!uploadOpen())"><dd-icon name="upload" [size]="16"/>Upload photos</button>
  </div>

  @if (uploadOpen()) {
    <div class="card up">
      <div class="fld"><label for="ue">Event</label><select id="ue" [(ngModel)]="upEvent"><option value="">Select an event</option>
        @for (e of lookup.events(); track e.id) {<option [value]="e.id">{{ e.title }}</option>}</select></div>
      <div class="fld"><label for="ua">Album</label><input id="ua" [(ngModel)]="upAlbum" maxlength="100" placeholder="General"/></div>
      <div class="fld wide"><label for="uc">Caption (optional)</label><input id="uc" [(ngModel)]="upCaption" maxlength="255"/></div>
      <div class="fld wide"><label for="uf">Images (JPEG, PNG, WebP or GIF, up to 5 MB each)</label>
        <input id="uf" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" (change)="pick($event)" [disabled]="uploading()"/></div>
      @if (fileErrors().length) {<div class="wide err-box">{{ fileErrors().join(' · ') }}</div>}
      @if (files().length) {<div class="wide sub">{{ files().length }} file(s) ready</div>}
      @if (uploading()) {<div class="wide"><div class="bar"><span [style.width.%]="progress()"></span></div><div class="sub">Uploading {{ done() }} of {{ files().length }}…</div></div>}
      <div class="wide row end"><button class="btn plain" (click)="uploadOpen.set(false)" [disabled]="uploading()">Close</button>
        <button class="btn" (click)="upload()" [disabled]="uploading() || !files().length || !upEvent">{{ uploading() ? 'Uploading…' : 'Upload' }}</button></div>
    </div>}

  @if (error()) {<div class="err-box">{{ error() }}<button class="btn plain" (click)="load()">Retry</button></div>}
  @if (loading()) {<dd-loading/>}
  @else if (!images().length) {<div class="card"><dd-empty icon="gallery" title="No photos yet" text="Upload photos to share event memories."/></div>}
  @else {
    <div class="grid">@for (im of images(); track im.id; let i = $index) {
      <figure class="tile"><button class="thumb" (click)="view.set(i)" [attr.aria-label]="'Open ' + (im.caption || im.eventTitle)"><img [src]="im.url" [alt]="im.caption || im.eventTitle" loading="lazy"/></button>
        <figcaption><span class="cap">{{ im.caption || im.eventTitle }}</span><span class="sub">{{ im.album }}</span></figcaption>
        <button class="del" aria-label="Delete photo" (click)="remove(im)"><dd-icon name="trash" [size]="16"/></button></figure>}</div>
  }

  @if (current(); as c) {
    <div class="lb" role="dialog" aria-modal="true" aria-label="Photo preview" (click)="view.set(null)">
      <button class="lbx" aria-label="Close" (click)="view.set(null)"><dd-icon name="close" [size]="24"/></button>
      <button class="nav l" aria-label="Previous" (click)="step(-1); $event.stopPropagation()"><dd-icon name="chevronLeft" [size]="28"/></button>
      <figure (click)="$event.stopPropagation()"><img [src]="c.url" [alt]="c.caption || c.eventTitle"/><figcaption>{{ c.caption || c.eventTitle }} <span>· {{ c.album }} · {{ view()! + 1 }}/{{ images().length }}</span></figcaption></figure>
      <button class="nav r" aria-label="Next" (click)="step(1); $event.stopPropagation()"><dd-icon name="chevronRight" [size]="28"/></button>
    </div>}`,
  styles: [PAGE_CSS, `.up{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:16px}.wide{grid-column:1/-1}.end{justify-content:flex-end}
    .bar{height:8px;background:var(--dd-border);border-radius:8px;overflow:hidden}.bar span{display:block;height:100%;background:var(--dd-primary);transition:width .2s}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,200px),1fr));gap:14px}
    .tile{margin:0;position:relative;background:var(--dd-surface);border-radius:16px;overflow:hidden;box-shadow:var(--dd-shadow)}
    .thumb{display:block;border:0;padding:0;width:100%;aspect-ratio:4/3;background:var(--dd-border)}.thumb img{width:100%;height:100%;object-fit:cover;display:block}
    figcaption{padding:10px 12px;display:flex;flex-direction:column}.cap{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .del{position:absolute;top:8px;right:8px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.92);color:var(--dd-danger-text);display:grid;place-items:center}
    .lb{position:fixed;inset:0;background:rgba(10,10,20,.92);z-index:1200;display:flex;align-items:center;justify-content:center;padding:16px}
    .lb figure{margin:0;max-width:min(92vw,1100px);text-align:center;color:#fff}.lb img{max-width:100%;max-height:78vh;border-radius:8px}.lb figcaption{display:block;padding-top:10px}.lb figcaption span{opacity:.7}
    .lbx,.nav{position:absolute;background:rgba(255,255,255,.14);border:0;color:#fff;width:48px;height:48px;border-radius:50%;display:grid;place-items:center}
    .lbx{top:16px;right:16px}.nav{top:50%;transform:translateY(-50%)}.nav.l{left:12px}.nav.r{right:12px}`],
})
export class GalleryComponent {
  private api = inject(ApiService); private toast = inject(ToastService); private confirm = inject(ConfirmService);
  lookup = inject(LookupService);
  eventId = ''; album = '';
  images = signal<GalleryImage[]>([]); allAlbums = signal<string[]>([]); loading = signal(true); error = signal('');
  albums = computed(() => this.allAlbums());
  view = signal<number | null>(null);
  current = computed(() => { const i = this.view(); return i === null ? null : this.images()[i] ?? null; });
  uploadOpen = signal(false); upEvent = ''; upAlbum = ''; upCaption = '';
  files = signal<File[]>([]); fileErrors = signal<string[]>([]); uploading = signal(false); done = signal(0);
  progress = computed(() => this.files().length ? Math.round(this.done() / this.files().length * 100) : 0);

  constructor() { this.lookup.load(); this.load(); }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.get<GalleryImage[]>('/gallery', { eventId: this.eventId, album: this.album }).subscribe({
      next: l => {
        this.images.set(l); this.loading.set(false);
        if (!this.album) this.allAlbums.set([...new Set(l.map(i => i.album).filter(Boolean))].sort());
      },
      error: e => { this.loading.set(false); this.error.set(errorMessage(e)); this.toast.error(errorMessage(e)); },
    });
  }
  pick(ev: Event) {
    const list = Array.from((ev.target as HTMLInputElement).files ?? []);
    const ok: File[] = []; const errs: string[] = [];
    for (const f of list) {
      if (!TYPES.includes(f.type)) errs.push(`${f.name}: unsupported type`);
      else if (f.size > MAX) errs.push(`${f.name}: larger than 5 MB`);
      else ok.push(f);
    }
    this.files.set(ok); this.fileErrors.set(errs);
  }
  async upload() {
    if (!this.upEvent || !this.files().length) return;
    this.uploading.set(true); this.done.set(0);
    let failed = 0;
    for (const f of this.files()) {
      const fd = new FormData(); fd.append('file', f);
      if (this.upAlbum.trim()) fd.append('album', this.upAlbum.trim());
      if (this.upCaption.trim()) fd.append('caption', this.upCaption.trim());
      try { await new Promise<void>((res, rej) => this.api.upload(`/events/${this.upEvent}/gallery`, fd).subscribe({ next: () => res(), error: rej })); }
      catch (e) { failed++; this.toast.error(`${f.name}: ${errorMessage(e)}`); }
      this.done.update(n => n + 1);
    }
    this.uploading.set(false);
    const ok = this.files().length - failed;
    if (ok) this.toast.success(`${ok} photo(s) uploaded.`);
    this.files.set([]); this.upCaption = '';
    const input = document.getElementById('uf') as HTMLInputElement | null; if (input) input.value = '';
    if (!failed) this.uploadOpen.set(false);
    this.load();
  }
  async remove(im: GalleryImage) {
    if (!await this.confirm.ask({ title: 'Delete photo?', message: 'This photo will be permanently removed.', confirmText: 'Delete', danger: true })) return;
    this.api.delete('/gallery/' + im.id).subscribe({
      next: () => { this.toast.success('Photo deleted.'); this.view.set(null); this.load(); },
      error: e => this.toast.error(errorMessage(e)),
    });
  }
  step(d: number) { const n = this.images().length; const i = this.view(); if (i !== null && n) this.view.set((i + d + n) % n); }
  @HostListener('document:keydown', ['$event']) key(e: KeyboardEvent) {
    if (this.view() === null) return;
    if (e.key === 'Escape') this.view.set(null); else if (e.key === 'ArrowLeft') this.step(-1); else if (e.key === 'ArrowRight') this.step(1);
  }
}
