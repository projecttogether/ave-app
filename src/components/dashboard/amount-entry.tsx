'use client'

import { createContext, useContext, useState, type FormEvent, type ReactNode } from 'react'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CurrencyInput } from '@/components/ui/currency-input'
import { NumberInput } from '@/components/ui/number-input'
import type { useOperatingDataEditor } from '@/hooks/use-operating-data-editor'
import { amountFields, missingAmount, NO_DATA } from '@/lib/operating-data/fields'
import { INPUT_LABELS, type InputField } from '@/lib/indicators/validation'

const MissingField = createContext<InputField | undefined>(undefined)

export function AmountInput({ field, id = field, value, edit, description, label, invalid }: {
  field: InputField
  id?: string
  value: string | number | null | undefined
  edit: (field: InputField, value: string) => void
  description: string
  label?: string
  invalid?: boolean
}) {
  const missing = useContext(MissingField)
  const showError = invalid ?? missing === field
  const unavailable = value === NO_DATA
  const Input = field === 'foodWasteAmount' ? NumberInput : CurrencyInput
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Input id={id} className="min-w-32 flex-1" aria-label={label}
        aria-describedby={showError ? description + ' ' + id + '-error' : description}
        aria-invalid={showError} disabled={unavailable} value={unavailable ? '' : value ?? ''}
        suffix={field === 'foodWasteAmount' ? ' kg' : ' €'}
        onValueChange={(v, source) => { if (source.source === 'event') edit(field, v.value) }} />
      <label className="flex min-h-9 items-center gap-2 whitespace-nowrap text-sm">
        <input id={id + '-no-data'} type="checkbox" className="size-4 accent-primary"
          aria-label={NO_DATA + ' – ' + (label ?? INPUT_LABELS[field])} checked={unavailable}
          onChange={event => edit(field, event.target.checked ? NO_DATA : '')} />
        {NO_DATA}
      </label>
    </div>
    {showError && <p role="alert" id={id + '-error'} className="text-sm text-destructive">
      Bitte gib einen Wert ein oder wähle „keine Angabe“. <a className="underline" href={'#' + description.split(' ')[0]}>Hinweis anzeigen</a>
    </p>}
  </div>
}

export function AmountForm({ editor, scope, readOnly, children }: {
  editor: ReturnType<typeof useOperatingDataEditor>
  scope: string
  readOnly: boolean
  children: ReactNode
}) {
  const [attempted, setAttempted] = useState(false)
  const fields = amountFields(scope)
  const missing = missingAmount(editor.data, fields)
  const current = editor.current
  const annual = current?.period.month === 0
  const disabled = readOnly || current?.saving
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || !fields.length) return
    setAttempted(true)
    if (missing) {
      event.currentTarget.querySelector<HTMLInputElement>('#' + missing)?.focus()
      return
    }
    void editor.save(scope)
  }
  return <form onSubmit={submit} className="space-y-6">
    <MissingField.Provider value={attempted ? missing : undefined}>{children}</MissingField.Provider>
    <div className="flex flex-wrap items-center justify-end gap-3">
      <p className="w-full text-sm text-muted-foreground sm:mr-auto sm:w-auto">
        Auch unvollständige Eingaben werden automatisch gespeichert.
      </p>
      <span role="status" className="flex items-center gap-2 text-sm">
        {current?.saving ? <><Loader2 className="size-4 animate-spin" />Speichern …</>
          : annual && attempted && !missing && !current.dirty
            ? 'Eingaben vollständig. Bitte die Jahresdaten nach Jahresende oben prüfen und bestätigen.'
            : current?.lastSaved && !current.dirty && <><CheckCircle2 className="size-4 text-green-600" />
              {current.submitted && !annual ? 'Eingaben eingereicht' : 'Eingaben gespeichert'}</>}
      </span>
      <Button type="button" variant="outline" disabled={disabled} onClick={() => { setAttempted(false); void editor.save() }}>Zwischenspeichern</Button>
      {fields.length > 0 && <Button type="submit" disabled={disabled}>{annual ? 'Eingaben prüfen' : 'Einreichen'}</Button>}
    </div>
  </form>
}
