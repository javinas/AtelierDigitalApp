// ==============================================================================
// ATELIER DIGITAL — PANTALLA: CONSOLA REAL PORTAL DE CLIENTAS (M09 2.0)
// Archivo: app/(designer)/client-portal.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { RealPortalDesignerConsole } from '../../src/components/portal';
import { useAuth } from '../../src/context/AuthContext';

export default function DesignerClientPortalRoute() {
    const { role } = useAuth();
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
            onBack={() => router.replace(role === 'admin' ? '/(admin)' : '/(designer)')}
        />
    );
}
