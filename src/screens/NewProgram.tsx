import { useState } from 'react'
import type { Template } from '../lib/templates'
import type { Unit } from '../lib/types'
import ProgramBuilder from './ProgramBuilder'
import TemplatePicker from './TemplatePicker'

type Props = { uid: string; unit: Unit; firstRun: boolean; onCreated: (programId: string) => void; onCancel?: () => void }

/** New program flow: choose a split, then build it day by day. */
export default function NewProgram({ uid, unit, firstRun, onCreated, onCancel }: Props) {
  const [template, setTemplate] = useState<Template | null>(null)
  if (!template) return <TemplatePicker firstRun={firstRun} onCancel={onCancel} onChoose={t => { setTemplate(t); window.scrollTo({ top: 0 }) }} />
  return <ProgramBuilder key={template.id} uid={uid} unit={unit} template={template} firstRun={firstRun} onCreated={onCreated} onBack={() => setTemplate(null)} />
}
