import { useEffect, useMemo, useRef, useState } from 'react'
import { useHorasExtras, currentMes, shiftMes, mesRange } from '../hooks/useHorasExtras'
import { cycleLabel } from '../utils/cycleLabel'
import { esFinDeSemana, fmtHoras } from '../utils/horasExtrasPdf'
import styles from './HorasExtras.module.css'

function BufferedField({ value, onCommit, className, placeholder, type = 'text', multiline = false, ...rest }) {
  const [val, setVal] = useState(value ?? '')
  const editingRef = useRef(false)
  useEffect(() => { if (!editingRef.current) setVal(value ?? '') }, [value])
  const props = {
    className, placeholder, value: val,
    onFocus: () => { editingRef.current = true },
    onChange: e => setVal(e.target.value),
    onBlur: () => { editingRef.current = false; if (String(val) !== String(value ?? '')) onCommit(val) },
    ...rest,
  }
  return multiline ? <textarea {...props} /> : <input type={type} {...props} />
}

function errorText(error) {
  const m = error?.message || String(error || '')
  if (error?.code === '42P01' || error?.code === 'PGRST205' || /does not exist|schema cache/i.test(m)) {
    return 'La tabla de horas extras no existe en Supabase. Corre el archivo sql/2026-12-horas-extras.sql en el SQL Editor.'
  }
  if (error?.code === '42501' || /row-level security|permission/i.test(m)) {
    return 'Tu usuario no tiene permiso para guardar horas extras (solo Supervisor o Admin).'
  }
  return `No se pudo guardar: ${m}`
}

const EMPTY = { user_id: '', department_id: '', fecha: '', horas: '', descripcion: '' }

export default function HorasExtrasPage() {
  const [mes, setMes] = useState(currentMes())
  const {
    loading, loadError, people, departments, rows, defaultDeptFor, addRow, updateRow, removeRow, datosInforme, savePeriodo,
  } = useHorasExtras(mes)
  const [draft, setDraft] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [showDatos, setShowDatos] = useState(false)
  const [msg, setMsg] = useState(null) // { type: 'error'|'ok', text }
  const { start, end } = mesRange(mes)

  useEffect(() => { setDraft(d => ({ ...d, fecha: '' })) }, [mes])

  const peopleMap = useMemo(() => Object.fromEntries(people.map(p => [p.id, p])), [people])
  const deptMap = useMemo(() => Object.fromEntries(departments.map(d => [d.id, d])), [departments])

  const sorted = useMemo(() => [...rows].sort((a, b) =>
    a.fecha === b.fecha ? (peopleMap[a.user_id]?.nombre || '').localeCompare(peopleMap[b.user_id]?.nombre || '', 'es') : a.fecha > b.fecha ? 1 : -1
  ), [rows, peopleMap])

  const total = rows.reduce((s, r) => s + (Number(r.horas) || 0), 0)
  const nColab = new Set(rows.map(r => r.user_id)).size

  function setUser(userId) {
    setDraft(d => ({ ...d, user_id: userId, department_id: userId ? (defaultDeptFor(userId) || '') : '' }))
  }

  async function handleAdd(e) {
    e.preventDefault()
    setMsg(null)
    const h = Number(String(draft.horas).replace(',', '.'))
    if (!draft.user_id) return setMsg({ type: 'error', text: 'Selecciona el nombre del colaborador.' })
    if (!draft.fecha) return setMsg({ type: 'error', text: 'Selecciona la fecha.' })
    if (draft.fecha < start || draft.fecha > end) return setMsg({ type: 'error', text: `La fecha debe estar dentro de ${cycleLabel(mes, '1_31')}.` })
    if (!(h > 0) || h > 24) return setMsg({ type: 'error', text: 'Ingresa el número de horas extra (mayor a 0, máximo 24).' })
    setSaving(true)
    const { error } = await addRow({ ...draft, horas: h })
    setSaving(false)
    if (error) return setMsg({ type: 'error', text: errorText(error) })
    setMsg({ type: 'ok', text: 'Registro agregado.' })
    setDraft(d => ({ ...EMPTY, fecha: d.fecha }))
  }

  function handleRemove(r) {
    const n = peopleMap[r.user_id]?.nombre || 'este colaborador'
    if (window.confirm(`¿Eliminar el registro de ${n} del ${r.fecha.split('-').reverse().join('/')}?`)) removeRow(r.id)
  }

  async function handleDownload() {
    setMsg(null)
    if (rows.length === 0) return setMsg({ type: 'error', text: `No hay horas extras registradas en ${cycleLabel(mes, '1_31')} para generar el informe.` })
    setDownloading(true)
    try {
      const { generarInformeHorasExtras } = await import('../utils/horasExtrasPdf')
      await generarInformeHorasExtras({
        mes,
        datos: datosInforme,
        rows: rows.map(r => ({
          ...r,
          nombre: peopleMap[r.user_id]?.nombre || 'Sin nombre',
          departamento: deptMap[r.department_id]?.name || '',
        })),
      })
    } catch (err) {
      console.error(err)
      setMsg({ type: 'error', text: `No se pudo generar el informe: ${err?.message || err}` })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.topbar}>
        <div>
          <h1 className={styles.pageTitle}>Horas Extras</h1>
          <p className={styles.pageSubtitle}>Registro de horas extras por periodo</p>
        </div>
        <div className={styles.topActions}>
          <div className={styles.monthNav}>
            <button className={styles.monthNavBtn} onClick={() => setMes(m => shiftMes(m, -1))} aria-label="Mes anterior"><ChevronLeftIcon /></button>
            <span className={styles.monthNavLabel}>{cycleLabel(mes, '1_31')}</span>
            <button className={styles.monthNavBtn} onClick={() => setMes(m => shiftMes(m, 1))} aria-label="Mes siguiente"><ChevronRightIcon /></button>
          </div>
          <button type="button" className="btn btn-primary" style={{ fontSize: 12 }} onClick={handleDownload} disabled={downloading}>
            <DownloadIcon /> {downloading ? 'Generando...' : 'Descargar informe'}
          </button>
        </div>
      </div>

      <div className={styles.kpis}>
        <div className={styles.kpi}><span className={styles.kpiNum}>{fmtHoras(total)} h</span><span className={styles.kpiLabel}>Total registrado</span></div>
        <div className={styles.kpi}><span className={styles.kpiNum}>{rows.length}</span><span className={styles.kpiLabel}>Actividades</span></div>
        <div className={styles.kpi}><span className={styles.kpiNum}>{nColab}</span><span className={styles.kpiLabel}>Colaboradores</span></div>
      </div>

      <form className={styles.addCard} onSubmit={handleAdd}>
        <select className={styles.input} value={draft.user_id} onChange={e => setUser(e.target.value)}>
          <option value="">Nombre…</option>
          {people.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
        <select className={styles.input} value={draft.department_id} onChange={e => setDraft(d => ({ ...d, department_id: e.target.value }))}>
          <option value="">Departamento…</option>
          {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <input type="date" className={styles.input} min={start} max={end} value={draft.fecha} onChange={e => setDraft(d => ({ ...d, fecha: e.target.value }))} />
        <input type="text" inputMode="decimal" className={`${styles.input} ${styles.inputHoras}`} placeholder="# Horas" value={draft.horas} onChange={e => setDraft(d => ({ ...d, horas: e.target.value.replace(/[^0-9.,]/g, '') }))} />
        <input className={`${styles.input} ${styles.inputDesc}`} placeholder="Descripción / Razón" value={draft.descripcion} onChange={e => setDraft(d => ({ ...d, descripcion: e.target.value }))} />
        <button type="submit" className="btn btn-primary" style={{ fontSize: 12 }} disabled={saving}>
          {saving ? 'Guardando...' : '+ Agregar'}
        </button>
      </form>

      {loadError && <div className={styles.msgError}>{errorText(loadError).replace('No se pudo guardar', 'No se pudo cargar')}</div>}
      {msg && <div className={msg.type === 'error' ? styles.msgError : styles.msgOk}>{msg.text}</div>}

      {loading ? (
        <div className={styles.empty}>Cargando horas extras...</div>
      ) : sorted.length === 0 ? (
        <div className={styles.empty}>No hay horas extras registradas en {cycleLabel(mes, '1_31')}.</div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Departamento</th>
                <th>Fecha</th>
                <th className={styles.hoursCol}># Horas Extra</th>
                <th>Descripción / Razón</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map(r => (
                <tr key={r.id}>
                  <td className={styles.nameCell}>
                    <select className={styles.cellSelect} value={r.user_id} onChange={e => updateRow(r.id, { user_id: e.target.value })}>
                      {!peopleMap[r.user_id] && <option value={r.user_id}>Sin nombre</option>}
                      {people.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    </select>
                  </td>
                  <td>
                    <select className={styles.cellSelect} value={r.department_id || ''} onChange={e => updateRow(r.id, { department_id: e.target.value || null })}>
                      <option value="">—</option>
                      {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </td>
                  <td>
                    <input type="date" className={styles.cellInput} min={start} max={end} value={r.fecha} onChange={e => e.target.value && updateRow(r.id, { fecha: e.target.value })} />
                    <span className={esFinDeSemana(r.fecha) ? styles.tagFinde : styles.tagSemana}>{esFinDeSemana(r.fecha) ? 'Fin de semana' : 'Entre semana'}</span>
                  </td>
                  <td className={styles.hoursCol}>
                    <BufferedField
                      type="number" min="0.5" max="24" step="0.5"
                      className={`${styles.cellInput} ${styles.hoursInput}`}
                      value={r.horas}
                      onCommit={v => { const n = Number(v); if (n > 0 && n <= 24) updateRow(r.id, { horas: n }) }}
                    />
                  </td>
                  <td className={styles.descCell}>
                    <BufferedField
                      multiline rows={2}
                      className={`${styles.cellInput} ${styles.descInput}`}
                      placeholder="Descripción / Razón"
                      value={r.descripcion || ''}
                      onCommit={v => updateRow(r.id, { descripcion: v.trim() || null })}
                    />
                  </td>
                  <td>
                    <button type="button" className={styles.removeBtn} title="Eliminar registro" onClick={() => handleRemove(r)}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Total general · {rows.length} {rows.length === 1 ? 'registro' : 'registros'} · {nColab} {nColab === 1 ? 'colaborador' : 'colaboradores'}</td>
                <td className={styles.hoursCol}>{fmtHoras(total)} h</td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <div className={styles.datosCard}>
        <button type="button" className={styles.datosToggle} onClick={() => setShowDatos(v => !v)}>
          <span>Datos del informe · {cycleLabel(mes, '1_31')}</span>
          <span className={styles.datosHint}>{showDatos ? 'Ocultar' : 'Observaciones y firma'}</span>
        </button>
        {showDatos && (
          <div className={styles.datosBody}>
            <label className={styles.label}>Observaciones de control (justificación operativa)</label>
            <BufferedField
              key={`obs-${mes}`}
              multiline rows={6}
              className={styles.textarea}
              value={datosInforme.observaciones}
              onCommit={v => savePeriodo({ observaciones: v })}
            />
            <div className={styles.firmaRow}>
              <div className={styles.firmaField}>
                <label className={styles.label}>Firma · Nombre</label>
                <BufferedField key={`fn-${mes}`} className={styles.input} value={datosInforme.firma_nombre} onCommit={v => savePeriodo({ firma_nombre: v.trim() })} />
              </div>
              <div className={styles.firmaField}>
                <label className={styles.label}>Firma · Cargo</label>
                <BufferedField key={`fc-${mes}`} className={styles.input} value={datosInforme.firma_cargo} onCommit={v => savePeriodo({ firma_cargo: v.trim() })} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ChevronLeftIcon() { return <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg> }
function ChevronRightIcon() { return <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg> }
function DownloadIcon() { return <svg width="13" height="13" viewBox="0 0 16 16" fill="none" style={{ marginRight: 4, verticalAlign: '-2px' }}><path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 13.5h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg> }
