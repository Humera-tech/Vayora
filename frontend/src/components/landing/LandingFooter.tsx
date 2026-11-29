/** Landing footer — logo + tagline, product/data/project columns, hairline top border. */
import Logo from '../common/Logo'
import { CONTAINER } from './shared'

const COLUMNS: { title: string; items: string[] }[] = [
  { title: 'Product', items: ['72-hour forecast', 'Live AQI map', 'Early alerts', 'Trust Meter'] },
  { title: 'Data', items: ['CPCB via OpenCity', 'Open-Meteo / CAMS'] },
  { title: 'Project', items: ['PS 1704 · UrbanTech', 'Team: [Team member names]'] },
]

export default function LandingFooter() {
  return (
    <footer className="border-t border-line/70">
      <div className={`${CONTAINER} grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]`}>
        <div>
          <Logo to="/" size={38} />
          <p className="mt-4 text-sm text-ink-muted">Predicting Pollution. Enabling Action.</p>
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <p className="eyebrow">{c.title}</p>
            <ul className="mt-4 space-y-2 text-sm text-ink-muted">
              {c.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className={`${CONTAINER} border-t border-line/50 py-6 text-xs text-ink-muted`}>
        © {new Date().getFullYear()} Vayora · Delhi air-quality forecasts for public good.
      </div>
    </footer>
  )
}
