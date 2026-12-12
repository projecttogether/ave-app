import { FieldDescription } from '@/components/ui/field'

export function AmountEntryHint({ id }: { id: string }) {
    return (
        <FieldDescription id={id}>
            Bitte fülle jedes Feld aus: Trage 0 ein, wenn ihr in dieser Kategorie nichts eingekauft habt. Wähle „keine Angabe“, wenn dir die Daten nicht vorliegen.
        </FieldDescription>
    )
}
