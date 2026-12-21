// ==============================================================================
// ATELIER DIGITAL — PANTALLA: MOTOR DE PATRONAJE (ADMINISTRADOR)
// Archivo: app/(admin)/patterns.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { PatternModule } from '../../src/components/pattern/PatternModule';
import { GarmentType } from '../../src/types/pattern/pattern';

export default function AdminPatternsScreen() {
    const params = useLocalSearchParams<{
        creation_id?: string;
        client_id?: string;
        session_id?: string;
        garment_type?: string;
        execution_id?: string;
        tab?: 'garment' | 'cad' | 'fitting' | 'specifications' | 'history';
        workflow?: 'hub' | 'measurements' | 'direct_pattern' | 'creation_pattern' | 'free_pattern';
        returnTo?: string;
        returnLabel?: string;
    }>();

    const safeReturnTo =
        typeof params.returnTo === 'string' &&
        (params.returnTo.startsWith('/(admin)/') || params.returnTo.startsWith('/(designer)/'))
            ? params.returnTo
            : null;
    const resolvedTitleBack =
        safeReturnTo && typeof params.returnLabel === 'string' && params.returnLabel.trim()
            ? params.returnLabel.trim()
            : '← Volver al Panel Administrador';

    const resolvedWorkflow =
        params.workflow ||
        (params.creation_id
            ? 'creation_pattern'
            : params.client_id
              ? 'direct_pattern'
              : params.execution_id
                ? 'free_pattern'
                : 'hub');

    const safeTab =
        params.tab && ['garment', 'cad', 'fitting', 'specifications', 'history'].includes(params.tab)
            ? params.tab
            : params.execution_id
              ? 'cad'
              : null;

    return (
        <PatternModule
            key={`${params.execution_id || 'new'}-${params.creation_id || ''}-${params.client_id || ''}-${resolvedWorkflow}`}
            onBack={() => {
                if (safeReturnTo) {
                    router.replace(safeReturnTo as any);
                } else {
                    router.replace('/(admin)');
                }
            }}
            titleBack={resolvedTitleBack}
            initialClientId={params.client_id || null}
            initialSessionId={params.session_id || null}
            initialCreationId={params.creation_id || null}
            initialGarmentType={(params.garment_type as GarmentType) || null}
            initialExecutionId={params.execution_id || null}
            initialTab={safeTab}
            initialWorkflow={resolvedWorkflow}
        />
    );
}
