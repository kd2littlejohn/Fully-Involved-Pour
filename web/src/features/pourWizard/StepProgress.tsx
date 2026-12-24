import styles from './StepProgress.module.css'

interface StepProgressProps {
  // 0 to 1 per step.
  progress: number[]
  activeIndex: number
}

export function StepProgress({ progress, activeIndex }: StepProgressProps) {
  const step = `Step ${activeIndex + 1} of ${progress.length}`
  const percent = Math.round((progress.reduce((a, b) => a + b, 0) / progress.length) * 100)
  return (
    <div className={styles.wrap}>
      <div className={styles.bar} role="progressbar" aria-label="Pour progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${step}, ${percent}% filled in`}>
        {progress.map((value, i) => (
          <span key={i} className={i === activeIndex ? `${styles.segment} ${styles.active}` : styles.segment}>
            <span className={styles.fill} data-testid="step-fill" style={{ width: `${value * 100}%` }} />
          </span>
        ))}
      </div>
      <span className={styles.step} aria-hidden="true">
        {step}
      </span>
    </div>
  )
}
