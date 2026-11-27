import { BookOpen, Compass, Target } from 'lucide-react'

export default function About() {
  return (
    <>
      <section className="surface-canvas py-16 sm:py-20">
        <div className="container-hotel text-center">
          <h1 className="text-4xl font-semibold text-[var(--ink-primary)] sm:text-5xl">
            Sobre nosotros.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-[var(--ink-secondary)]">
            Hospitalidad serena en San Isidro respaldada por tecnología moderna y espacios pet-friendly.
          </p>
        </div>
      </section>

      <section className="container-hotel my-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-canvas)] text-[var(--accent-blue)]">
            <BookOpen className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h2 className="text-3xl font-semibold text-[var(--ink-primary)]">Nuestra historia</h2>
          <p className="mt-4 text-base leading-8 text-[var(--ink-secondary)]">
            El Descanso Eterno nació con el propósito de ofrecer una experiencia de hospedaje cómoda, segura y accesible para viajeros que buscan atención de calidad respaldada por tecnología. Desde sus inicios, el hotel apostó por una plataforma web que agiliza las operaciones de recepción e incorpora servicios pet-friendly para que los huéspedes disfruten su estadía junto a sus mascotas.
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <article className="card-canvas p-8">
            <Target className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.7} />
            <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Misión
            </h3>
            <p className="mt-3 text-sm leading-7 text-[var(--ink-secondary)]">
              Brindar servicios de hospedaje cómodos, accesibles y seguros mediante una plataforma digital eficiente que facilite la reserva, mejore la experiencia del cliente y optimice la gestión interna, ofreciendo opciones diferenciadas como el servicio pet-friendly.
            </p>
          </article>

          <article className="card-canvas p-8">
            <Compass className="h-6 w-6 text-[var(--ink-primary)]" strokeWidth={1.7} />
            <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Visión
            </h3>
            <p className="mt-3 text-sm leading-7 text-[var(--ink-secondary)]">
              Ser un hotel reconocido por ofrecer una experiencia cómoda, accesible y segura, destacándose por soluciones tecnológicas innovadoras y servicios que se adapten a las nuevas necesidades del mercado turístico.
            </p>
          </article>
        </div>
      </section>
    </>
  )
}
