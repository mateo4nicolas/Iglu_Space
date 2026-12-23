// Departamentos con vista CM (Community Manager y Guionización). Se identifican por nombre.
export function isCMDepartmentName(name) {
  return /community|guioniz|(^|\W)cm(\W|$)/i.test(String(name || ''))
}

// Columna de supervisor: misma regla que usa el resto de la app.
export function isSupervisorColumn(c) {
  return c.owner_role === 'admin' || (!c.owner_role && c.auto_assign_to !== 'user')
}
