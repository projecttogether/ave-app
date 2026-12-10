'use client'

import { useState } from 'react'
import { CalculationBreakdown } from '@/components/dashboard/calculation-breakdown'
import { useReportingFilters } from '@/components/reporting-filters-provider'
import { INDICATOR_CONFIG } from '@/lib/indicators/config'

const INDICATORS = Object.entries(INDICATOR_CONFIG).map(([slug, config]) => ({ slug, title: config.title }))

export function AdminCalculationsClient() {
    const { filters } = useReportingFilters()
    const [slug, setSlug] = useState(INDICATORS[0].slug)
    return <div className="space-y-6">
        <div className="space-y-1">
            <h2 className="text-2xl font-semibold">Berechnungen</h2>
            <p className="text-sm text-muted-foreground">Rechenweg, Datenabdeckung und archivierte Berichte für die gewählte Organisation, den Betrieb und das Berichtsjahr. Nur für Administratoren sichtbar.</p>
        </div>
        <label className="block text-sm max-w-md">Indikator
            <select aria-label="Indikator auswählen" className="mt-1 block w-full rounded border p-2 bg-background" value={slug} onChange={event => setSlug(event.target.value)}>
                {INDICATORS.map(indicator => <option key={indicator.slug} value={indicator.slug}>{indicator.title}</option>)}
            </select>
        </label>
        <CalculationBreakdown key={`${filters.year}:${filters.granularity}:${filters.organizationId ?? 'all'}:${filters.subOrgId ?? 'all'}`}
            slug={slug} year={filters.year} granularity={filters.granularity} subOrgId={filters.subOrgId} organizationId={filters.organizationId} />
    </div>
}
