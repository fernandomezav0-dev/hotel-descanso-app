import { Injectable, signal } from '@angular/core';
import {
  BookingDraft,
  clearBookingDraft,
  readBookingDraft,
  saveBookingDraft,
} from '../utils/booking-helpers';

@Injectable({ providedIn: 'root' })
export class BookingDraftService {
  readonly draft = signal<BookingDraft | null>(readBookingDraft());

  save(input: Omit<BookingDraft, 'updatedAt'> & { updatedAt?: string }): BookingDraft {
    const record: BookingDraft = {
      ...input,
      updatedAt: input.updatedAt ?? new Date().toISOString(),
    };
    saveBookingDraft(record);
    this.draft.set(record);
    return record;
  }

  reload(): BookingDraft | null {
    const loaded = readBookingDraft();
    this.draft.set(loaded);
    return loaded;
  }

  clear(): void {
    clearBookingDraft();
    this.draft.set(null);
  }
}
