import { Component } from '@angular/core';

@Component({
  selector: 'app-card-grid-skeleton',
  template: `
    <div
      class="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Cargando tarjetas"
    >
      @for (item of [1, 2, 3, 4, 5, 6]; track item) {
        <article class="card p-5 space-y-4">
          <div class="flex items-start gap-3">
            <div class="skeleton h-11 w-11 shrink-0 rounded-full"></div>
            <div class="flex-1 space-y-2">
              <div class="skeleton h-4 w-3/4"></div>
              <div class="skeleton h-3 w-1/2"></div>
              <div class="skeleton h-3 w-2/3"></div>
            </div>
          </div>
          <div class="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
            <div class="skeleton h-6 w-20 rounded-full"></div>
            <div class="skeleton h-4 w-12"></div>
          </div>
        </article>
      }
    </div>
  `,
})
export class CardGridSkeleton {}
