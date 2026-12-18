// ==============================================================================
// ATELIER DIGITAL — CONTEXTO MODO PRIVACIDAD (VELO DISCRETO DE MONTOS) M09
// Archivo: src/context/PortalPrivacyContext.tsx
// ==============================================================================

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

interface PortalPrivacyContextValue {
    privacyMode: boolean;
    togglePrivacyMode: () => void;
    setPrivacyMode: (next: boolean) => void;
}

const PortalPrivacyContext = createContext<PortalPrivacyContextValue>({
    privacyMode: false,
    togglePrivacyMode: () => undefined,
    setPrivacyMode: () => undefined,
});

export function PortalPrivacyProvider({ children }: { children: React.ReactNode }) {
    const [privacyMode, setPrivacyMode] = useState<boolean>(false);

    const togglePrivacyMode = useCallback(() => {
        setPrivacyMode((prev) => !prev);
    }, []);

    const value = useMemo(
        () => ({ privacyMode, togglePrivacyMode, setPrivacyMode }),
        [privacyMode, togglePrivacyMode],
    );

    return (
        <PortalPrivacyContext.Provider value={value}>
            {children}
        </PortalPrivacyContext.Provider>
    );
}

export function usePortalPrivacy(): PortalPrivacyContextValue {
    return useContext(PortalPrivacyContext);
}
