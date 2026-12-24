import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions { title: string; message: string; confirmText?: string; danger?: boolean; }

/** Promise-based confirmation dialog, rendered by <dd-confirm-dialog> in the root component. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  ask(o: ConfirmOptions): Promise<boolean> {
    return new Promise(resolve => this.current.set({ ...o, resolve }));
  }
  answer(v: boolean) { this.current()?.resolve(v); this.current.set(null); }
}
