// ==============================================================================
// ATELIER DIGITAL — REDIRECCIÓN CANÓNICA: /mi-portal -> SALÓN PRIVADO (M09)
// Archivo: app/(client)/mi-portal.tsx
// ==============================================================================

import React from 'react';
import { Redirect } from 'expo-router';

export default function ClientPortalExperienceRoute() {
    return <Redirect href="/(client)" />;
}
