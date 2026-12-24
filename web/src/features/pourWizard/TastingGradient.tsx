import { colorForTag } from './tagColors'
import styles from './TastingGradient.module.css'

// A pour's flavors as one color bar. Decorative: the flavors themselves are
// listed as tags under Nose, Palate and Finish.
export function TastingGradient({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null

  const colors = tags.map(colorForTag)
  const background = colors.length === 1 ? colors[0] : `linear-gradient(90deg, ${colors.join(', ')})`

  return <div className={styles.bar} style={{ background }} aria-hidden="true" />
}
