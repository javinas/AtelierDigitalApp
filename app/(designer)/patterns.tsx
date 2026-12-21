// ==============================================================================
// ATELIER DIGITAL — PANTALLA: MOTOR DE PATRONAJE (DISEÑADORA)
// Archivo: app/(designer)/patterns.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { PatternModule } from '../../src/components/pattern/PatternModule';
import { GarmentType } from '../../src/types/pattern/pattern';

export default function DesignerPatternsScreen() {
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

    const isFromCreation = Boolean(params.creation_id);
    const safeReturnTo =
        typeof params.returnTo === 'string' &&
        (params.returnTo.startsWith('/(designer)/') || params.returnTo.startsWith('/(admin)/'))
            ? params.returnTo
            : null;
    const resolvedTitleBack =
        safeReturnTo && typeof params.returnLabel === 'string' && params.returnLabel.trim()
            ? params.returnLabel.trim()
            : safeReturnTo
              ? '← Volver al Banco CAD M02'
              : isFromCreation
                ? '← Volver a Creaciones'
                : '← Volver al Atelier Diseñadora';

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
                } else if (isFromCreation) {
                    router.replace('/(designer)/creations');
                } else {
                    router.replace('/(designer)');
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
