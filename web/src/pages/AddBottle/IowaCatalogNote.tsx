import type { IowaListing, IowaMatch } from '../../features/barcode/iowaNameMatch'
import styles from './IowaCatalogNote.module.css'

export interface IowaCredit {
  publisher: string
  source: string
  license: string
  reportAsOf: string
}

interface IowaCatalogNoteProps {
  match: Exclude<IowaMatch, { kind: 'none' }>
  credit: IowaCredit
  /** The listing whose details are in the form, once there is one. */
  chosen: IowaListing | null
  bottleSize: string
  proof: string
  onChoose: (listing: IowaListing) => void
  onDismiss: () => void
  onSize: (ml: number) => void
}

function sizeLabel(ml: number): string {
  return ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`
}

function facts(listing: IowaListing): string {
  return [
    listing.type,
    listing.proofVaries ? 'proof varies' : listing.proof !== null ? `${listing.proof} proof` : null,
    listing.ageStatement,
    listing.sizes.map(sizeLabel).join(', '),
  ]
    .filter(Boolean)
    .join(' · ')
}

// What the Iowa catalog contributed: the listing used, or the ones to choose
// from, plus the two things only the user can say (their size and proof).
export function IowaCatalogNote({ match, credit, chosen, bottleSize, proof, onChoose, onDismiss, onSize }: IowaCatalogNoteProps) {
  return (
    <div className={styles.note} role="group" aria-label="Iowa catalog">
      {chosen ? (
        <>
          <p className={styles.text} role="status">
            Matched in the Iowa catalog: <strong>{chosen.name}</strong>
          </p>
          <p className={styles.facts}>{facts(chosen)}</p>
          {chosen.proofVaries && !proof ? <p className={styles.text}>Proof varies for this one. Enter the proof on your label.</p> : null}
          {!bottleSize && chosen.sizes.length > 0 ? (
            <div className={styles.sizes} role="group" aria-label="Your bottle's size">
              <span className={styles.text}>Your bottle:</span>
              {chosen.sizes.map((ml) => (
                <button key={ml} type="button" className={styles.size} onClick={() => onSize(ml)}>
                  {sizeLabel(ml)}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : match.kind === 'choices' ? (
        <>
          <p className={styles.text} role="status">
            {match.listings.length === 1 ? 'Is this your bottle?' : 'Which one is yours?'}
          </p>
          <ul className={styles.choices}>
            {match.listings.map((listing) => (
              <li key={listing.key}>
                <button type="button" className={styles.choice} onClick={() => onChoose(listing)}>
                  <span className={styles.choiceName}>{listing.name}</span>
                  <span className={styles.facts}>{facts(listing)}</span>
                </button>
              </li>
            ))}
          </ul>
          {match.more ? <p className={styles.facts}>There are more. Add to the name to narrow it down.</p> : null}
          <button type="button" className={styles.dismiss} onClick={onDismiss}>
            None of these
          </button>
        </>
      ) : null}
      <p className={styles.credit}>
        <a href={credit.source} target="_blank" rel="noreferrer">
          {credit.publisher}
        </a>{' '}
        · {credit.reportAsOf} ·{' '}
        <a href={credit.license} target="_blank" rel="noreferrer">
          CC BY 4.0
        </a>
      </p>
    </div>
  )
}
