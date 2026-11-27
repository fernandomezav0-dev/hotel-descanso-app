import { Component } from '@angular/core';

@Component({
  selector: 'app-table-skeleton',
  template: `
    <div class="space-y-5" aria-busy="true" aria-label="Cargando tabla">
      <div class="grid gap-2.5 md:grid-cols-12">
        <div class="skeleton h-10 md:col-span-4"></div>
        <div class="skeleton h-10 md:col-span-3"></div>
        <div class="skeleton h-10 md:col-span-3"></div>
        <div class="skeleton h-10 md:col-span-2 rounded-full"></div>
      </div>
      <div class="card overflow-hidden">
        <div class="table-head grid grid-cols-6 gap-4 px-4 py-3.5">
          @for (col of [1, 2, 3, 4, 5, 6]; track col) {
            <div class="skeleton h-3.5 w-20"></div>
          }
        </div>
        <div class="divide-y divide-[var(--border-subtle)]">
          @for (row of [1, 2, 3, 4, 5]; track row) {
            <div class="grid grid-cols-6 items-center gap-4 px-4 py-4">
              <div class="skeleton h-4 w-10"></div>
              <div class="skeleton h-4 w-28"></div>
              <div class="skeleton h-4 w-24"></div>
              <div class="skeleton h-4 w-20"></div>
              <div class="skeleton h-6 w-20 rounded-full"></div>
              <div class="skeleton h-7 w-16 rounded-full"></div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class TableSkeleton {}
