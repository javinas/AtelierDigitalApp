// ==============================================================================
// ATELIER DIGITAL — PANTALLA: PORTAL E INVITACIONES REALES (M09 2.0)
// Archivo: app/(designer)/client-portal-invitations.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { RealPortalDesignerConsole } from '../../src/components/portal';
import { useAuth } from '../../src/context/AuthContext';

export default function DesignerClientPortalInvitationsRoute() {
    const { role } = useAuth();
    const params = useLocalSearchParams<{ client_id?: string | string[] }>();
    const rawClientId = Array.isArray(params.client_id) ? params.client_id[0] : params.client_id;

    return (
        <RealPortalDesignerConsole
            initialTab="portals"
            initialClientId={rawClientId}
            onBack={() => router.replace(role === 'admin' ? '/(admin)' : '/(designer)')}
        />
    );
}
