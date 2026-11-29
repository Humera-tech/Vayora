/** "Built for" — five audiences, each with one example action Vayora would suggest. */
import NavIcon, { type NavIconName } from '../layout/NavIcon'
import { CONTAINER, FadeUp, SectionHead } from './shared'

const AUDIENCES: { icon: NavIconName; who: string; action: string }[] = [
  { icon: 'person', who: 'Citizens', action: 'Walk before 7 am; keep windows shut after dusk.' },
  { icon: 'school', who: 'Schools', action: 'Move Friday’s assembly indoors.' },
  { icon: 'hospital', who: 'Hospitals', action: 'Add a respiratory shift for Thursday night.' },
  { icon: 'commuter', who: 'Commuters', action: 'Take the metro, not the bike, on Friday.' },
  { icon: 'admin', who: 'City administrators', action: 'Send dust crews to Anand Vihar before Thursday.' },
]

export default function Audiences() {
  return (
    <section id="for-whom" aria-labelledby="for-whom-title" className="scroll-mt-16 py-28 sm:py-36">
      <div className={CONTAINER}>
        <SectionHead id="for-whom-title" eyebrow="Built for" title={<>Advice that fits <span className="italic text-accent-soft">who you are.</span></>} />
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {AUDIENCES.map((a, i) => (
            <li key={a.who} className="h-full">
              <FadeUp delay={i * 80} className="h-full">
                <div className="flex h-full flex-col rounded-3xl border border-line/70 bg-base/35 p-6 transition-colors duration-500 hover:border-accent/70">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-gold">
                    <NavIcon name={a.icon} size={20} />
                  </span>
                  <h3 className="mt-6 text-[0.95rem] font-semibold text-ink">{a.who}</h3>
                  <p className="mt-3 font-display text-[1.25rem] leading-snug text-ink-muted italic">“{a.action}”</p>
                </div>
              </FadeUp>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
