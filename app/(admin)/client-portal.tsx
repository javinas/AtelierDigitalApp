// ==============================================================================
// ATELIER DIGITAL — PANTALLA ADMIN: CONSOLA REAL PORTAL DE CLIENTAS (M09 2.0)
// Archivo: app/(admin)/client-portal.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { RealPortalDesignerConsole } from '../../src/components/portal';

export default function AdminClientPortalRoute() {
    const params = useLocalSearchParams<{
        client_id?: string | string[];
        tab?: string | string[];
    }>();
    const rawClientId = Array.isArray(params.client_id) ? params.client_id[0] : params.client_id;
    const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
    const initialTab =
        rawTab === 'registrations' || rawTab === 'interactions' ? rawTab : 'portals';

    return (
        <RealPortalDesignerConsole
            initialTab={initialTab}
            initialClientId={rawClientId}
            onBack={() => router.replace('/(admin)')}
        />
    );
}
