import { useState } from 'react'
import styles from './DivisionCuentas.module.css'

// Vista integrada de la plataforma de División de cuentas (se muestra en vivo dentro de IGLU Space)
const DIVISION_CUENTAS_URL = 'https://firmas.igluestudiocreativo.com/d/f52fdffa-077e-4be5-93f4-67d7f1f8a1bb'

export default function DivisionCuentasPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)

  function reload() {
    setLoading(true)
    setReloadKey(k => k + 1)
  }

  return (
    <div className={styles.page}>
      <div className={styles.topbar}>
        <div>
          <h1 className={styles.pageTitle}>División de cuentas</h1>
          <p className={styles.pageSubtitle}>Información actualizada en tiempo real</p>
        </div>
        <div className={styles.actions}>
          <button className={styles.btn} onClick={reload}>↻ Actualizar</button>
          <a className={styles.btn} href={DIVISION_CUENTAS_URL} target="_blank" rel="noopener noreferrer">Abrir aparte ↗</a>
        </div>
      </div>

      <div className={styles.frameWrap}>
        {loading && <div className={styles.loading}>Cargando División de cuentas...</div>}
        <iframe
          key={reloadKey}
          src={DIVISION_CUENTAS_URL}
          title="División de cuentas"
          className={styles.frame}
          onLoad={() => setLoading(false)}
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    </div>
  )
}
