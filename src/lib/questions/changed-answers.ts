import type { FormDataMap } from './types'

/** The answers that differ from the saved ones. A form sends only these, so that
 * one that was open for a while does not write over what others answered since. */
export function changedAnswers(saved: FormDataMap, data: FormDataMap): FormDataMap {
  return Object.fromEntries(Object.entries(data).filter(([key, answer]) => JSON.stringify(answer) !== JSON.stringify(saved[key])))
}
