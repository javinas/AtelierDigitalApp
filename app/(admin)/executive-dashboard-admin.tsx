// ==============================================================================
// ATELIER DIGITAL — PANEL ADMINISTRADOR: M11 TABLERO EJECUTIVO & INTEGRACIONES
// Archivo: app/(admin)/executive-dashboard-admin.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { ExecutiveDashboardModule } from '../../src/components/executive/ExecutiveDashboardModule';
import { useAuth } from '../../src/context/AuthContext';

export default function AdminExecutiveDashboardScreen() {
    const { role } = useAuth();
    if (role !== 'admin') {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <ExecutiveDashboardModule
                backRoute="/(admin)"
                backLabel="Volver al Panel Admin"
                roleMode="admin"
            />
        </>
    );
}
