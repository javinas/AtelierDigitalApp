// ==============================================================================
// ATELIER DIGITAL — PANTALLA: BANCO GLOBAL DE PATRONES (DISEÑADORA)
// Archivo: app/(designer)/pattern-bank.tsx
// ==============================================================================

import React from 'react';
import { router } from 'expo-router';
import { PatternBankModule } from '../../src/components/pattern/PatternBankModule';

export default function DesignerPatternBankScreen() {
    return (
        <PatternBankModule
            onBack={() => router.replace('/(designer)')}
            titleBack="← Volver al Atelier Diseñadora"
            onOpenCad={(params) => {
                const resolvedWorkflow = params.creationId
                    ? 'creation_pattern'
                    : params.clientId
                      ? 'direct_pattern'
                      : 'free_pattern';

                router.push({
                    pathname: '/(designer)/patterns',
                    params: {
                        workflow: resolvedWorkflow,
                        client_id: params.clientId || undefined,
                        session_id: params.sessionId || undefined,
                        creation_id: params.creationId || undefined,
                        garment_type: params.garmentType || undefined,
                        execution_id: params.executionId || undefined,
                        tab: 'cad',
                        returnTo: '/(designer)/pattern-bank',
                        returnLabel: '← Volver a Banco CAD M02',
                    },
                });
            }}
            onOpenClientDossier={(clientId) => {
                router.push({
                    pathname: '/(designer)/clients',
                    params: {
                        client_id: clientId,
                        returnTo: '/(designer)/pattern-bank',
                        returnLabel: 'Volver a Banco CAD M02',
                    },
                });
            }}
            onOpenCreation={(creationId) => {
                router.push({
                    pathname: '/(designer)/creations',
                    params: {
                        creation_id: creationId,
                        returnTo: '/(designer)/pattern-bank',
                        returnLabel: 'Volver a Banco CAD M02',
                    },
                });
            }}
        />
    );
}
