import { Component } from '@angular/core';

@Component({
  selector: 'app-kpi-row-skeleton',
  template: `
    <div
      class="grid grid-cols-2 gap-4 sm:grid-cols-4"
      aria-busy="true"
      aria-label="Cargando indicadores"
    >
      @for (item of [1, 2, 3, 4]; track item) {
        <div class="card p-5 space-y-3">
          <div class="flex items-center justify-between">
            <div class="skeleton h-4 w-24"></div>
            <div class="skeleton h-5 w-5 rounded-full"></div>
          </div>
          <div class="skeleton h-9 w-28"></div>
          <div class="skeleton h-3 w-20"></div>
        </div>
      }
    </div>
  `,
})
export class KpiRowSkeleton {}
