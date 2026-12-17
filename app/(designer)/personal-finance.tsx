// ==============================================================================
// ATELIER DIGITAL — PANEL DISEÑADORA: M14 FINANZAS PERSONALES
// Archivo: app/(designer)/personal-finance.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { PersonalFinanceModule } from '../../src/components/personalFinance/PersonalFinanceModule';

export default function DesignerPersonalFinanceScreen() {
    const { role, user } = useAuth();

    // Exclusivo para el perfil real de Diseñadora (sin acceso para admin o client)
    if (role !== 'designer' || !user?.id) {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <PersonalFinanceModule />
        </>
    );
}
