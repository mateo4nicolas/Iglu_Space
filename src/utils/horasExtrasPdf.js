// Informe de Horas Extras en PDF (A4 vertical) con la plantilla de fondo de IGLÜ.
// Página 1: resumen general, KPIs, consolidado por colaborador y observaciones.
// Página 2+: detalle de actividades extraordinarias y firma.

const PAGE = { w: 595.28, h: 841.89 }
const M_L = 56.2
const M_R = 541.2
const BOTTOM = 745

const C = {
  title: [81, 68, 95],      // #51445F
  text: [63, 63, 63],       // #3F3F3F
  muted: [110, 100, 115],   // #6E6473
  label: [138, 127, 142],   // #8A7F8E
  head: [242, 233, 242],    // #F2E9F2
  soft: [249, 245, 250],    // #F9F5FA
  alt: [251, 249, 251],     // #FBF9FB
  white: [254, 254, 254],
  border: [204, 194, 207],  // #CCC2CF
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export function esFinDeSemana(fecha) {
  const [y, m, d] = String(fecha).slice(0, 10).split('-').map(Number)
  const day = new Date(y, m - 1, d).getDay()
  return day === 0 || day === 6
}
export function fmtHoras(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100
  return Number.isInteger(v) ? String(v) : v.toLocaleString('es-EC', { maximumFractionDigits: 2 })
}
function fmtFecha(fecha) {
  const [y, m, d] = String(fecha).slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`

async function loadImage(url) {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise(resolve => {
      const fr = new FileReader()
      fr.onload = () => resolve(fr.result)
      fr.onerror = () => resolve(null)
      fr.readAsDataURL(blob)
    })
  } catch { return null }
}

/**
 * @param {object} p
 * @param {string} p.mes  YYYY-MM
 * @param {Array<{nombre, departamento, fecha, horas, descripcion}>} p.rows
 * @param {{observaciones, firma_nombre, firma_cargo}} p.datos
 */
export async function generarInformeHorasExtras({ mes, rows, datos }) {
  const jspdfMod = await import('jspdf')
  const jsPDF = jspdfMod.jsPDF || jspdfMod.default
  const bg = await loadImage('/plantilla-informe.png')
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' })

  const [y, m] = mes.split('-').map(Number)
  const mesNombre = MESES[m - 1]
  const periodoLower = `${mesNombre} de ${y}`
  const periodoUpper = `${mesNombre.toUpperCase()} ${y}`

  const registros = [...rows].sort((a, b) => (a.fecha > b.fecha ? 1 : a.fecha < b.fecha ? -1 : a.nombre.localeCompare(b.nombre, 'es')))
  const total = registros.reduce((s, r) => s + (Number(r.horas) || 0), 0)
  const hFinde = registros.filter(r => esFinDeSemana(r.fecha)).reduce((s, r) => s + (Number(r.horas) || 0), 0)
  const hSemana = total - hFinde

  const porColab = {}
  registros.forEach(r => {
    const k = r.user_id || r.nombre
    if (!porColab[k]) porColab[k] = { nombre: r.nombre, departamento: r.departamento, registros: 0, horas: 0 }
    porColab[k].registros += 1
    porColab[k].horas += Number(r.horas) || 0
  })
  const consolidado = Object.values(porColab).sort((a, b) => b.horas - a.horas || a.nombre.localeCompare(b.nombre, 'es'))
  const nColab = consolidado.length

  // ── helpers ──
  const font = (style, size, color) => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
  }
  const rect = (x, yy, w, h, fill, stroke) => {
    if (fill) doc.setFillColor(...fill)
    if (stroke) { doc.setDrawColor(...stroke); doc.setLineWidth(0.6) }
    doc.rect(x, yy, w, h, fill && stroke ? 'FD' : fill ? 'F' : 'S')
  }
  const paintBg = () => { if (bg) doc.addImage(bg, 'PNG', 0, 0, PAGE.w, PAGE.h, 'plantilla', 'FAST') }

  // Texto con tramos en negrita, con salto de línea automático
  function richParagraph(segments, x, yy, maxW, size = 9, lineH = 13.6, color = C.text) {
    const words = []
    segments.forEach(s => String(s.t).split(/(\s+)/).filter(Boolean).forEach(w => words.push({ w, bold: !!s.bold })))
    let line = []
    let lineW = 0
    const flush = () => {
      let cx = x
      while (line.length && /^\s+$/.test(line[line.length - 1].w)) line.pop()
      line.forEach(t => { font(t.bold ? 'bold' : 'normal', size, color); doc.text(t.w, cx, yy); cx += doc.getTextWidth(t.w) })
      line = []; lineW = 0; yy += lineH
    }
    words.forEach(t => {
      font(t.bold ? 'bold' : 'normal', size, color)
      const w = doc.getTextWidth(t.w)
      if (/^\s+$/.test(t.w)) { if (line.length) { line.push(t); lineW += w } return }
      if (lineW + w > maxW && line.length) flush()
      line.push(t); lineW += w
    })
    if (line.length) flush()
    return yy
  }

  function header(subtitleFn) {
    paintBg()
    font('bold', 9, C.title)
    doc.text('IGLÜ TRÁFICO DIGITAL   /   DEPARTAMENTO OPERATIVO', M_L, 90.5)
    font('bold', 19, C.title)
    doc.text('INFORME DE HORAS EXTRAS', M_L, 119.5)
    const yy = subtitleFn()
    doc.setDrawColor(...C.title); doc.setLineWidth(0.6)
    doc.line(M_L, yy, M_R, yy)
    return yy
  }

  // ════════ PÁGINA 1 ════════
  header(() => {
    font('bold', 10.5, C.muted)
    doc.text(periodoUpper, M_L, 138)
    return 160.5
  })

  let cy = 187
  font('bold', 9.8, C.title)
  doc.text('RESUMEN GENERAL', M_L, cy)
  cy = richParagraph([
    { t: `Durante ${periodoLower} se documentaron ` },
    { t: `${fmtHoras(total)} ${total === 1 ? 'hora extra' : 'horas extras'}`, bold: true },
    { t: ` distribuidas en ${plural(registros.length, 'registro', 'registros')} correspondientes a ${plural(nColab, 'colaborador', 'colaboradores')}. Todas las actividades constan como aprobadas en el registro de la plataforma.` },
  ], M_L, 204, M_R - M_L)

  // KPIs
  const kTop = Math.max(cy + 12, 233)
  const kH = 52
  const kW = (M_R - M_L) / 4
  const kpis = [
    [`${fmtHoras(total)} h`, 'TOTAL REGISTRADO'],
    [String(registros.length), 'ACTIVIDADES'],
    [String(nColab), 'COLABORADORES'],
    [`${registros.length} / ${registros.length}`, 'APROBADAS'],
  ]
  kpis.forEach(([num, lab], i) => {
    const x = M_L + kW * i
    rect(x, kTop, kW, kH, i % 2 === 0 ? C.head : C.soft, C.border)
    font('bold', 15, C.title)
    doc.text(num, x + kW / 2, kTop + 26, { align: 'center' })
    font('bold', 6.2, C.label)
    doc.text(lab, x + kW / 2, kTop + 42, { align: 'center' })
  })

  cy = kTop + kH + 21
  richParagraph([
    { t: 'Clasificación según el registro:', bold: true },
    { t: ` ${fmtHoras(hSemana)} h entre semana  |  ${fmtHoras(hFinde)} h fin de semana` },
  ], M_L, cy, M_R - M_L)

  // Consolidado
  cy += 27
  font('bold', 9.8, C.title)
  doc.text('02.  CONSOLIDADO POR COLABORADOR', M_L, cy)
  cy += 8
  const cols1 = [M_L, 211.7, 379.5, 448.5, M_R]
  const rowH1 = 22.1
  const drawRow1 = (vals, fill, bold, color) => {
    for (let i = 0; i < 4; i++) rect(cols1[i], cy, cols1[i + 1] - cols1[i], rowH1, fill, C.border)
    font(bold ? 'bold' : 'normal', 9, color)
    vals.forEach((v, i) => {
      const txt = doc.splitTextToSize(String(v), cols1[i + 1] - cols1[i] - 8)[0] || ''
      doc.text(txt, cols1[i] + 4.3, cy + 14.6)
    })
    cy += rowH1
  }
  const head1 = () => drawRow1(['COLABORADOR', 'DEPARTAMENTO', 'REGISTROS', 'HORAS EXTRAS'], C.head, true, C.title)
  const newPage = subtitle => {
    doc.addPage([PAGE.w, PAGE.h], 'portrait')
    header(() => {
      if (subtitle) { font('bold', 10.5, C.muted); doc.text(subtitle, M_L, 138) }
      return subtitle ? 160.5 : 140
    })
    return subtitle ? 187 : 165
  }
  head1()
  consolidado.forEach((c, i) => {
    if (cy + rowH1 * 2 > BOTTOM) { cy = newPage(periodoUpper); head1() }
    drawRow1([c.nombre, c.departamento || '—', c.registros, `${fmtHoras(c.horas)} h`], i % 2 === 0 ? C.white : C.alt, false, C.text)
  })
  drawRow1(['TOTAL GENERAL', `${nColab} ${nColab === 1 ? 'COLABORADOR' : 'COLABORADORES'}`, registros.length, `${fmtHoras(total)} h`], C.head, true, C.title)

  // Observaciones
  const parrafos = String(datos?.observaciones || '').split(/\n+/).map(s => s.trim()).filter(Boolean)
  cy += 30
  if (cy + 60 > BOTTOM) cy = newPage(periodoUpper)
  font('bold', 9.8, C.title)
  doc.text('03.  OBSERVACIONES DE CONTROL', M_L, cy)
  cy += 20.6
  parrafos.forEach((p, i) => {
    const segs = i === 0 ? [{ t: 'Justificación operativa.', bold: true }, { t: ` ${p}` }] : [{ t: p }]
    cy = richParagraph(segs, M_L, cy, M_R - M_L) + 6.9
  })

  // ════════ PÁGINA 2: ACTIVIDADES ════════
  const subtitulo2 = `Relación de ${registros.length === 1 ? 'la actividad registrada' : `las ${registros.length} actividades registradas`} en ${periodoLower}. Se respetan las horas, aprobaciones y clasificaciones consignadas en la plataforma.`
  const header2 = () => {
    doc.addPage([PAGE.w, PAGE.h], 'portrait')
    return header(() => richParagraph([{ t: subtitulo2 }], M_L, 135, M_R - M_L) + 14)
  }
  cy = header2() + 22
  font('bold', 9.8, C.title)
  doc.text('04.  ACTIVIDADES EXTRAORDINARIAS', M_L, cy)
  cy += 9

  const T_L = 45.7, T_R = 550
  const cols2 = [T_L, 161, 215, 272, 445, T_R]
  const FS = 8, LH = 11.7, PAD = 8
  const head2 = () => {
    const h = 19.5
    for (let i = 0; i < 5; i++) rect(cols2[i], cy, cols2[i + 1] - cols2[i], h, C.head, C.border)
    font('bold', FS, C.title)
    ;['COLABORADOR / AREA', 'FECHA', 'HORAS', 'ACTIVIDAD REALIZADA', 'JORNADA / ESTADO'].forEach((t, i) => doc.text(t, cols2[i] + 4.5, cy + 12.6))
    cy += h
  }
  head2()

  registros.forEach((r, idx) => {
    font('normal', FS, C.text)
    const descLines = doc.splitTextToSize(r.descripcion || '—', cols2[4] - cols2[3] - 9)
    font('bold', FS, C.text)
    const nameLines = doc.splitTextToSize(r.nombre, cols2[1] - cols2[0] - 9)
    font('normal', FS, C.text)
    const deptLines = doc.splitTextToSize(r.departamento || '—', cols2[1] - cols2[0] - 9)
    const left = [...nameLines.map(t => ({ t, bold: true })), ...deptLines.map(t => ({ t, bold: false }))]
    const nLines = Math.max(left.length, descLines.length, 2)
    const h = nLines * LH + PAD

    if (cy + h > BOTTOM) {
      cy = header2() + 22
      head2()
    }
    const fill = idx % 2 === 0 ? C.white : C.alt
    for (let i = 0; i < 5; i++) rect(cols2[i], cy, cols2[i + 1] - cols2[i], h, fill, C.border)
    const blockTop = (lines) => cy + (h - lines * LH) / 2 + 8.3
    const mid = cy + h / 2 + 2.6

    let ty = blockTop(left.length)
    left.forEach(l => { font(l.bold ? 'bold' : 'normal', FS, l.bold ? C.title : C.text); doc.text(l.t, cols2[0] + 4, ty); ty += LH })
    font('normal', FS, C.text)
    doc.text(fmtFecha(r.fecha), cols2[1] + 4, mid)
    font('bold', FS, C.title)
    doc.text(fmtHoras(r.horas), (cols2[2] + cols2[3]) / 2, mid, { align: 'center' })
    font('normal', FS, C.text)
    ty = blockTop(descLines.length)
    descLines.forEach(l => { doc.text(l, cols2[3] + 4.3, ty); ty += LH })
    ty = blockTop(2)
    font('normal', FS, C.text)
    doc.text(esFinDeSemana(r.fecha) ? 'Fin de semana' : 'Entre semana', cols2[4] + 4, ty)
    font('bold', FS, C.title)
    doc.text('Aprobado', cols2[4] + 4, ty + LH)
    cy += h
  })

  // Total
  if (cy + 22 > BOTTOM) { cy = header2() + 22; head2() }
  const hT = 20
  for (let i = 0; i < 5; i++) rect(cols2[i], cy, cols2[i + 1] - cols2[i], hT, C.head, C.border)
  font('bold', FS, C.title)
  doc.text('TOTAL GENERAL', cols2[0] + 4.4, cy + 13)
  doc.text(`${fmtHoras(total)} ${total === 1 ? 'HORA' : 'HORAS'}`, (cols2[2] + cols2[3]) / 2, cy + 13, { align: 'center' })
  doc.text(`${plural(registros.length, 'registro', 'registros')}  |  ${plural(nColab, 'colaborador', 'colaboradores')}`, cols2[3] + 4.6, cy + 13)
  cy += hT

  // Firma
  let fy = Math.max(cy + 70, 685)
  if (fy + 30 > BOTTOM + 10) { doc.addPage([PAGE.w, PAGE.h], 'portrait'); header(() => 140); fy = 200 }
  if (datos?.firma_nombre) {
    font('bold', 9.8, C.title); doc.text(`| ${datos.firma_nombre.toUpperCase()}`, M_L, fy); fy += 14.2
  }
  if (datos?.firma_cargo) {
    font('bold', 9, C.title); doc.text(`| ${datos.firma_cargo.toUpperCase()}`, M_L, fy); fy += 13.6
  }
  font('bold', 9, C.muted); doc.text('| IGLÜ TRÁFICO DIGITAL', M_L, fy)

  doc.setProperties({
    title: `Informe de horas extras - ${mesNombre[0].toUpperCase()}${mesNombre.slice(1)} ${y}`,
    subject: 'Registro interno de horas extras aprobadas',
    keywords: `horas extras, ${mesNombre} ${y}, IGLÜ`,
  })
  doc.save(`Informe_HorasExtras_${mesNombre[0].toUpperCase()}${mesNombre.slice(1)}${y}.pdf`)
}
