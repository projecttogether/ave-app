'use server'

import { NO_DATA, operatingAnswers } from '@/lib/operating-data/fields'
import { checkPreferenceRevision } from '@/lib/operating-data/preference-store'
import { frequencyKind } from '@/lib/operating-data/preferences'
import { operatingResult } from '@/lib/operating-data/result'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { auth } from '@/auth'
import { db } from '@/lib/db'
import { indicatorData, subOrganizations, operatingReportingModes, operatingMutationReceipts, dataFreezes, users } from '@/lib/db/schema'
import { parseOperatingCsv, CsvError, type CsvIssue } from '@/lib/operating-data/csv'
import { checkedOperatingPatch, validatePublication, type OperatingPatch, type Publication } from '@/lib/operating-data/publication'
import { decimal } from '@/lib/indicators/decimal'
import type { InputField } from '@/lib/indicators/validation'
import { auditLog } from '@/lib/audit'
import { periodKey, periodLabel, recordPeriod } from '@/lib/operating-data/periods'
import { publishOperatingTransaction } from '@/lib/operating-data/write'
import { hasOperatingValues } from '@/lib/operating-data/coverage'
import { revalidatePath } from 'next/cache'
import { userFacingError } from '@/lib/errors'
import { canEnterData } from '@/lib/access/data-entry'

export type CsvImportResult = { success: boolean; imported: number; total: number; skipped?: number; errors: CsvIssue[] }
export type CsvPreview = { token: string; total: number; unchanged: number; rows: { kitchen: string; period: string; before: Record<string, unknown>; changes: Record<string, unknown> }[] }
type SignedPreview = { actor: string; expires: number; total: number; requests: Publication[]; organizations: Record<string, string> }
function sign(value: string) {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('Importvorschau ist nicht konfiguriert.')
  return createHmac('sha256', secret).update('operating-csv-v2:' + value).digest('base64url')
}

/** A rejected row. The preview collects these per line instead of stopping at the first one. */
class RowIssue extends Error {}

/** Stored amounts come back from PostgreSQL with their column scale, so compare numerically. */
function sameAmount(stored: unknown, next: unknown) {
  if (stored === NO_DATA || next === NO_DATA) return stored === next
  if (stored == null || next == null) return stored == null && next == null
  return decimal(stored).eq(decimal(next))
}

async function previewIndicatorCsvInternal(formData: FormData): Promise<CsvPreview> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Nicht eingeloggt.')
  const actor = session.user.id
  const file = formData.get('file')
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.csv') || file.size > 750_000) throw new Error('CSV-Datei bis 750 KB auswählen.')
  const parsed = parseOperatingCsv(await file.text())
  return db.transaction(async tx => {
    const profile = await tx.query.users.findFirst({ where: eq(users.id, actor), columns: { organizationId: true } })
    const groups = new Map<string, Publication>()
    const organizations: Record<string, string> = {}
    const rows: CsvPreview['rows'] = []
    const issues: CsvIssue[] = []
    const seen = new Set<string>()
    let unchanged = 0
    for (const row of parsed) {
      try {
        // Names are only unique within an organization: never resolve a name in another tenant.
        if (!row.id && !profile?.organizationId) throw new RowIssue('Ohne eigene Organisation ist die Betriebs-ID erforderlich.')
        const candidates = await tx.select().from(subOrganizations).where(row.id ? eq(subOrganizations.id, row.id)
          : and(eq(subOrganizations.name, row.name), eq(subOrganizations.organizationId, profile!.organizationId!)))
        if (candidates.length !== 1) throw new RowIssue('Betrieb nicht eindeutig gefunden. Bitte eine zugängliche Betriebs-ID verwenden.')
        const kitchen = candidates[0]
        if (!await canEnterData(tx, kitchen.organizationId, kitchen.id)) throw new RowIssue('Keine Schreibberechtigung für diesen Betrieb.')
        const key = `${kitchen.id}:${periodKey(row.period)}`
        if (seen.has(key)) throw new RowIssue('Doppelte Berichtsperiode in der Datei.')
        seen.add(key)
        const yearRows = await tx.query.indicatorData.findMany({ where: and(eq(indicatorData.subOrganizationId, kitchen.id), eq(indicatorData.reportingYear, row.period.year), isNull(indicatorData.supersededAt)) })
        const existing = yearRows.find(item => periodKey(recordPeriod(item)) === periodKey(row.period))
        // Only real changes are previewed and written. A reimported export otherwise
        // rewrites every row and hides the edited cells among unchanged ones.
        const answers = operatingAnswers(existing)
        const changes = Object.fromEntries(Object.entries(row.values).filter(([field, value]) => !sameAmount(answers[field as InputField], value))) as OperatingPatch
        const coverageChanged = row.period.kind === 'quarter' && existing?.coverageConfirmed !== row.coverageConfirmed
        if (!Object.keys(changes).length && !coverageChanged) { unchanged++; continue }
        if (await tx.query.dataFreezes.findFirst({ where: eq(dataFreezes.year, row.period.year) })) throw new RowIssue(`Das Berichtsjahr ${row.period.year} ist gesperrt.`)
        if (row.revision !== undefined && row.revision !== (existing?.revision ?? 0)) throw new RowIssue('Die exportierte Revision ist veraltet. Aktuelle Daten exportieren und Änderungen erneut prüfen.')
        try { checkedOperatingPatch(existing, changes) } catch (error) { throw new RowIssue((error as Error).message) }
        const mode = await tx.query.operatingReportingModes.findFirst({ where: and(eq(operatingReportingModes.subOrganizationId, kitchen.id), eq(operatingReportingModes.reportingYear, row.period.year)) })
        if (row.period.kind === 'quarter' ? mode?.mode !== 'quarterly' && yearRows.some(hasOperatingValues) : mode?.mode === 'quarterly') throw new RowIssue('Die Datei würde Quartalswerte mit Monats- oder Jahreswerten mischen. Die Erfassungsart zuerst mit einer geprüften Jahreskorrektur ändern.')
        const preference = await checkPreferenceRevision(tx, kitchen.id, row.period.year)
        if (preference && frequencyKind(preference.frequency) !== row.period.kind) throw new RowIssue('Die Zeile passt nicht zum gewählten Erfassungsrhythmus. Bitte den Rhythmus zuerst ausdrücklich ändern.')
        const groupKey = `${kitchen.id}:${row.period.year}`
        const group = groups.get(groupKey) ?? { subOrganizationId: kitchen.id, year: row.period.year, requestId: randomUUID(), workflow: row.period.kind === 'quarter' ? 'quarter' : 'legacy', expectedModeRevision: mode?.revision ?? 0, expectedPreferenceRevision: preference?.revision ?? 0, entries: [] }
        if ((group.workflow === 'quarter') !== (row.period.kind === 'quarter')) throw new RowIssue('Quartale und Monats-/Jahreswerte desselben Betriebsjahres dürfen nicht gemeinsam importiert werden.')
        group.entries.push({ period: row.period, expectedRevision: existing?.revision ?? 0, coverageConfirmed: row.coverageConfirmed, values: changes })
        groups.set(groupKey, group)
        organizations[kitchen.id] = kitchen.organizationId
        rows.push({ kitchen: kitchen.name, period: periodLabel(row.period), before: Object.fromEntries(Object.keys(changes).map(field => [field, answers[field as InputField] ?? null])), changes })
      } catch (error) {
        if (!(error instanceof RowIssue)) throw error
        issues.push({ line: row.line, column: '', message: error.message })
      }
    }
    if (issues.length) throw new CsvError(issues)
    if (!rows.length) throw new CsvError([{ line: 0, column: '', message: 'Die Datei enthält keine Änderungen gegenüber den gespeicherten Werten.' }])
    const requests = [...groups.values()].sort((a, b) => a.year - b.year || a.subOrganizationId.localeCompare(b.subOrganizationId))
    requests.forEach(request => validatePublication(request))
    const signed: SignedPreview = { actor, expires: Date.now() + 30 * 60_000, total: rows.length, requests, organizations }
    const encoded = Buffer.from(JSON.stringify(signed)).toString('base64url')
    return { token: encoded + '.' + sign(encoded), rows, total: rows.length, unchanged }
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' })
}

/** One signed, actor-bound preview commits in one transaction. A retry uses the same receipts. */
export async function importIndicatorCsv(formData: FormData): Promise<CsvImportResult> {
  let total = 0
  try {
    const session = await auth()
    if (!session?.user?.id) throw new Error('Nicht eingeloggt.')
    const token = formData.get('previewToken')
    if (typeof token !== 'string' || token.length > 1_000_000) throw new Error('Bitte zuerst die vollständige Importvorschau prüfen.')
    const [encoded, signature, extra] = token.split('.')
    const expected = Buffer.from(sign(encoded))
    const actual = Buffer.from(signature ?? '')
    if (extra || actual.length !== expected.length || !timingSafeEqual(expected, actual)) throw new Error('Ungültige Importvorschau.')
    const preview: SignedPreview = JSON.parse(Buffer.from(encoded, 'base64url').toString())
    if (preview.actor !== session.user.id || preview.expires < Date.now()) throw new Error('Die Importvorschau ist abgelaufen. Bitte erneut prüfen.')
    total = preview.total
    let replay = false
    await db.transaction(async tx => {
      // Acquire all locks in a consistent order before writing any row.
      for (const year of [...new Set(preview.requests.map(r => r.year))].sort()) await tx.execute(sql`SELECT pg_advisory_xact_lock_shared(1936028722, ${year})`)
      for (const id of [...new Set(preview.requests.map(r => r.subOrganizationId))].sort()) await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 1936028723))`)
      // All requests commit together: one receipt means this preview was already imported.
      replay = !!await tx.query.operatingMutationReceipts.findFirst({ where: and(eq(operatingMutationReceipts.actorId, session.user!.id!), eq(operatingMutationReceipts.requestId, preview.requests[0].requestId)), columns: { requestId: true } })
      for (const request of preview.requests) await publishOperatingTransaction(tx, session.user!.id!, request)
    })
    for (const path of ['/dashboard', '/indikatoren', '/datasets', '/vergleich', '/tasks']) revalidatePath(path)
    if (!replay) for (const organizationId of new Set(Object.values(preview.organizations))) {
      const requests = preview.requests.filter(request => preview.organizations[request.subOrganizationId] === organizationId)
      await auditLog({ action: 'data.csv_import', userId: session.user.id, organizationId, resourceType: 'indicatorData',
        details: { periods: requests.reduce((sum, request) => sum + request.entries.length, 0), subOrganizations: new Set(requests.map(r => r.subOrganizationId)).size, years: [...new Set(requests.map(r => r.year))] } })
    }
    return { success: true, imported: total, total, errors: [] }
  } catch (error) {
    return { success: false, imported: 0, total, errors: error instanceof CsvError ? error.issues : [{ line: 0, column: '', message: userFacingError(error, 'Der gesamte Import wurde zurückgerollt.') }] }
  }
}

export async function previewIndicatorCsv(formData: FormData) {
  return operatingResult(() => previewIndicatorCsvInternal(formData))
}
