// ==============================================================================
// ATELIER DIGITAL — RUTA DISEÑADORA: BY KATHERINE CARROLL — ARCHIVO HISTÓRICO
// Archivo: app/(designer)/brand-archive.tsx
// ==============================================================================

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { BrandArchiveStudioScreen } from '../../src/components/brandArchive/BrandArchiveStudioScreen';

export default function BrandArchiveScreen() {
    const { role } = useAuth();
    if (role !== 'designer' && role !== 'admin') {
        return null;
    }

    return (
        <>
            <StatusBar style="dark" />
            <BrandArchiveStudioScreen
                backRoute="/(designer)"
                backLabel="← Volver al Atelier Diseñadora"
            />
        </>
    );
}
