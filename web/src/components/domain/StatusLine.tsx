import type { Bottle } from '../../data/types'
import { bottleStatusLine } from './bottleStatusLine'
import styles from './StatusLine.module.css'

// A bottle's status as one line. Tapping it opens the status picker, unless
// no onClick is given (selection mode) or the bottle has several copies.
export function StatusLine({ bottle, onClick }: { bottle: Bottle; onClick?: () => void }) {
  const { text, color, editable } = bottleStatusLine(bottle)
  const content = (
    <>
      <span className={styles.dot} style={{ background: color }} aria-hidden="true" />
      <span>{text}</span>
    </>
  )
  return editable && onClick ? (
    <button type="button" className={`${styles.line} ${styles.button}`} onClick={onClick} aria-label={`${text}. Change status`}>
      {content}
    </button>
  ) : (
    <div className={styles.line}>{content}</div>
  )
}
