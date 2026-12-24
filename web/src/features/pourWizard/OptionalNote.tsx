import { useState } from 'react'
import { Field, controlClassName } from '../../components/ui/Field'
import styles from './FlavorPicker.module.css'

interface OptionalNoteProps {
  id: string
  label: string
  placeholder: string
  value: string | undefined
  onChange: (value: string) => void
}

// Closed until asked for, unless there's already a note to show.
export function OptionalNote({ id, label, placeholder, value, onChange }: OptionalNoteProps) {
  const [startedWithNote] = useState(() => Boolean(value?.trim()))
  const [opened, setOpened] = useState(false)

  if (!startedWithNote && !opened) {
    return (
      <button type="button" className={styles.browse} onClick={() => setOpened(true)}>
        Add a note
        <span aria-hidden="true">+</span>
      </button>
    )
  }
  return (
    <Field label={label} htmlFor={id}>
      {/* Focused only when just opened by tapping, never on arriving at the step. */}
      <textarea id={id} className={controlClassName} rows={3} autoFocus={opened} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </Field>
  )
}
