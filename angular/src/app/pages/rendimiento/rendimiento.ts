import { Component, signal } from '@angular/core';

const SIZES = [100, 500, 1000, 5000];
const PAGE_LIMIT = 10;

type CellFormat = 'count' | 'ms' | 'bytes';

interface MetricRow {
  key: keyof BenchmarkColumn;
  label: string;
  format: CellFormat;
}

interface BenchmarkColumn {
  received: number;
  total: number;
  requestMs: number;
  showMs: number;
  processingMs: number;
  jsonBytes: number;
  transferBytes: number | null;
  heapBytes: number | null;
  sample: string[];
}

interface BenchmarkResult {
  full: BenchmarkColumn;
  page: BenchmarkColumn;
}

const ROWS: MetricRow[] = [
  { key: 'received', label: 'Registros recibidos', format: 'count' },
  { key: 'total', label: 'Total disponible', format: 'count' },
  { key: 'requestMs', label: 'Duración de la solicitud', format: 'ms' },
  { key: 'showMs', label: 'Tiempo hasta mostrar resultados', format: 'ms' },
  { key: 'processingMs', label: 'Procesamiento de la API', format: 'ms' },
  { key: 'jsonBytes', label: 'Tamaño del contenido JSON', format: 'bytes' },
  { key: 'transferBytes', label: 'Transferencia informada por el navegador', format: 'bytes' },
  { key: 'heapBytes', label: 'Memoria JS usada por el navegador', format: 'bytes' },
];

function formatCount(value: number): string {
  return new Intl.NumberFormat('es-PE').format(value);
}

function formatMs(value: number): string {
  return `${Number(value).toFixed(2)} ms`;
}

function formatBytes(value: number | null): string {
  if (value == null) return 'No disponible';
  if (value < 1024) return `${Math.round(value)} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(2)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function readHeap(): number | null {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory;
  return memory && typeof memory.usedJSHeapSize === 'number' ? memory.usedJSHeapSize : null;
}

function readTransfer(token: string): number | null {
  const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (!entry.name.includes(token)) continue;
    return entry.transferSize > 0 ? entry.transferSize : null;
  }
  return null;
}

function nextPaint(): Promise<void> {
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = setTimeout(finish, 120);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        clearTimeout(timer);
        finish();
      });
    });
  });
}

async function measureMode(mode: 'full' | 'page'): Promise<BenchmarkColumn> {
  const token = `${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const params = new URLSearchParams({ mode, t: token });
  if (mode === 'page') {
    params.set('limit', String(PAGE_LIMIT));
    params.set('page', '1');
  }
  const started = performance.now();
  const response = await fetch(`/api/benchmark?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  const raw = await response.text();
  const requestMs = performance.now() - started;
  let body: {
    error?: string;
    received?: number;
    total?: number;
    processingMs?: number;
    items?: Array<{ code: string; guest: string; room: string }>;
  } | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  if (!response.ok || !body || body.received == null || body.total == null) {
    throw new Error(body?.error || `No se pudo medir la modalidad ${mode}.`);
  }
  await nextPaint();
  return {
    received: body.received,
    total: body.total,
    requestMs,
    showMs: performance.now() - started,
    processingMs: body.processingMs ?? 0,
    jsonBytes: new TextEncoder().encode(raw).length,
    transferBytes: readTransfer(token),
    heapBytes: readHeap(),
    sample: (body.items || []).slice(0, 4).map(item => `${item.code} · ${item.guest} · hab. ${item.room}`),
  };
}

@Component({
  selector: 'app-rendimiento',
  templateUrl: './rendimiento.html',
})
export class Rendimiento {
  readonly sizes = SIZES;
  readonly rows = ROWS;
  readonly pageLimit = PAGE_LIMIT;
  readonly size = signal(100);
  readonly busy = signal(false);
  readonly notice = signal('');
  readonly error = signal('');
  readonly result = signal<BenchmarkResult | null>(null);

  formatCount = formatCount;

  cell(row: MetricRow, column: BenchmarkColumn): string {
    const value = column[row.key];
    if (row.format === 'count') return formatCount(value as number);
    if (row.format === 'ms') return formatMs(value as number);
    return formatBytes(value as number | null);
  }

  onSizeChange(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    this.size.set(value);
  }

  async resetSet(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.result.set(null);
    try {
      const response = await fetch('/api/benchmark/reset', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ size: this.size() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error || 'No se pudo reiniciar el conjunto.');
      this.notice.set(
        `Conjunto reiniciado con ${formatCount(body.total)} reservas de prueba. Las reservas reales del hotel no cambian.`,
      );
    } catch (err) {
      this.notice.set('');
      this.error.set(err instanceof Error ? err.message : 'No se pudo reiniciar el conjunto.');
    } finally {
      this.busy.set(false);
    }
  }

  async runComparison(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.result.set(null);
    this.notice.set('Preparando el mismo conjunto y midiendo las dos solicitudes…');
    try {
      const resetResponse = await fetch('/api/benchmark/reset', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ size: this.size() }),
      });
      const resetBody = await resetResponse.json();
      if (!resetResponse.ok) throw new Error(resetBody?.error || 'No se pudo preparar el conjunto.');

      const full = await measureMode('full');
      const page = await measureMode('page');
      this.result.set({ full, page });
      this.notice.set('Comparación terminada con mediciones obtenidas en este navegador.');
    } catch (err) {
      this.notice.set('');
      this.error.set(err instanceof Error ? err.message : 'No se pudo ejecutar la comparación.');
    } finally {
      this.busy.set(false);
    }
  }
}
