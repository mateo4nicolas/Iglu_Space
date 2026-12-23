import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import AddUserModal from '../components/team/AddUserModal'
import UserInfoModal from '../components/team/UserInfoModal'
import styles from './Equipo.module.css'

export default function EquipoPage() {
  const { profile: myProfile, isAdmin, isSuperAdmin } = useAuth()
  const [profiles, setProfiles] = useState([])
  const [departments, setDepartments] = useState([])
  const [profileDepts, setProfileDepts] = useState({}) // { userId: [deptId, ...] }
  const [cronogramaAccess, setCronogramaAccess] = useState([]) // [userId, ...] con acceso concedido a Cronograma de Contenidos
  const [cobroAccess, setCobroAccess] = useState([]) // [userId, ...] con acceso concedido a Cobro Clientes
  const [estructuraAccess, setEstructuraAccess] = useState([]) // [userId, ...] que pueden modificar la estructura del Informe de Contenidos
  const [loading, setLoading] = useState(true)
  const [editingDepts, setEditingDepts] = useState(null)  // userId being edited for depts
  const [editingName, setEditingName] = useState(null)
  const [nameVal, setNameVal] = useState('')
  const [editingUsername, setEditingUsername] = useState(null)
  const [usernameVal, setUsernameVal] = useState('')
  const [showAddUser, setShowAddUser] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [infoMap, setInfoMap] = useState({}) // { userId: { nombres_completos, jornada_horas } } — solo Supervisor/Admin
  const [infoUserId, setInfoUserId] = useState(null)

  useEffect(() => { fetchAll() }, [isAdmin])

  async function fetchAll() {
    const [{ data: p }, { data: d }, { data: pd }, { data: pa }, { data: fa }, { data: ea }] = await Promise.all([
      supabase.from('profiles').select('*, departments(id, name, color)').order('full_name'),
      supabase.from('departments').select('*').order('name'),
      supabase.from('profile_departments').select('user_id, department_id, departments(id, name, color)'),
      supabase.from('page_access').select('user_id').eq('page', 'cronograma_contenidos'),
      supabase.from('page_access').select('user_id').eq('page', 'cobro_clientes'),
      supabase.from('page_access').select('user_id').eq('page', 'cronograma_estructura'),
    ])
    setProfiles(p || [])
    setDepartments(d || [])
    // Build map: userId -> [deptId, ...]
    const map = {}
    ;(pd || []).forEach(r => {
      if (!map[r.user_id]) map[r.user_id] = []
      map[r.user_id].push(r.department_id)
    })
    setProfileDepts(map)
    setCronogramaAccess((pa || []).map(r => r.user_id))
    setCobroAccess((fa || []).map(r => r.user_id))
    setEstructuraAccess((ea || []).map(r => r.user_id))
    if (isAdmin) {
      const { data: info } = await supabase.from('profile_info').select('user_id, nombres_completos, jornada_horas')
      const im = {}
      ;(info || []).forEach(r => { im[r.user_id] = r })
      setInfoMap(im)
    }
    setLoading(false)
  }

  async function toggleCobroAccess(userId) {
    const has = cobroAccess.includes(userId)
    if (has) {
      await supabase.from('page_access').delete().eq('user_id', userId).eq('page', 'cobro_clientes')
    } else {
      await supabase.from('page_access').insert({ user_id: userId, page: 'cobro_clientes', granted_by: myProfile?.id || null })
    }
    fetchAll()
  }

  async function toggleEstructuraAccess(userId) {
    const has = estructuraAccess.includes(userId)
    if (has) {
      await supabase.from('page_access').delete().eq('user_id', userId).eq('page', 'cronograma_estructura')
    } else {
      await supabase.from('page_access').insert({ user_id: userId, page: 'cronograma_estructura', granted_by: myProfile?.id || null })
    }
    fetchAll()
  }

  async function toggleCronogramaAccess(userId) {
    const has = cronogramaAccess.includes(userId)
    if (has) {
      await supabase.from('page_access').delete().eq('user_id', userId).eq('page', 'cronograma_contenidos')
    } else {
      await supabase.from('page_access').insert({ user_id: userId, page: 'cronograma_contenidos', granted_by: myProfile?.id || null })
    }
    fetchAll()
  }

  async function updateRole(id, role) {
    await supabase.from('profiles').update({ role }).eq('id', id)
    fetchAll()
  }

  async function updateSuperAdmin(id, value) {
    await supabase.from('profiles').update({ is_super_admin: value }).eq('id', id)
    fetchAll()
  }

  async function saveName(id) {
    await supabase.from('profiles').update({ display_name: nameVal.trim() || null }).eq('id', id)
    fetchAll()
    setEditingName(null)
  }

  async function saveUsername(id) {
    await supabase.from('profiles').update({ username: usernameVal.trim() || null }).eq('id', id)
    fetchAll()
    setEditingUsername(null)
  }

  async function saveDepts(userId, selectedDeptIds) {
    // Delete all current, re-insert selected
    await supabase.from('profile_departments').delete().eq('user_id', userId)
    if (selectedDeptIds.length > 0) {
      await supabase.from('profile_departments').insert(
        selectedDeptIds.map(deptId => ({ user_id: userId, department_id: deptId }))
      )
    }
    // Also update primary department_id on profiles to first selection (or null)
    await supabase.from('profiles').update({ department_id: selectedDeptIds[0] || null }).eq('id', userId)
    setEditingDepts(null)
    fetchAll()
  }

  async function deleteUser(id) {
    setDeleting(true)
    setDeleteError('')
    const { data, error: fnError } = await supabase.functions.invoke('admin-delete-user', {
      body: { user_id: id },
    })
    setDeleting(false)
    if (fnError || data?.error) {
      setDeleteError(data?.error || fnError?.message || 'No se pudo eliminar el usuario')
      return
    }
    setConfirmDeleteId(null)
    fetchAll()
  }

  function displayFor(p) {
    return p.username || p.display_name || p.full_name
  }

  if (loading) return <div className={styles.loading}>Cargando equipo...</div>

  return (
    <div className={styles.page}>
      <div className={styles.topbar}>
        <h1 className={styles.pageTitle}>Equipo</h1>
        <span className={styles.sub}>{profiles.length} miembros</span>
        {isAdmin && (
          <button className="btn btn-primary" style={{ fontSize: 12, padding: '5px 12px', marginLeft: 'auto' }} onClick={() => setShowAddUser(true)}>
            + Añadir usuario
          </button>
        )}
      </div>

      {showAddUser && (
        <AddUserModal onClose={() => setShowAddUser(false)} onCreated={fetchAll} />
      )}

      {isAdmin && infoUserId && profiles.find(x => x.id === infoUserId) && (
        <UserInfoModal
          user={profiles.find(x => x.id === infoUserId)}
          info={infoMap[infoUserId]}
          canEdit={isSuperAdmin}
          editorId={myProfile?.id}
          onClose={() => setInfoUserId(null)}
          onSaved={fetchAll}
        />
      )}

      <div className={styles.userList}>
        {profiles.map(p => {
          const userDeptIds = profileDepts[p.id] || []
          const userDepts = departments.filter(d => userDeptIds.includes(d.id))
          return (
            <div key={p.id} className={styles.userCard}>
              <div className={styles.userAvatar}>{displayFor(p)[0].toUpperCase()}</div>
              <div className={styles.userInfo}>
                {/* Display name */}
                {editingName === p.id ? (
                  <div className={styles.nameEditRow}>
                    <input className={styles.nameInput} value={nameVal} onChange={e => setNameVal(e.target.value)} placeholder="Nombre visible" autoFocus onKeyDown={e => e.key === 'Enter' && saveName(p.id)} />
                    <button className="btn btn-primary" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => saveName(p.id)}>Guardar</button>
                    <button className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => setEditingName(null)}>✕</button>
                  </div>
                ) : (
                  <div className={styles.nameRow}>
                    <span className={styles.userName}>
                      {displayFor(p)}
                      {p.id === myProfile?.id && <span className={styles.youTag}>Tú</span>}
                    </span>
                    {(isAdmin || p.id === myProfile?.id) && (
                      <button className={styles.editNameBtn} onClick={() => { setEditingName(p.id); setNameVal(p.display_name || p.full_name) }} title="Editar nombre"><EditIcon /></button>
                    )}
                    {isAdmin && (
                      <button
                        className={`${styles.editNameBtn} ${infoMap[p.id]?.nombres_completos || infoMap[p.id]?.jornada_horas ? styles.infoBtnFilled : ''}`}
                        onClick={() => setInfoUserId(p.id)}
                        title={isSuperAdmin ? 'Información (editar)' : 'Información'}
                      >
                        <InfoIcon />
                      </button>
                    )}
                  </div>
                )}

                {/* Username */}
                {editingUsername === p.id ? (
                  <div className={styles.nameEditRow} style={{ marginTop: 4 }}>
                    <input className={styles.nameInput} value={usernameVal} onChange={e => setUsernameVal(e.target.value)} placeholder="@username" autoFocus onKeyDown={e => e.key === 'Enter' && saveUsername(p.id)} />
                    <button className="btn btn-primary" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => saveUsername(p.id)}>Guardar</button>
                    <button className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => setEditingUsername(null)}>✕</button>
                  </div>
                ) : (
                  <div className={styles.usernameRow}>
                    <span className={styles.usernameTag}>
                      {p.username ? `@${p.username}` : <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>Sin username</span>}
                    </span>
                    {(isAdmin || p.id === myProfile?.id) && (
                      <button className={styles.editNameBtn} onClick={() => { setEditingUsername(p.id); setUsernameVal(p.username || '') }} title="Editar username"><EditIcon /></button>
                    )}
                  </div>
                )}

                {/* Departments */}
                <div className={styles.deptTags}>
                  {userDepts.length === 0
                    ? <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Sin departamento</span>
                    : userDepts.map(d => (
                      <span key={d.id} className={styles.deptTag} style={{ background: d.color + '22', color: d.color, borderColor: d.color + '44' }}>
                        {d.name}
                      </span>
                    ))}
                </div>
              </div>

              <div className={styles.userActions}>
                {isSuperAdmin && p.id !== myProfile?.id ? (
                  <button
                    className={`badge ${p.is_super_admin ? 'badge-admin' : p.role === 'admin' ? 'badge-info' : 'badge-user'}`}
                    style={{ cursor: 'pointer', fontSize: 12 }}
                    onClick={() => {
                      // Cycle: Usuario -> Supervisor -> Admin -> Usuario
                      if (p.is_super_admin) {
                        updateRole(p.id, 'user')
                        updateSuperAdmin(p.id, false)
                      } else if (p.role === 'admin') {
                        updateSuperAdmin(p.id, true)
                      } else {
                        updateRole(p.id, 'admin')
                      }
                    }}
                    title="Clic para cambiar rol"
                  >
                    {p.is_super_admin ? 'Admin' : p.role === 'admin' ? 'Supervisor' : 'Usuario'}
                  </button>
                ) : (
                  <span className={`badge ${p.is_super_admin ? 'badge-admin' : p.role === 'admin' ? 'badge-info' : 'badge-user'}`} style={{ fontSize: 12 }}>
                    {p.is_super_admin ? 'Admin' : p.role === 'admin' ? 'Supervisor' : 'Usuario'}
                  </span>
                )}

                {isAdmin && (
                  editingDepts === p.id ? (
                    <MultiDeptPicker
                      departments={departments}
                      selected={profileDepts[p.id] || []}
                      onSave={sel => saveDepts(p.id, sel)}
                      onCancel={() => setEditingDepts(null)}
                    />
                  ) : (
                    <button className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => setEditingDepts(p.id)}>
                      <DeptIcon /> Departamentos
                    </button>
                  )
                )}

                {isAdmin && !p.is_super_admin && p.role !== 'admin' && (
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: 12, padding: '5px 10px', color: cronogramaAccess.includes(p.id) ? 'var(--accent)' : undefined }}
                    onClick={() => toggleCronogramaAccess(p.id)}
                    title="Dar o quitar acceso a la pestaña Informe de Contenidos"
                  >
                    {cronogramaAccess.includes(p.id) ? '✓ Informe Contenidos' : '+ Informe Contenidos'}
                  </button>
                )}

                {isAdmin && !p.is_super_admin && p.role !== 'admin' && (
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: 12, padding: '5px 10px', color: estructuraAccess.includes(p.id) ? 'var(--accent)' : undefined }}
                    onClick={() => toggleEstructuraAccess(p.id)}
                    title="Dar o quitar permiso para modificar la estructura de la tabla en el Informe de Contenidos"
                  >
                    {estructuraAccess.includes(p.id) ? '✓ Estructura Informe' : '+ Estructura Informe'}
                  </button>
                )}

                {isSuperAdmin && !p.is_super_admin && (
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: 12, padding: '5px 10px', color: cobroAccess.includes(p.id) ? 'var(--accent)' : undefined }}
                    onClick={() => toggleCobroAccess(p.id)}
                    title="Dar o quitar acceso a la pestaña Cobro Clientes (ve y modifica montos)"
                  >
                    {cobroAccess.includes(p.id) ? '✓ Cobro Clientes' : '+ Cobro Clientes'}
                  </button>
                )}

                {isAdmin && p.id !== myProfile?.id && (
                  confirmDeleteId === p.id ? (
                    <div className={styles.nameEditRow}>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>¿Eliminar a {displayFor(p)}?</span>
                      <button className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => { setConfirmDeleteId(null); setDeleteError('') }} disabled={deleting}>No</button>
                      <button className="btn btn-danger" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => deleteUser(p.id)} disabled={deleting}>
                        {deleting ? 'Eliminando...' : 'Sí, eliminar'}
                      </button>
                    </div>
                  ) : (
                    <button className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 10px', color: 'var(--danger)' }} onClick={() => { setConfirmDeleteId(p.id); setDeleteError('') }} title="Eliminar usuario">
                      <TrashIcon /> Eliminar
                    </button>
                  )
                )}
                {confirmDeleteId === p.id && deleteError && (
                  <span style={{ fontSize: 11, color: 'var(--danger)', width: '100%' }}>{deleteError}</span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MultiDeptPicker({ departments, selected, onSave, onCancel }) {
  const [sel, setSel] = useState([...selected])

  function toggle(id) {
    setSel(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])
  }

  return (
    <div className={styles.multiDeptPicker}>
      <div className={styles.multiDeptGrid}>
        {departments.map(d => (
          <button
            key={d.id}
            type="button"
            className={`${styles.deptChip} ${sel.includes(d.id) ? styles.deptChipSel : ''}`}
            style={sel.includes(d.id) ? { borderColor: d.color, background: d.color + '22', color: d.color } : {}}
            onClick={() => toggle(d.id)}
          >
            <span className={styles.deptDot} style={{ background: d.color }} />
            {d.name}
            {sel.includes(d.id) && ' ✓'}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <button className="btn btn-primary" style={{ fontSize: 12, padding: '5px 12px' }} onClick={() => onSave(sel)}>Guardar</button>
        <button className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 12px' }} onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  )
}

function InfoIcon() { return <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.2"/><path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/><circle cx="8" cy="4.9" r="0.85" fill="currentColor"/></svg> }
function EditIcon() { return <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M11 2l3 3-9 9H2v-3l9-9z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/></svg> }
function TrashIcon() { return <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M2.5 4h11M6 4V2.5h4V4M5 4l.5 9.5a1 1 0 001 1h5a1 1 0 001-1L13 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg> }
function DeptIcon() { return <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><rect x="1" y="1" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.2"/><rect x="9" y="1" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.2"/><rect x="1" y="9" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.2"/><rect x="9" y="9" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.2"/></svg> }
