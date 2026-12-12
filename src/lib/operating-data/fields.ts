import { INDICATOR_CONFIG } from '@/lib/indicators/config'
import { INPUT_FIELDS, isBlank, type InputField } from '@/lib/indicators/validation'
import { reportingPeriodKey, type ReportingPeriod } from '@/lib/forms/period-autosave'

export const OPERATING_FIELDS = INPUT_FIELDS

export type OperatingValues = Record<typeof OPERATING_FIELDS[number], string | number>
export type BaselineValues = { foodWasteBaseDate: string; foodWasteBaseAmount: string | number }
export type OperatingDataFields = OperatingValues & BaselineValues
export type OperatingPeriod = ReportingPeriod

export const EMPTY_OPERATING_DATA: OperatingDataFields = {
  ...Object.fromEntries(OPERATING_FIELDS.map(field => [field, ''])) as OperatingValues,
  foodWasteBaseDate: '', foodWasteBaseAmount: '',
}

export function operatingPeriodKey(period: OperatingPeriod) {
  return reportingPeriodKey(period)!
}

export const NO_DATA = 'keine Angabe'
export const MISSING_AMOUNT = 'Bitte fülle alle Betrags- und Mengenfelder aus. Beachte den Hinweis zu 0 und „keine Angabe“.'

export function amountFields(scope: string) {
  if (scope === 'operating') return OPERATING_FIELDS
  const config = INDICATOR_CONFIG[scope]
  if (!config) return []
  const fields = new Set([config.column, config.spendColumn, ...(config.spendColumns ?? []), ...(config.denominatorColumns ?? [])])
  if (config.computed) fields.add('totalFoodSpend')
  return OPERATING_FIELDS.filter(field => fields.has(field))
}

export function missingAmount(values: Record<string, unknown>, fields = OPERATING_FIELDS) {
  return fields.find(field => isBlank(values[field]))
}

/** Restore the explicit answer only for entry and dataset display. */
export function operatingAnswers(row?: Partial<Record<InputField, string | null>> & { noDataFields?: InputField[] }) {
  return Object.fromEntries(OPERATING_FIELDS.map(field =>
    [field, row?.noDataFields?.includes(field) ? NO_DATA : row?.[field] ?? null])) as Record<InputField, string | null>
}

/** Keep omitted keys out of partial updates. */
export function numericAmounts(values: Record<string, unknown>) {
  return Object.fromEntries(OPERATING_FIELDS.filter(field => field in values)
    .map(field => [field, values[field] === NO_DATA ? null : values[field]]))
}
