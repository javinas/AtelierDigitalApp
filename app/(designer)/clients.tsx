// ==============================================================================
// ATELIER DIGITAL — PANTALLA: DIRECTORIO DE CLIENTES (DISEÑADORA)
// Archivo: app/(designer)/clients.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ClientsModule } from '../../src/components/clients/ClientsModule';

export default function DesignerClientsScreen() {
    const params = useLocalSearchParams<{
        client_id?: string;
        tab?: string;
        returnTo?: string;
        returnLabel?: string;
    }>();

    const safeReturnTo =
        typeof params.returnTo === 'string' &&
        (params.returnTo.startsWith('/(designer)/') || params.returnTo.startsWith('/(admin)/'))
            ? params.returnTo
            : null;
    const safeReturnLabel =
        safeReturnTo && typeof params.returnLabel === 'string' && params.returnLabel.trim()
            ? params.returnLabel.trim()
            : safeReturnTo
              ? 'Volver al módulo anterior'
              : null;

    return (
        <ClientsModule
            key={`${params.client_id || 'dir'}-${params.tab || 'dir'}-${params.returnTo || ''}`}
            onBack={() => router.replace('/(designer)')}
            titleBack="← Volver al Atelier Diseñadora"
            initialDossierClientId={params.client_id || null}
            initialTab={
                params.tab === 'pending_registrations' ? 'pending_registrations' : 'directory'
            }
            returnOriginLabel={safeReturnLabel}
            onReturnToOrigin={
                safeReturnTo ? () => router.replace(safeReturnTo as any) : undefined
            }
        />
    );
}
