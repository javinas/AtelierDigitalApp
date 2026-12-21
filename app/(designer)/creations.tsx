// ==============================================================================
// ATELIER DIGITAL — PANTALLA: CREACIONES DE ALTA COSTURA (DISEÑADORA)
// Archivo: app/(designer)/creations.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { CreationsModule } from '../../src/components/creations/CreationsModule';
import type { CreationDetailTab } from '../../src/components/creations/creationsModel';

const VALID_CREATION_TABS: CreationDetailTab[] = [
    'resumen',
    'concepto',
    'medidas',
    'patronaje',
    'fitting',
    'materiales',
    'cotizaciones',
    'confeccion',
    'finanzas',
    'bitacora',
];

export default function DesignerCreationsScreen() {
    const params = useLocalSearchParams<{
        creation_id?: string;
        tab?: string;
        returnTo?: string;
        returnLabel?: string;
    }>();

    const safeInitialTab =
        typeof params.tab === 'string' &&
        (VALID_CREATION_TABS as readonly string[]).includes(params.tab)
            ? (params.tab as CreationDetailTab)
            : null;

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
        <CreationsModule
            key={`${params.creation_id || 'list'}-${safeInitialTab || ''}-${safeReturnTo || ''}`}
            onBack={() => router.replace('/(designer)')}
            titleBack="← Volver al Atelier Diseñadora"
            initialCreationId={params.creation_id}
            initialTab={safeInitialTab}
            returnOriginLabel={safeReturnLabel}
            onReturnToOrigin={
                safeReturnTo ? () => router.replace(safeReturnTo as never) : undefined
            }
            onOpenClient={(clientId: string) => {
                router.push({
                    pathname: '/(designer)/clients',
                    params: {
                        client_id: clientId,
                        returnTo: '/(designer)/creations',
                        returnLabel: 'Volver a Creaciones M03',
                    },
                });
            }}
        />
    );
}
