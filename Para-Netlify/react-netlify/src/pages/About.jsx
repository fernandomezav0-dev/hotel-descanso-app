import { BookOpen, Compass, Target } from 'lucide-react'

export default function About() {
  return (
    <>
      <section className="bg-[#f5f5f7] py-16 sm:py-20">
        <div className="container-hotel text-center">
          <h1 className="text-4xl font-semibold text-[#1d1d1f] sm:text-5xl">Sobre nosotros.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-[#6e6e73]">
            Hospitalidad serena en San Isidro respaldada por tecnología moderna y espacios pet-friendly.
          </p>
        </div>
      </section>

      <section className="container-hotel my-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5f5f7] text-[#0071e3]">
            <BookOpen className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h2 className="text-3xl font-semibold text-[#1d1d1f]">Nuestra historia</h2>
          <p className="mt-4 text-base leading-8 text-[#6e6e73]">
            El Descanso Eterno nació con el propósito de ofrecer una experiencia de hospedaje cómoda, segura y accesible para viajeros que buscan atención de calidad respaldada por tecnología. Desde sus inicios, el hotel apostó por una plataforma web que agiliza las operaciones de recepción e incorpora servicios pet-friendly para que los huéspedes disfruten su estadía junto a sus mascotas.
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <article className="card-canvas p-8">
            <Target className="h-6 w-6 text-[#0071e3]" strokeWidth={1.7} />
            <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#1d1d1f]">Misión</h3>
            <p className="mt-3 text-sm leading-7 text-[#6e6e73]">
              Brindar servicios de hospedaje cómodos, accesibles y seguros mediante una plataforma digital eficiente que facilite la reserva, mejore la experiencia del cliente y optimice la gestión interna, ofreciendo opciones diferenciadas como el servicio pet-friendly.
            </p>
          </article>

          <article className="card-canvas p-8">
            <Compass className="h-6 w-6 text-[#1d1d1f]" strokeWidth={1.7} />
            <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#1d1d1f]">Visión</h3>
            <p className="mt-3 text-sm leading-7 text-[#6e6e73]">
              Ser un hotel reconocido por ofrecer una experiencia cómoda, accesible y segura, destacándose por soluciones tecnológicas innovadoras y servicios que se adapten a las nuevas necesidades del mercado turístico.
            </p>
          </article>
        </div>
      </section>
    </>
  )
}
