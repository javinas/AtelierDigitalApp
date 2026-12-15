// ==============================================================================
// ATELIER DIGITAL — PANTALLA: CREACIONES DE ALTA COSTURA (DISEÑADORA)
// Archivo: app/(designer)/creations.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { CreationsModule } from '../../src/components/creations/CreationsModule';

export default function DesignerCreationsScreen() {
    const params = useLocalSearchParams<{
        creation_id?: string;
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
        <CreationsModule
            onBack={() => router.replace('/(designer)')}
            titleBack="← Volver al Atelier Diseñadora"
            initialCreationId={params.creation_id}
            returnOriginLabel={safeReturnLabel}
            onReturnToOrigin={
                safeReturnTo ? () => router.replace(safeReturnTo as any) : undefined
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
