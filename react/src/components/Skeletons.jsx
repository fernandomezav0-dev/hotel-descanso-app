export function PageSkeleton() {
  return (
    <div
      className="container-hotel py-12 sm:py-16"
      role="status"
      aria-busy="true"
      aria-label="Cargando vista"
      data-testid="page-skeleton"
    >
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4">
        <div className="skeleton h-10 w-3/4 rounded-2xl sm:h-12" />
        <div className="skeleton h-4 w-5/6 rounded-full" />
        <div className="skeleton h-4 w-2/3 rounded-full" />
        <div className="mt-2 flex gap-3">
          <div className="skeleton h-11 w-44 rounded-full" />
          <div className="skeleton h-11 w-36 rounded-full" />
        </div>
      </div>

      <div className="skeleton mt-12 aspect-[16/9] max-h-[420px] w-full rounded-[28px]" />

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="card space-y-3 p-5">
            <div className="skeleton h-40 w-full rounded-2xl" />
            <div className="skeleton h-5 w-2/3 rounded-lg" />
            <div className="skeleton h-4 w-full rounded-lg" />
            <div className="skeleton h-9 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function RoomCardSkeleton({ count = 3 }) {
  return (
    <div
      className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
      role="status"
      aria-busy="true"
      aria-label="Cargando habitaciones"
      data-testid="room-card-skeleton"
    >
      {Array.from({ length: count }).map((_, index) => (
        <article key={index} className="card flex flex-col overflow-hidden">
          <div className="skeleton h-56 w-full rounded-none" />
          <div className="flex flex-1 flex-col gap-3 p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="skeleton h-6 w-36 rounded-lg" />
              <div className="skeleton h-4 w-16 rounded-full" />
            </div>
            <div className="skeleton h-4 w-full rounded-lg" />
            <div className="skeleton h-4 w-4/5 rounded-lg" />
            <div className="mt-1 flex gap-2">
              <div className="skeleton h-6 w-16 rounded-full" />
              <div className="skeleton h-6 w-20 rounded-full" />
              <div className="skeleton h-6 w-14 rounded-full" />
            </div>
            <div className="skeleton mt-4 h-7 w-28 rounded-lg" />
          </div>
          <div className="flex items-center gap-2.5 px-6 pb-6">
            <div className="skeleton h-10 flex-1 rounded-full" />
            <div className="skeleton h-10 w-12 rounded-full" />
          </div>
        </article>
      ))}
    </div>
  )
}

export function KpiRowSkeleton() {
  return (
    <div
      className="grid grid-cols-2 gap-4 sm:grid-cols-4"
      role="status"
      aria-busy="true"
      aria-label="Cargando métricas"
      data-testid="kpi-row-skeleton"
    >
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="card space-y-3 p-6">
          <div className="skeleton h-3.5 w-28 rounded-full" />
          <div className="skeleton h-9 w-24 rounded-xl" />
          <div className="skeleton h-3 w-20 rounded-full" />
        </div>
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 5, columns = 6 }) {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Cargando tabla"
      data-testid="table-skeleton"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="skeleton h-8 w-56 rounded-xl" />
        <div className="skeleton h-10 w-36 rounded-full" />
      </div>
      <div className="grid gap-2.5 md:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="skeleton h-10 w-full rounded-xl" />
        ))}
      </div>
      <div className="card overflow-hidden p-4">
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, rowIndex) => (
            <div
              key={rowIndex}
              className="grid gap-3 py-2"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((__, colIndex) => (
                <div key={colIndex} className="skeleton h-5 w-full rounded-lg" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function CardGridSkeleton({ count = 6 }) {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Cargando tarjetas"
      data-testid="card-grid-skeleton"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="skeleton h-8 w-56 rounded-xl" />
        <div className="skeleton h-10 w-40 rounded-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} className="card space-y-4 p-5">
            <div className="flex items-start gap-3">
              <div className="skeleton h-11 w-11 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-3/4 rounded-lg" />
                <div className="skeleton h-3.5 w-1/2 rounded-lg" />
                <div className="skeleton h-3.5 w-2/3 rounded-lg" />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
              <div className="skeleton h-6 w-20 rounded-full" />
              <div className="skeleton h-4 w-12 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
