// ==============================================================================
// ATELIER DIGITAL — PANEL ADMINISTRADOR: M13 ANALÍTICA WEB Y MARKETING
// Archivo: app/(admin)/analytics-admin.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { WebAnalyticsModule } from '../../src/components/analytics/WebAnalyticsModule';

export default function AdminAnalyticsScreen() {
    const { role } = useAuth();
    if (role !== 'admin') {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <WebAnalyticsModule
                backRoute="/(admin)"
                backLabel="Volver al Panel Admin"
                roleMode="admin"
            />
        </>
    );
}
