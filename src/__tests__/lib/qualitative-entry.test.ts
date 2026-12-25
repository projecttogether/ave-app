import { beforeEach, expect, it, vi } from 'vitest'
import { createPeriodAutosave } from '@/lib/forms/period-autosave'
import { qualitativePeriodAdapter } from '@/lib/forms/qualitative-entry'
const mocks = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }))
vi.mock('@/app/actions/qualitative', () => ({ getQualitativeResponses: mocks.load, saveAllQualitativeResponses: mocks.save }))
vi.mock('@/app/actions/data-freeze', () => ({ isYearFrozen: vi.fn().mockResolvedValue(false) }))
const period = { organizationId: 'org', subOrganizationId: 'kitchen', year: 2025, month: 0 }
beforeEach(() => {
  vi.clearAllMocks()
  mocks.load.mockResolvedValue({ data: { question: { option: 'Ja' } }, canWrite: true })
  mocks.save.mockResolvedValue({ success: true })
})
it('serializes writes across editor mounts and loads after the last write', async () => {
  let finish!: (result: { success: true }) => void
  mocks.save.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  const a = qualitativePeriodAdapter(vi.fn())
  const b = qualitativePeriodAdapter(vi.fn())
  const first = a.save(period, { question: { option: 'Ja' } })
  const second = b.save(period, { question: { option: 'Nein' } })
  const load = b.load(period)
  await Promise.resolve(); await Promise.resolve()
  expect(mocks.save).toHaveBeenCalledTimes(1)
  expect(mocks.load).not.toHaveBeenCalled()
  finish({ success: true })
  await Promise.all([first, second, load])
  expect(mocks.save).toHaveBeenLastCalledWith('org', 'kitchen', 2025, { question: { option: 'Nein' } })
  expect(mocks.load).toHaveBeenCalledTimes(1)
})
it('propagates errors and lets the next save retry', async () => {
  mocks.save.mockResolvedValueOnce({ error: 'Frozen' })
  const adapter = qualitativePeriodAdapter(vi.fn())
  await expect(adapter.save(period, {})).rejects.toThrow('Frozen')
  await expect(adapter.save(period, {})).resolves.toBeUndefined()
})
it('saves only the answers that changed since the last save', async () => {
  mocks.load.mockResolvedValue({ data: { a: { text: 'A' }, b: { text: 'B' }, c: { text: '' } }, canWrite: true })
  const editor = createPeriodAutosave(qualitativePeriodAdapter(vi.fn()))
  const answer = (key: string, text: string) => editor.edit(period, previous => ({ ...previous, [key]: { text } }))
  const sent = () => mocks.save.mock.lastCall![3]
  await editor.select(period)
  answer('a', 'A2')
  await editor.save()
  expect(sent()).toEqual({ a: { text: 'A2' } })
  // Cleared answers count as changed, and a failed save's changes are sent again.
  mocks.save.mockResolvedValueOnce({ error: 'Offline' })
  answer('b', '')
  await editor.save()
  // Opening the period again after the failure keeps the edits, not the other answers.
  mocks.load.mockResolvedValue({ data: { a: { text: 'A2' }, b: { text: 'B' }, c: { text: 'Someone else' } }, canWrite: true })
  mocks.save.mockResolvedValueOnce({ error: 'Offline' })
  await editor.select(period)
  await editor.save()
  expect(sent()).toEqual({ b: { text: '' } })
})
