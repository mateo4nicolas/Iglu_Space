import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import styles from './AddUserModal.module.css'

const JORNADAS = [4, 6, 8]

export default function UserInfoModal({ user, info, canEdit, editorId, onClose, onSaved }) {
  const [nombres, setNombres] = useState(info?.nombres_completos || '')
  const [jornada, setJornada] = useState(info?.jornada_horas || null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const displayName = user.username || user.display_name || user.full_name

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canEdit) return
    setSaving(true)
    setError('')
    const { error: err } = await supabase.from('profile_info').upsert({
      user_id: user.id,
      nombres_completos: nombres.trim() || null,
      jornada_horas: jornada,
      updated_by: editorId || null,
    })
    setSaving(false)
    if (err) {
      setError(err.message || 'No se pudo guardar')
      return
    }
    onSaved?.()
    onClose()
  }

  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2 className={styles.title}>Información · {displayName}</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Cerrar">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
          </button>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label className={styles.label}>Nombres completos</label>
            {canEdit ? (
              <input
                className={styles.input}
                value={nombres}
                onChange={e => setNombres(e.target.value)}
                placeholder="Nombres y apellidos"
                autoFocus
              />
            ) : (
              <div style={{ fontSize: 14, color: nombres ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {nombres || 'Sin registrar'}
              </div>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Jornada</label>
            {canEdit ? (
              <div style={{ display: 'flex', gap: 6 }}>
                {JORNADAS.map(h => (
                  <button
                    key={h}
                    type="button"
                    className={`btn ${jornada === h ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ fontSize: 13, padding: '7px 14px', flex: 1 }}
                    onClick={() => setJornada(jornada === h ? null : h)}
                  >
                    {h} horas
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 14, color: jornada ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {jornada ? `${jornada} horas` : 'Sin registrar'}
              </div>
            )}
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.footer}>
            {canEdit ? (
              <>
                <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : 'Guardar'}
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cerrar</button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
