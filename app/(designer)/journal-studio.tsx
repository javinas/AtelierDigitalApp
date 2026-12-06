// ==============================================================================
// ATELIER DIGITAL — PANEL DISEÑADORA: GESTIÓN DE THE JOURNAL
// Archivo: app/(designer)/journal-studio.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { EditorialJournalManager } from '../../src/components/journal/EditorialJournalManager';

export default function DesignerJournalScreen() {
    const { role } = useAuth();
    if (role !== 'designer' && role !== 'admin') {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <EditorialJournalManager
                backRoute="/(designer)"
                backLabel="Volver al Atelier"
                roleLabel="ROL: DISEÑADORA"
            />
        </>
    );
}
