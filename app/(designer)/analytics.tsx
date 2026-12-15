// ==============================================================================
// ATELIER DIGITAL — PANEL DISEÑADORA: M13 ANALÍTICA WEB Y MARKETING
// Archivo: app/(designer)/analytics.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { WebAnalyticsModule } from '../../src/components/analytics/WebAnalyticsModule';

export default function DesignerAnalyticsScreen() {
    const { role } = useAuth();
    if (role !== 'designer' && role !== 'admin') {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <WebAnalyticsModule
                backRoute="/(designer)"
                backLabel="Volver al Atelier"
                roleMode="designer"
            />
        </>
    );
}
