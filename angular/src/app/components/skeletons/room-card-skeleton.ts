import { Component } from '@angular/core';

@Component({
  selector: 'app-room-card-skeleton',
  template: `
    <div
      class="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Cargando habitaciones"
    >
      @for (item of [1, 2, 3]; track item) {
        <article class="card flex flex-col overflow-hidden">
          <div class="skeleton h-56 w-full rounded-none"></div>
          <div class="flex flex-1 flex-col space-y-3 p-6">
            <div class="flex items-center justify-between gap-3">
              <div class="skeleton h-6 w-36"></div>
              <div class="skeleton h-4 w-16"></div>
            </div>
            <div class="skeleton h-4 w-full"></div>
            <div class="skeleton h-4 w-5/6"></div>
            <div class="flex gap-2 pt-2">
              <div class="skeleton h-6 w-16 rounded-full"></div>
              <div class="skeleton h-6 w-20 rounded-full"></div>
              <div class="skeleton h-6 w-14 rounded-full"></div>
            </div>
            <div class="skeleton mt-4 h-7 w-32"></div>
          </div>
          <div class="flex items-center gap-2.5 px-6 pb-6">
            <div class="skeleton h-10 flex-1 rounded-full"></div>
            <div class="skeleton h-10 w-12 rounded-full"></div>
          </div>
        </article>
      }
    </div>
  `,
})
export class RoomCardSkeleton {}
