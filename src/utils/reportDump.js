// "Report dump" Excel export: one row per attempt with the same per-section
// results the PDF report shows (marks, out of, level, result text), so admins
// can read report outcomes without opening each report. Mirrors the level
// resolution in ReportContent's `packetScores` so the dump and the report agree.
import * as XLSX from 'xlsx'
import { FALLBACK_SCALE } from '../components/ReportContent'

const PERSONALITY_TYPES = [
  'Paranoid', 'Dissocial', 'Impulsive', 'Borderline',
  'Histrionic', 'Anankastic', 'Anxious', 'Dependent'
]

const parseMarks = (pm) => {
  if (!pm) return {}
  if (typeof pm === 'string') {
    try { pm = JSON.parse(pm) } catch { return {} }
  }
  return pm && typeof pm === 'object' ? pm : {}
}

// Same lookup order as the report: exact name, then id, then a loose name match.
const findMarks = (marksMap, packet) => {
  if (marksMap[packet.name]) return marksMap[packet.name]
  if (packet.id && marksMap[packet.id]) return marksMap[packet.id]
  const name = String(packet.name || '').toLowerCase()
  const key = Object.keys(marksMap).find(k =>
    k.toLowerCase().includes(name) || name.includes(k.toLowerCase()))
  return key ? marksMap[key] : null
}

// The report's headline for a level is the first paragraph of its text.
const headline = (text) => String(text || '').split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim()

export function sectionResults(attempt, packets) {
  const marksMap = parseMarks(attempt.packet_marks)
  return packets.map(packet => {
    const m = findMarks(marksMap, packet)
    const marks = Number(m?.marks ?? m?.score ?? 0) || 0
    let total = Number(m?.total ?? 0) || 0
    if (!total && Array.isArray(packet.questions)) {
      total = packet.questions.reduce((sum, q) => sum + (q.marks || 1), 0)
    }
    if (!total && Array.isArray(packet.scoringScale)) {
      total = packet.scoringScale.reduce((max, r) => Math.max(max, r.max), 0)
    }
    const scale = packet.enableScoringScale && Array.isArray(packet.scoringScale) && packet.scoringScale.length > 0
      ? packet.scoringScale
      : FALLBACK_SCALE
    const level = scale.find(r => marks >= r.min && marks <= r.max) || scale[0]
    return { name: packet.name, marks, total, level: level?.label || '', result: headline(level?.largeText) }
  })
}

// Packets of a quiz in the order the quiz lists them; falls back to the
// sections recorded on the attempts when the quiz definition isn't available.
function quizPackets(quiz, allPackets, attempts) {
  let ids = quiz?.packet_ids
  if (typeof ids === 'string') {
    try { ids = JSON.parse(ids) } catch { ids = [] }
  }
  const byId = new Map((allPackets || []).map(p => [String(p.id), p]))
  const fromQuiz = (Array.isArray(ids) ? ids : []).map(id => byId.get(String(id))).filter(Boolean)
  if (fromQuiz.length) return fromQuiz

  const names = new Set()
  attempts.forEach(a => Object.keys(parseMarks(a.packet_marks)).forEach(k => names.add(k)))
  const byName = new Map((allPackets || []).map(p => [String(p.name).toLowerCase(), p]))
  return [...names].map(n => byName.get(n.toLowerCase()) || { id: n, name: n })
}

const fmt = (v) => (v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '')
const minutesBetween = (a, b) => {
  if (!a || !b) return ''
  const m = Math.round((new Date(b) - new Date(a)) / 60000)
  return Number.isFinite(m) && m >= 0 ? m : ''
}

// Excel sheet names: max 31 chars, no []:*?/\ and unique within the workbook.
function sheetName(name, used) {
  const base = String(name || 'Assessment').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 28) || 'Assessment'
  let n = base
  for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base.slice(0, 26)} ${i}`
  used.add(n.toLowerCase())
  return n
}

/**
 * Build and download the workbook.
 * @param {object} o
 * @param {Array} o.attempts   attempts already filtered for org / assessment / period (each has quizName, employee, organization, profile)
 * @param {Array} o.quizzes    quiz definitions (packet_ids)
 * @param {Array} o.packets    all packets (scoringScale, enableScoringScale, questions)
 * @param {object} o.userMap   user_id -> user (email, mobile, age, gender)
 * @param {boolean} o.anonymized  Company view: hide email / mobile, names already anonymized
 * @param {string} o.fileName
 */
export function downloadReportDump({ attempts, quizzes, packets, userMap, anonymized, fileName }) {
  const byQuiz = new Map()
  attempts.forEach(a => {
    const key = a.quizName || 'Unknown Quiz'
    if (!byQuiz.has(key)) byQuiz.set(key, [])
    byQuiz.get(key).push(a)
  })

  const wb = XLSX.utils.book_new()
  const used = new Set()

  ;[...byQuiz.keys()].sort((a, b) => a.localeCompare(b)).forEach(quizName => {
    const list = byQuiz.get(quizName)
      .slice()
      .sort((a, b) => new Date(b.completed_at || b.started_at || 0) - new Date(a.completed_at || a.started_at || 0))
    const quiz = (quizzes || []).find(q => String(q.id) === String(list[0].quiz_id))
    const qPackets = quizPackets(quiz, packets, list)
    const isPersonality = qPackets.some(p => PERSONALITY_TYPES.some(t => String(p.name).toLowerCase().includes(t.toLowerCase())))

    const head = ['#', 'Name']
    if (!anonymized) head.push('Email', 'Mobile')
    head.push('Organization', 'Profile', 'Age', 'Gender', 'Started at', 'Completed at', 'Status',
      'Time taken (min)', 'Total marks', 'Out of', 'Score (%)')
    if (isPersonality) head.push('Primary trait', 'Secondary trait')
    qPackets.forEach(p => head.push(`${p.name} - Marks`, `${p.name} - Out of`, `${p.name} - Level`, `${p.name} - Result`))

    const rows = list.map((a, i) => {
      const u = userMap?.[a.user_id] || {}
      const sections = sectionResults(a, qPackets)
      const outOf = sections.reduce((s, x) => s + x.total, 0)
      const marks = Number(a.total_marks) || sections.reduce((s, x) => s + x.marks, 0)
      const pct = outOf > 0 ? Math.round((marks / outOf) * 100) : Number(a.score) || 0
      const done = Boolean(a.completed_at)

      const row = [i + 1, a.employee]
      if (!anonymized) row.push(u.email || a.user_email || '', u.mobile || '')
      row.push(a.organization || '', a.profile || '', u.age ?? '', u.gender || '',
        fmt(a.started_at || a.created_at), fmt(a.completed_at), done ? 'Completed' : 'In progress',
        minutesBetween(a.started_at, a.completed_at), done ? marks : '', done ? outOf : '', done ? pct : '')
      if (isPersonality) {
        const ranked = [...sections].sort((x, y) => y.marks - x.marks)
        row.push(done ? ranked[0]?.name || '' : '', done ? ranked[1]?.name || '' : '')
      }
      sections.forEach(s => row.push(done ? s.marks : '', done ? s.total : '', done ? s.level : '', done ? s.result : ''))
      return row
    })

    const ws = XLSX.utils.aoa_to_sheet([head, ...rows])
    ws['!cols'] = head.map(h => ({ wch: / - Result$/.test(h) ? 60 : Math.min(30, Math.max(10, h.length + 2)) }))
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) }
    ws['!freeze'] = { xSplit: 2, ySplit: 1 }
    XLSX.utils.book_append_sheet(wb, ws, sheetName(quizName, used))
  })

  if (!wb.SheetNames.length) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['No attempts for the selected filters']]), 'Report dump')
  }
  XLSX.writeFile(wb, fileName, { bookType: 'xlsx' })
}
