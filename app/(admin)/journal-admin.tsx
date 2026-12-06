// ==============================================================================
// ATELIER DIGITAL — PANEL ADMIN: GESTIÓN DE THE JOURNAL
// Archivo: app/(admin)/journal-admin.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { EditorialJournalManager } from '../../src/components/journal/EditorialJournalManager';

export default function AdminJournalScreen() {
    const { role } = useAuth();
    if (role !== 'admin') {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <EditorialJournalManager
                backRoute="/(admin)"
                backLabel="Volver a Administración"
                roleLabel="ROL: ADMINISTRADOR"
            />
        </>
    );
}
