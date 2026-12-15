// ==============================================================================
// ATELIER DIGITAL — PANTALLA: DIRECTORIO DE CLIENTES (ADMINISTRACIÓN)
// Archivo: app/(admin)/clients.tsx
// ==============================================================================

import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ClientsModule } from '../../src/components/clients/ClientsModule';

export default function AdminClientsScreen() {
    const params = useLocalSearchParams<{ tab?: string }>();
    return (
        <ClientsModule
            onBack={() => router.replace('/(admin)')}
            titleBack="← Volver a Usuarios y Roles"
            initialTab={
                params.tab === 'pending_registrations' ? 'pending_registrations' : 'directory'
            }
        />
    );
}
