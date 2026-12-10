import { Metadata } from 'next'
import { AdminCalculationsClient } from '@/components/admin/admin-calculations-client'

export const metadata: Metadata = {
    title: 'Admin - Berechnungen',
}

export default function AdminCalculationsPage() {
    return <AdminCalculationsClient />
}
