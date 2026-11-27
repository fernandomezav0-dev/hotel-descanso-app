import { Injectable, signal } from '@angular/core';

export interface FlashNotice {
  type: 'success' | 'error';
  text: string;
}

@Injectable({ providedIn: 'root' })
export class NoticeService {
  private readonly pending = signal<FlashNotice | null>(null);

  set(type: 'success' | 'error', text: string): void {
    this.pending.set({ type, text });
  }

  consume(): FlashNotice | null {
    const current = this.pending();
    if (current) {
      this.pending.set(null);
    }
    return current;
  }
}
