import { useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { parseLocalDate } from '../../data/localDate'
import { useUserData } from '../../hooks/useUserData'
import { downloadUserDataExport } from '../../features/profile/dataExport'
import type { TagField } from '../../features/flavorTaxonomy/normalizeTags'
import { planTagCleanup, reverseTagChanges, type TagChange } from '../../features/flavorTaxonomy/tagCleanup'
import styles from './FlavorTagCleanup.module.css'

const FIELD_LABEL: Record<TagField, string> = { noseAromas: 'Nose', palateFlavors: 'Palate', finishTags: 'Finish' }
const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const pourCount = (n: number) => `${n} ${n === 1 ? 'pour' : 'pours'}`

// Cleans up repeated or misspelled flavor tags on pours saved before tags
// were normalized on save. Shows every change first, needs a backup before
// Apply is available, and writes only the lists shown.
export function FlavorTagCleanup() {
  const { userDoc, applyPourTagChanges } = useUserData()
  const plan = useMemo(() => planTagCleanup(userDoc.pours, userDoc.bottles), [userDoc.pours, userDoc.bottles])
  const [backedUp, setBackedUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [applied, setApplied] = useState<TagChange[] | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  async function run(changes: TagChange[], undo: boolean) {
    setBusy(true)
    setError(false)
    try {
      const { applied: done, skipped } = await applyPourTagChanges(changes)
      setApplied(undo || done === 0 ? null : changes)
      const lists = `${done} tag ${done === 1 ? 'list' : 'lists'}`
      const left = skipped > 0 ? ` ${skipped} had changed since and ${skipped === 1 ? 'was' : 'were'} left alone.` : ''
      setStatus(`${undo ? 'Put back' : 'Cleaned up'} ${lists}.${left}`)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.panel}>
      {status ? <output className={styles.text}>{status}</output> : null}
      {error ? (
        <p role="alert" className={styles.text}>
          Nothing was changed. Check your connection and try again.
        </p>
      ) : null}

      {applied ? (
        <div className={styles.actions}>
          <Button variant="secondary" disabled={busy} onClick={() => void run(reverseTagChanges(applied), true)}>
            Undo
          </Button>
        </div>
      ) : plan.length === 0 ? (
        status ? null : <p className={styles.text}>Every pour’s flavor tags are already tidy.</p>
      ) : (
        <>
          <p className={styles.text}>
            Preview only: nothing changes until you apply it. Notes, ratings and dates are never touched. Tags in all lowercase came from AI
            Tasting Note rather than your taps.
          </p>
          <ul className={styles.list}>
            {plan.map((item) => (
              <li key={item.pourId} className={styles.item}>
                <p className={styles.bottle}>
                  {item.bottleName}, {dateFormatter.format(parseLocalDate(item.date))}
                </p>
                {item.changes.map((c) => (
                  <dl key={c.field} className={styles.change}>
                    <dt>{FIELD_LABEL[c.field]} now</dt>
                    <dd>{c.before.join(', ')}</dd>
                    <dt>After</dt>
                    <dd>{c.after.join(', ') || 'None'}</dd>
                  </dl>
                ))}
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Button
              variant={backedUp ? 'secondary' : 'primary'}
              onClick={() => {
                downloadUserDataExport(userDoc)
                setBackedUp(true)
              }}
            >
              Download Backup
            </Button>
            <Button variant={backedUp ? 'primary' : 'secondary'} disabled={!backedUp || busy} onClick={() => void run(plan.flatMap((p) => p.changes), false)}>
              {busy ? 'Applying…' : `Apply to ${pourCount(plan.length)}`}
            </Button>
          </div>
          {backedUp ? <p className={styles.text}>Check that the backup file saved before you apply.</p> : null}
        </>
      )}
    </div>
  )
}
