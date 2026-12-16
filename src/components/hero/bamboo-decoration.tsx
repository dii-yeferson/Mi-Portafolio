import Image from 'next/image'

import styles from './bamboo-decoration.module.css'

/** Bambú decorativo del hero: las dos variantes se cargan desde el inicio. */
export function BambooDecoration() {
  return (
    <div className={styles.frame} aria-hidden="true">
      <Image
        src="/images/bamboo-dark.webp"
        alt=""
        fill
        preload
        unoptimized
        sizes="(min-width: 1280px) 44rem, 56vw"
        className={`${styles.image} ${styles.darkImage}`}
      />
      <Image
        src="/images/bamboo-light.webp"
        alt=""
        fill
        preload
        unoptimized
        sizes="(min-width: 1280px) 44rem, 56vw"
        className={`${styles.image} ${styles.lightImage}`}
      />
    </div>
  )
}
