import { useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { IC } from '../lib/icons'
import { CUSTOM, TEMPLATES, type Template } from '../lib/templates'

type Props = {
  firstRun: boolean
  onChoose: (template: Template) => void
  onCancel?: () => void
}

/** Step one of a new program: choose the shape of the week. Exercises are picked day by day next. */
export default function TemplatePicker({ firstRun, onChoose, onCancel }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <>
      <header>
        {firstRun && <div className="brand small">Split</div>}
        <h1>{firstRun ? 'Choose your split' : 'New program'}</h1>
        <p className="sub">Pick how your week is laid out. Next, you choose the exercises for each day.</p>
      </header>
      {onCancel && <button type="button" className="linkbtn" onClick={onCancel}><ChevronLeft {...IC} />Programs</button>}
      <div className="list" style={{ marginTop: 12 }}>
        {[...TEMPLATES, CUSTOM].map(t => (
          <section key={t.id} className={'ex tpl' + (t.id === 'custom' ? ' blank' : '')}>
            <div className="hhead">
              <div>
                <div className="hdate">{t.name}</div>
                <div className="hday">{t.id === 'custom' ? 'Your days, your muscles' : `${t.days.length} days · ${t.level}`}</div>
              </div>
              <button type="button" className="btn" onClick={() => onChoose(t)}>{t.id === 'custom' ? 'Build' : 'Choose'}</button>
            </div>
            <p className="note" style={{ margin: 0 }}>{t.summary}</p>
            {t.id !== 'custom' && (
              <>
                <button type="button" className="linkbtn small left" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)}>
                  {open === t.id ? 'Hide days' : 'See the days'}
                </button>
                {open === t.id && (
                  <ul className="hlist">
                    {t.days.map(d => (
                      <li key={d.title}><span>{d.title}</span><span className="hsets">{d.muscles.join(', ')}</span></li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
