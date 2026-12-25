import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../../shared/components/ui';

/** Asks for an optional cancellation reason before cancelling an event. */
@Component({
  selector: 'dd-cancel-event-modal',
  imports: [ModalComponent, FormsModule],
  template: `<dd-modal [open]="open()" title="Cancel event" [width]="480" (closed)="closed.emit()">
    <p class="t">Cancelling <strong>{{ eventTitle() }}</strong> notifies buyers and stops ticket sales. This cannot be reversed.</p>
    <label for="cx-reason">Reason (shown to attendees)</label>
    <textarea id="cx-reason" rows="3" maxlength="500" [ngModel]="reason()" (ngModelChange)="reason.set($event)" placeholder="e.g. Venue unavailable"></textarea>
    <div class="a"><button type="button" class="n" (click)="closed.emit()">Keep event</button>
      <button type="button" class="d" (click)="confirmed.emit(reason()); reason.set('')">Cancel event</button></div>
  </dd-modal>`,
  styles: [`.t{color:var(--dd-text-muted);margin:0 0 14px}label{display:block;font-weight:600;margin-bottom:6px}
    textarea{width:100%;border:1px solid var(--dd-border);border-radius:10px;padding:10px;font:inherit;resize:vertical}
    .a{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}button{border:0;border-radius:999px;padding:10px 20px;font-weight:600;min-height:40px}
    .n{background:var(--dd-track)}.d{background:var(--dd-danger);color:#fff}`],
})
export class CancelEventModalComponent {
  open = input.required<boolean>(); eventTitle = input(''); closed = output<void>(); confirmed = output<string>();
  reason = signal('');
}
