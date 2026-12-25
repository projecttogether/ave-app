// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const actions = vi.hoisted(() => ({ organization: vi.fn(), responses: vi.fn(), save: vi.fn(), toast: vi.fn() }))
vi.mock('@/app/actions/reflection', () => ({
    getUserOrganization: actions.organization, getReflectionResponses: actions.responses, saveAllReflectionResponses: actions.save,
}))
vi.mock('@/components/ui/use-toast', () => ({ useToast: () => ({ toast: actions.toast }) }))
import { ReflectionEntryForm } from '@/components/form/reflection-entry-form'
import { REFLECTION_QUESTIONS } from '@/lib/reflection/constants'

function answers(text: string) {
    return Object.fromEntries(REFLECTION_QUESTIONS.map(q => [q.key, { text, option: '', multiple: [], date: '' }]))
}
function loaded(text: string, canWrite = true) {
    return { data: answers(text), canWrite }
}
let container: HTMLDivElement, root: Root
beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    vi.resetAllMocks()
    actions.organization.mockResolvedValue({ id: 'org', name: 'Catering' })
    actions.responses.mockResolvedValue(loaded('Gespeichert'))
    actions.save.mockResolvedValue({})
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
})
afterEach(() => container.remove())

describe('reflection autosave', () => {
    it('does not save loaded answers when leaving without edits', async () => {
        // Responses arrive after the organization has rendered, as on a slow network.
        let resolve!: (data: ReturnType<typeof loaded>) => void
        actions.responses.mockReturnValue(new Promise(r => { resolve = r }))
        await act(async () => root.render(<ReflectionEntryForm />))
        await act(async () => resolve(loaded('Gespeichert')))
        expect(container.querySelector('textarea')).not.toBeNull()
        await act(async () => root.unmount())
        expect(actions.save).not.toHaveBeenCalled()
    })

    it('does not offer blank answers for editing when loading fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        actions.responses.mockRejectedValue(new Error('Zugriff verweigert'))
        await act(async () => root.render(<ReflectionEntryForm />))
        expect(container.textContent).toContain('konnten nicht geladen werden')
        expect(container.querySelector('textarea')).toBeNull()
        await act(async () => root.unmount())
        expect(actions.save).not.toHaveBeenCalled()
    })

    it('shows answers read-only and never saves when the user may only view them', async () => {
        actions.responses.mockResolvedValue(loaded('Gespeichert', false))
        await act(async () => root.render(<ReflectionEntryForm />))
        const textarea = container.querySelector('textarea')!
        expect(textarea.value).toBe('Gespeichert')
        expect(textarea.matches(':disabled')).toBe(true)
        expect(container.textContent).toContain('Nur Ansicht')
        expect([...container.querySelectorAll('button')].find(button => button.textContent?.includes('Jetzt speichern'))!.disabled).toBe(true)
        await act(async () => root.unmount())
        expect(actions.save).not.toHaveBeenCalled()
    })

    async function type(index: number, text: string) {
        const textarea = container.querySelectorAll('textarea')[index]
        await act(async () => {
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, text)
            textarea.dispatchEvent(new Event('input', { bubbles: true }))
        })
    }
    async function save() {
        await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent?.includes('Jetzt speichern'))!.click())
        const data = actions.save.mock.lastCall![1] as Record<string, { text: string }>
        return Object.values(data).map(answer => answer.text)
    }

    it('saves only the answers that changed since the last save, also cleared ones', async () => {
        await act(async () => root.render(<ReflectionEntryForm />))
        await type(0, 'Neu')
        expect(await save()).toEqual(['Neu'])
        await type(1, '')
        actions.save.mockResolvedValueOnce({ error: 'Nicht gespeichert' })
        expect(await save()).toEqual([''])
        await type(2, 'Auch neu')
        expect(await save()).toEqual(['', 'Auch neu'])
        await act(async () => root.unmount())
    })

    it('saves a pending edit when leaving before the debounce fires', async () => {
        await act(async () => root.render(<ReflectionEntryForm />))
        await type(0, 'Neu')
        await act(async () => root.unmount())
        expect(actions.save).toHaveBeenCalledTimes(1)
        const [organizationId, data] = actions.save.mock.calls[0]
        expect(organizationId).toBe('org')
        expect(Object.values(data).map(v => (v as { text: string }).text)).toEqual(['Neu'])
    })
})
