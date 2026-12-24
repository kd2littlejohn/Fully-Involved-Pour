import myBarHeroImage from '../../assets/my-bar-hero.webp'
import styles from './MyBarHero.module.css'

// My Bar's cinematic header, kept short so the bottles come up sooner. The
// background is a decorative photograph (leather journal, FIP Glencairn,
// decanter) with no interface text baked in; the title is real text laid
// over its dark left side.
export function MyBarHero() {
  return (
    <div className={styles.hero}>
      <img
        className={styles.art}
        src={myBarHeroImage}
        alt=""
        aria-hidden="true"
        width={1236}
        height={736}
        decoding="async"
        fetchPriority="high"
      />
      <h1 className={styles.title}>
        Your Bottles<span className={styles.dot}>.</span>
      </h1>
    </div>
  )
}
