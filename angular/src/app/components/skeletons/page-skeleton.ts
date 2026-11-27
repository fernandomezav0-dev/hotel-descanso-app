import { Component } from '@angular/core';

@Component({
  selector: 'app-page-skeleton',
  template: `
    <div class="surface-pure py-12 sm:py-16" aria-busy="true" aria-label="Cargando vista">
      <div class="container-hotel space-y-10">
        <div class="mx-auto max-w-3xl space-y-4 text-center">
          <div class="skeleton mx-auto h-12 w-3/4 sm:h-16"></div>
          <div class="skeleton mx-auto h-5 w-2/3"></div>
          <div class="mt-6 flex justify-center gap-3">
            <div class="skeleton h-11 w-44 rounded-full"></div>
            <div class="skeleton h-11 w-36 rounded-full"></div>
          </div>
        </div>
        <div class="skeleton aspect-[16/9] w-full rounded-[28px] max-h-[460px]"></div>
        <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          @for (i of [1, 2, 3]; track i) {
            <div class="card overflow-hidden p-5 space-y-4">
              <div class="skeleton h-40 w-full rounded-2xl"></div>
              <div class="skeleton h-5 w-2/3"></div>
              <div class="skeleton h-4 w-full"></div>
              <div class="skeleton h-10 w-full rounded-full"></div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class PageSkeleton {}
