import { beforeEach, describe, expect, it, vi } from 'vitest'
import reference from '../fixtures/indicator-reference.json'
import { buildCalculationReport } from '@/lib/indicators/report'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), user: vi.fn(), memberships: vi.fn(), kitchen: vi.fn(), snapshots: vi.fn(), snapshot: vi.fn(), transaction: vi.fn(), load: vi.fn(), archive: vi.fn(), directory: vi.fn(), org: vi.fn(), orgs: vi.fn(), freeze: vi.fn() }))
vi.mock('@/auth', () => ({ auth: mocks.auth }))
vi.mock('@/lib/db', () => ({ db: { query: {
    users: { findFirst: mocks.user }, subOrganizationMembers: { findMany: mocks.memberships }, subOrganizations: { findFirst: mocks.kitchen, findMany: mocks.directory }, organizations: { findFirst: mocks.org, findMany: mocks.orgs },
    indicatorReportSnapshots: { findMany: mocks.snapshots, findFirst: mocks.snapshot },
    dataFreezes: { findFirst: mocks.freeze },
}, transaction: mocks.transaction } }))
vi.mock('@/lib/indicators/report-data', () => ({ loadCalculationReport: mocks.load, archiveCalculationReport: mocks.archive }))

import { getCalculationReport, getArchivedCalculationReport, listCalculationReports, saveCalculationReport } from '@/app/actions/calculation-reports'
const org = reference.inputs.kitchens[0].organizationId
const sub = reference.inputs.kitchens[0].id
const other = '00000000-0000-4000-8000-000000000099'
const report = buildCalculationReport(reference.inputs, 'current-revision')
const tx = { query: {} }

beforeEach(() => {
    vi.resetAllMocks()
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } })
    mocks.user.mockResolvedValue({ id: 'user-a', organizationId: org, userRoles: [{ roleId: 'admin' }] })
    mocks.directory.mockResolvedValue([{ id: sub, organizationId: org, name: 'Kitchen A' }])
    mocks.org.mockResolvedValue({ name: 'Organization A' })
    mocks.orgs.mockResolvedValue([{ id: org, name: 'Organization A' }])
    mocks.kitchen.mockResolvedValue({ id: sub, organizationId: org })
    mocks.memberships.mockResolvedValue([{ subOrganizationId: sub }])
    mocks.transaction.mockImplementation(async callback => callback(tx))
    mocks.load.mockResolvedValue(report)
    mocks.archive.mockResolvedValue('saved-report')
    mocks.snapshots.mockResolvedValue([])
})

describe('calculation report authorization (administrators only) and revisions', () => {
    it('reads all inputs in one repeatable-read transaction with the authorized scope', async () => {
        const result = await getCalculationReport(2026, null, sub)
        expect(result.report).toBe(report)
        expect(result.canArchive).toBe(true)
        expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'repeatable read', accessMode: 'read only' })
        expect(mocks.load).toHaveBeenCalledWith(tx, { organizationId: null, subOrganizationId: sub }, 2026, null)
    })
    it.each(['org_manager', 'org_view_only', 'global_view_only', 'basic_user'])('rejects %s before reading report inputs or archives', async role => {
        mocks.user.mockResolvedValue({ id: 'user-a', organizationId: org, userRoles: [{ roleId: role }] })
        mocks.snapshot.mockResolvedValue({ subOrganizationId: sub, organizationId: org })
        await expect(getCalculationReport(2026, null, sub)).rejects.toThrow('Unberechtigt')
        await expect(getCalculationReport(2026, null)).rejects.toThrow('Unberechtigt')
        await expect(listCalculationReports(sub, 2026)).rejects.toThrow('Unberechtigt')
        await expect(getArchivedCalculationReport(sub)).rejects.toThrow('Unberechtigt')
        await expect(saveCalculationReport(2026, null, sub, report.inputRevision, report.formulaVersion)).rejects.toThrow('Unberechtigt')
        expect(mocks.load).not.toHaveBeenCalled(); expect(mocks.snapshots).not.toHaveBeenCalled(); expect(mocks.archive).not.toHaveBeenCalled()
        expect(mocks.snapshot).toHaveBeenCalledTimes(1)
    })
    it('returns archived contents without recalculating them', async () => {
        const archived = { ...report, formulaVersion: 'older-policy', indicators: [] }
        mocks.snapshot.mockResolvedValueOnce({ subOrganizationId: sub, organizationId: org }).mockResolvedValueOnce({ payload: archived })
        expect(await getArchivedCalculationReport(other)).toBe(archived)
        expect(mocks.load).not.toHaveBeenCalled()
    })
    it('requires the reviewed data and formula revisions before saving', async () => {
        await expect(saveCalculationReport(2026, null, sub, 'stale-revision', report.formulaVersion)).rejects.toThrow('geändert')
        await expect(saveCalculationReport(2026, null, sub, report.inputRevision, 'old-formula')).rejects.toThrow('geändert')
        expect(mocks.archive).not.toHaveBeenCalled()
        expect(await saveCalculationReport(2026, null, sub, report.inputRevision, report.formulaVersion)).toBe('saved-report')
    })
    it('keeps the report archived at freeze time authoritative for a frozen year', async () => {
        const frozenAt = new Date('2027-01-15T10:00:00Z')
        mocks.freeze.mockResolvedValue({ frozenAt })
        expect(await getCalculationReport(2026, null, sub)).toMatchObject({ canArchive: false, frozenAt: frozenAt.toISOString() })
        await expect(saveCalculationReport(2026, null, sub, report.inputRevision, report.formulaVersion)).rejects.toThrow('beim Sperren archivierte Bericht')
        expect(mocks.archive).not.toHaveBeenCalled()
    })
    it('archives only kitchens of the administrator\'s own organization', async () => {
        mocks.directory.mockResolvedValue([{ id: sub, organizationId: org, name: 'Kitchen A' }, { id: other, organizationId: other, name: 'Kitchen B' }])
        mocks.kitchen.mockResolvedValue({ id: other, organizationId: other })
        expect((await getCalculationReport(2026, null, other)).canArchive).toBe(false)
        await expect(saveCalculationReport(2026, null, other, report.inputRevision, report.formulaVersion)).rejects.toThrow('eigenen Organisation')
        expect(mocks.archive).not.toHaveBeenCalled()
    })
    it('rejects unauthenticated access and invalid periods', async () => {
        mocks.auth.mockResolvedValue(null)
        await expect(getCalculationReport(2026, null, sub)).rejects.toThrow('eingeloggt')
        await expect(getCalculationReport(1, null, sub)).rejects.toThrow()
        expect(mocks.load).not.toHaveBeenCalled()
    })
})
