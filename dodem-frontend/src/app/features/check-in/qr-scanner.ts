import { Component, ElementRef, OnDestroy, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { IScannerControls } from '@zxing/browser';
import { IconComponent } from '../../shared/components/icon';
import { PAGE_CSS } from '../../shared/components/page-styles';

/** Camera QR scanner. Emits the decoded text; repeated reads of the same code within 3s are ignored. */
@Component({
  selector: 'dd-qr-scanner',
  imports: [FormsModule, IconComponent],
  template: `
  <div class="cam" [class.on]="active()"><video #video playsinline muted></video>
    @if (!active()) {<div class="ph"><dd-icon name="scan" [size]="44"/><span>Camera is off</span></div>}
    @if (active()) {<div class="frame"></div>}</div>
  @if (message()) {<div class="msg" role="status">{{ message() }}</div>}
  <div class="row ctl">
    <button class="btn" [class.danger]="active()" (click)="active() ? stop() : start()" [disabled]="starting()">
      <dd-icon [name]="active() ? 'close' : 'scan'" [size]="18"/>{{ starting() ? 'Starting…' : active() ? 'Stop scanning' : 'Start scanning' }}</button>
    @if (devices().length > 1) {
      <div class="fld sel"><label for="cs">Camera</label><select id="cs" [ngModel]="deviceId()" (ngModelChange)="switchTo($event)">
        @for (d of devices(); track d.deviceId; let i = $index) {<option [value]="d.deviceId">{{ d.label || 'Camera ' + (i + 1) }}</option>}</select></div>}
  </div>`,
  styles: [PAGE_CSS, `.cam{position:relative;background:#17182d;border-radius:16px;overflow:hidden;aspect-ratio:4/3;max-height:60vh;width:100%}
    video{width:100%;height:100%;object-fit:cover;display:none}.cam.on video{display:block}
    .ph{position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;color:#b9b9c8}
    .frame{position:absolute;inset:18%;border:3px solid rgba(244,123,50,.9);border-radius:18px;pointer-events:none}
    .msg{background:var(--dd-warning-soft);color:#8a6212;border-radius:12px;padding:10px 14px;margin-top:12px}.ctl{margin-top:12px}.sel{flex:1 1 180px}`],
})
export class QrScannerComponent implements OnDestroy {
  scanned = output<string>();
  video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  active = signal(false); starting = signal(false); message = signal(''); devices = signal<MediaDeviceInfo[]>([]); deviceId = signal<string | undefined>(undefined);
  private controls?: IScannerControls;
  private last = ''; private lastAt = 0;

  async start(device?: string) {
    if (!navigator.mediaDevices?.getUserMedia) { this.message.set('Camera scanning is not supported in this browser (a secure https connection is required). Use manual code entry instead.'); return; }
    this.starting.set(true); this.message.set('');
    try {
      // the scanning library is only downloaded when the camera is actually started
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      const reader = new BrowserQRCodeReader();
      this.controls = await reader.decodeFromVideoDevice(device, this.video().nativeElement, result => {
        if (!result) return;
        const text = result.getText(); const now = Date.now();
        if (text === this.last && now - this.lastAt < 3000) return;
        this.last = text; this.lastAt = now;
        this.scanned.emit(text);
      });
      this.active.set(true);
      const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      this.devices.set(list);
      if (!this.deviceId() && list.length) this.deviceId.set(device ?? list[0].deviceId);
    } catch (e) {
      this.stop();
      const name = (e as DOMException)?.name;
      this.message.set(name === 'NotAllowedError' || name === 'SecurityError' ? 'Camera access was denied. Allow camera permission in your browser settings, or enter the code manually.'
        : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'No camera was found on this device. Enter the code manually.'
        : name === 'NotReadableError' ? 'The camera is being used by another app. Close it and try again.' : 'Could not start the camera. Enter the code manually.');
    } finally { this.starting.set(false); }
  }
  stop() { this.controls?.stop(); this.controls = undefined; this.active.set(false); }
  async switchTo(id: string) { this.deviceId.set(id); this.stop(); await this.start(id); }
  ngOnDestroy() { this.stop(); }
}
