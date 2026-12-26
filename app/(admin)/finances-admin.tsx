// ==============================================================================
// ATELIER DIGITAL — PANEL ADMIN: FINANZAS & COSTOS DEL ATELIER (MÓDULO 07)
// Archivo: app/(admin)/finances-admin.tsx
// ==============================================================================
// Ruta administrativa dedicada para evitar colisiones con /(designer)/finances.
// Consume FinancialStudioScreen respaldado por get_atelier_financial_overview_m07
// y políticas RLS de public.is_admin_or_designer().
// ==============================================================================

import React from 'react';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { FinancialStudioScreen } from '../../src/components/commercial/FinancialStudioScreen';

export default function AdminFinancesRoute() {
    const { role, signOut } = useAuth();

    if (role !== 'admin') {
        return null;
    }

    const handleSignOut = async () => {
        await signOut();
        router.replace('/(auth)/login');
    };

    return (
        <>
            <StatusBar style="dark" />
            <FinancialStudioScreen
                onBack={() => router.replace('/(admin)')}
                backLabel="← Volver a Administración"
                onOpenCreation={(creationId) =>
                    router.push({
                        pathname: '/(admin)/clients',
                        params: { creation_id: creationId },
                    } as any)
                }
                onOpenCreations={() => router.push('/(admin)/clients')}
                creationsButtonLabel="Directorio de Clientes →"
                roleLabel="ROL: ADMINISTRADOR"
                onSignOut={handleSignOut}
            />
        </>
    );
}
