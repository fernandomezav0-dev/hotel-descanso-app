const MS_PER_DAY = 86_400_000;

export interface DateRange {
  entry: string;
  exit: string;
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysUtc(days: number, baseDate: string = todayUtc()): string {
  const baseMs = Date.parse(`${baseDate}T00:00:00.000Z`);
  if (Number.isNaN(baseMs)) {
    throw new Error(`Invalid UTC date string: ${baseDate}`);
  }
  return new Date(baseMs + days * MS_PER_DAY).toISOString().slice(0, 10);
}

export function diffNights(entry: string, exit: string): number {
  const startMs = Date.parse(`${entry}T00:00:00.000Z`);
  const endMs = Date.parse(`${exit}T00:00:00.000Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throw new Error(`Invalid date range: ${entry} -> ${exit}`);
  }
  return Math.round((endMs - startMs) / MS_PER_DAY);
}

export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  return a.entry < b.exit && b.entry < a.exit;
}

export function findFreeWindow(
  bookedRanges: DateRange[],
  nights = 2,
  startOffsetDays = 30,
  maxScanDays = 730,
): DateRange {
  if (nights < 1) {
    throw new Error(`nights must be >= 1, got ${nights}`);
  }
  const base = todayUtc();
  for (let offset = startOffsetDays; offset <= startOffsetDays + maxScanDays; offset++) {
    const candidate: DateRange = {
      entry: addDaysUtc(offset, base),
      exit: addDaysUtc(offset + nights, base),
    };
    const conflict = bookedRanges.some((r) => rangesOverlap(r, candidate));
    if (!conflict) {
      return candidate;
    }
  }
  throw new Error(
    `Could not find a free ${nights}-night window within ${maxScanDays} days from offset +${startOffsetDays}`,
  );
}
