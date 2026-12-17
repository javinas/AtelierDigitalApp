// ==============================================================================
// ATELIER DIGITAL — PANEL DISEÑADORA: M11 TABLERO EJECUTIVO & INTEGRACIONES
// Archivo: app/(designer)/executive-dashboard.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { ExecutiveDashboardModule } from '../../src/components/executive/ExecutiveDashboardModule';
import { useAuth } from '../../src/context/AuthContext';

export default function DesignerExecutiveDashboardScreen() {
    const { role } = useAuth();
    if (role !== 'designer' && role !== 'admin') {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <ExecutiveDashboardModule
                backRoute="/(designer)"
                backLabel="Volver al Atelier"
                roleMode="designer"
            />
        </>
    );
}
