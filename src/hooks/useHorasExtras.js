import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

export const DEFAULT_OBSERVACIONES =
  'Las horas extras registradas fueron consideradas necesarias y oportunas para atender los requerimientos de los distintos departamentos y cumplir con los cronogramas de actividades establecidos. Su realización tuvo como finalidad responder a las solicitudes de los clientes y respetar las fechas previstas para la pauta publicitaria y la programación de contenidos. Estas acciones se priorizaron para asegurar el cumplimiento oportuno de los compromisos asumidos, mantener la coordinación entre áreas y contribuir al adecuado funcionamiento de la agencia.\n\nEste informe consolida horas y aprobaciones; no calcula remuneraciones.'
export const DEFAULT_FIRMA_NOMBRE = 'Gabriela E. Loja'
export const DEFAULT_FIRMA_CARGO = 'Jefa de MKT y Coordinación de Actividades'

export function currentMes() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export function shiftMes(mes, delta) {
  const [y, m] = mes.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export function mesRange(mes) {
  const [y, m] = mes.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return { start: `${mes}-01`, end: `${mes}-${String(last).padStart(2, '0')}` }
}

export function useHorasExtras(mes) {
  const { profile } = useAuth()
  const [people, setPeople] = useState([])
  const [departments, setDepartments] = useState([])
  const [userDepts, setUserDepts] = useState({}) // userId -> [deptId]
  const [rows, setRows] = useState([])
  const [periodo, setPeriodo] = useState(null)
  const [lastFirma, setLastFirma] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const fetchBase = useCallback(async () => {
    const [{ data: p }, { data: info }, { data: d }, { data: pd }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, display_name, username, department_id').order('full_name'),
      supabase.from('profile_info').select('user_id, nombres_completos'),
      supabase.from('departments').select('id, name, color').order('name'),
      supabase.from('profile_departments').select('user_id, department_id'),
    ])
    const infoMap = {}
    ;(info || []).forEach(r => { infoMap[r.user_id] = r.nombres_completos })
    setPeople((p || []).map(x => ({
      ...x,
      nombre: (infoMap[x.id] || '').trim() || x.full_name || x.display_name || x.username || 'Sin nombre',
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')))
    setDepartments(d || [])
    const map = {}
    ;(pd || []).forEach(r => { (map[r.user_id] ||= []).push(r.department_id) })
    setUserDepts(map)
  }, [])

  const fetchMes = useCallback(async () => {
    const { start, end } = mesRange(mes)
    const [{ data: r, error: rErr }, { data: per }, { data: last }] = await Promise.all([
      supabase.from('horas_extras').select('*').gte('fecha', start).lte('fecha', end).order('fecha').order('created_at'),
      supabase.from('horas_extras_periodos').select('*').eq('mes', mes).maybeSingle(),
      supabase.from('horas_extras_periodos').select('firma_nombre, firma_cargo').not('firma_nombre', 'is', null).order('mes', { ascending: false }).limit(1),
    ])
    setLoadError(rErr || null)
    setRows(r || [])
    setPeriodo(per || null)
    setLastFirma(last?.[0] || null)
    setLoading(false)
  }, [mes])

  useEffect(() => { fetchBase() }, [fetchBase])

  useEffect(() => {
    fetchMes()
    const channel = supabase
      .channel(`horas-extras-${mes}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'horas_extras' }, payload => {
        const { start, end } = mesRange(mes)
        if (payload.eventType === 'DELETE') { setRows(prev => prev.filter(x => x.id !== payload.old.id)); return }
        const n = payload.new
        setRows(prev => {
          const others = prev.filter(x => x.id !== n.id)
          return n.fecha >= start && n.fecha <= end ? [...others, n] : others
        })
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [mes, fetchMes])

  function defaultDeptFor(userId) {
    const list = userDepts[userId] || []
    if (list.length) return list[0]
    return people.find(p => p.id === userId)?.department_id || null
  }

  async function addRow({ user_id, department_id, fecha, horas, descripcion }) {
    const { data, error } = await supabase.from('horas_extras').insert({
      user_id, department_id: department_id || null, fecha, horas: Number(horas), descripcion: descripcion?.trim() || null,
      created_by: profile?.id || null,
    }).select('*').single()
    if (!error && data) setRows(prev => [...prev.filter(x => x.id !== data.id), data])
    return { error }
  }

  async function updateRow(id, patch) {
    setRows(prev => prev.map(x => x.id === id ? { ...x, ...patch } : x))
    const { error } = await supabase.from('horas_extras').update(patch).eq('id', id)
    if (error) fetchMes()
    return { error }
  }

  async function removeRow(id) {
    setRows(prev => prev.filter(x => x.id !== id))
    const { error } = await supabase.from('horas_extras').delete().eq('id', id)
    if (error) fetchMes()
    return { error }
  }

  async function savePeriodo(patch) {
    const merged = { ...datosInforme(), ...patch, mes, updated_by: profile?.id || null }
    setPeriodo(merged)
    const { error } = await supabase.from('horas_extras_periodos').upsert(merged, { onConflict: 'mes' })
    if (error) fetchMes()
    return { error }
  }

  function datosInforme() {
    return {
      observaciones: periodo?.observaciones ?? DEFAULT_OBSERVACIONES,
      firma_nombre: periodo?.firma_nombre ?? lastFirma?.firma_nombre ?? DEFAULT_FIRMA_NOMBRE,
      firma_cargo: periodo?.firma_cargo ?? lastFirma?.firma_cargo ?? DEFAULT_FIRMA_CARGO,
    }
  }

  return {
    loading, loadError, people, departments, rows, defaultDeptFor,
    addRow, updateRow, removeRow, datosInforme: datosInforme(), savePeriodo, refetch: fetchMes,
  }
}
