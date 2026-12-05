// ==============================================================================
// ATELIER DIGITAL — CONTEXTO GLOBAL DE CONFIGURACIÓN DEL ATELIER (ETAPA 1B)
// Archivo: src/context/AtelierSettingsContext.tsx
// ==============================================================================
// Fuente única de verdad reactiva para:
// - Proyección pública (publicSettings): 16 columnas seguras desde
//   public.v_atelier_public_settings para anon (landing) y client (portal M09).
// - Configuración completa (settings): 27 columnas desde public.atelier_settings
//   exclusivamente cuando role === 'admin' | 'designer'. Se limpia de memoria al
//   cerrar sesión o para roles no privilegiados.
// ==============================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
    AtelierSettings,
    DEFAULT_PUBLIC_ATELIER_SETTINGS,
    fetchAtelierSettings,
    fetchPublicAtelierSettings,
    projectPublicAtelierSettings,
    PublicAtelierSettings,
    saveAtelierSettings,
} from '../services/settingsService';
import { resolveBrandAssetPublicUrl } from '../utils/atelierFormatters';

export interface AtelierSettingsContextValue {
    /** Proyección pública segura (16 campos, sin NIT ni dirección privada). */
    publicSettings: PublicAtelierSettings;
    /** Configuración completa (solo disponible para roles 'admin' y 'designer'; null para anon/client). */
    settings: AtelierSettings | null;
    /** URL pública segura del logotipo en brand-assets o null (fallback a logo local). */
    logoUrl: string | null;
    isLoading: boolean;
    isDefault: boolean;
    schemaPendingMigration: boolean;
    error: string | null;
    refreshSettings: () => Promise<void>;
    saveSettings: (
        next: AtelierSettings,
    ) => Promise<{ success: boolean; data?: AtelierSettings; error: string | null }>;
}

const DEFAULT_CONTEXT_VALUE: AtelierSettingsContextValue = {
    publicSettings: DEFAULT_PUBLIC_ATELIER_SETTINGS,
    settings: null,
    logoUrl: null,
    isLoading: false,
    isDefault: true,
    schemaPendingMigration: false,
    error: null,
    refreshSettings: async () => {},
    saveSettings: async () => ({
        success: false,
        error: 'Contexto de configuración no inicializado.',
    }),
};

const AtelierSettingsContext = createContext<AtelierSettingsContextValue>(DEFAULT_CONTEXT_VALUE);

export function AtelierSettingsProvider({ children }: { children: React.ReactNode }) {
    const { session, role, loading: authLoading } = useAuth();
    const isPrivileged = Boolean(session && (role === 'admin' || role === 'designer'));

    const [publicSettings, setPublicSettings] = useState<PublicAtelierSettings>(
        DEFAULT_PUBLIC_ATELIER_SETTINGS,
    );
    const [fullSettings, setFullSettings] = useState<AtelierSettings | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [isDefault, setIsDefault] = useState<boolean>(true);
    const [schemaPendingMigration, setSchemaPendingMigration] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    const fetchAndApply = useCallback(async (privileged: boolean) => {
        if (privileged) {
            const res = await fetchAtelierSettings();
            return { privileged: true as const, res };
        }
        const pubRes = await fetchPublicAtelierSettings();
        return { privileged: false as const, pubRes };
    }, []);

    const refreshSettings = useCallback(async () => {
        setIsLoading(true);
        setError(null);

        const outcome = await fetchAndApply(isPrivileged);
        if (outcome.privileged) {
            setFullSettings(outcome.res.data);
            setPublicSettings(projectPublicAtelierSettings(outcome.res.data));
            setIsDefault(outcome.res.isDefault);
            setSchemaPendingMigration(Boolean(outcome.res.schemaPendingMigration));
            if (outcome.res.error && !outcome.res.isDefault) {
                setError(outcome.res.error);
            }
        } else {
            setFullSettings(null);
            setSchemaPendingMigration(false);
            setPublicSettings(outcome.pubRes.data);
            setIsDefault(outcome.pubRes.isDefault);
            if (outcome.pubRes.error && !outcome.pubRes.isDefault) {
                setError(outcome.pubRes.error);
            }
        }
        setIsLoading(false);
    }, [fetchAndApply, isPrivileged]);

    useEffect(() => {
        if (authLoading) return;

        let active = true;

        (async () => {
            const outcome = await fetchAndApply(isPrivileged);
            if (!active) return;

            setError(null);
            if (outcome.privileged) {
                setFullSettings(outcome.res.data);
                setPublicSettings(projectPublicAtelierSettings(outcome.res.data));
                setIsDefault(outcome.res.isDefault);
                setSchemaPendingMigration(Boolean(outcome.res.schemaPendingMigration));
                if (outcome.res.error && !outcome.res.isDefault) {
                    setError(outcome.res.error);
                }
            } else {
                // Roles no privilegiados (anon / client): limpiar estado privado en RAM
                // y conservar únicamente la vista pública segura (16 columnas).
                setFullSettings(null);
                setSchemaPendingMigration(false);
                setPublicSettings(outcome.pubRes.data);
                setIsDefault(outcome.pubRes.isDefault);
                if (outcome.pubRes.error && !outcome.pubRes.isDefault) {
                    setError(outcome.pubRes.error);
                }
            }
            setIsLoading(false);
        })();

        return () => {
            active = false;
        };
    }, [authLoading, fetchAndApply, isPrivileged]);

    const saveSettings = useCallback(
        async (
            next: AtelierSettings,
        ): Promise<{ success: boolean; data?: AtelierSettings; error: string | null }> => {
            if (!isPrivileged) {
                return {
                    success: false,
                    error: 'Acceso denegado: no tienes permisos para modificar la configuración del atelier.',
                };
            }

            const result = await saveAtelierSettings(next);
            if (result.success && result.data) {
                setFullSettings(result.data);
                setPublicSettings(projectPublicAtelierSettings(result.data));
                setIsDefault(false);
                setSchemaPendingMigration(false);
                setError(null);
            }
            return result;
        },
        [isPrivileged],
    );

    const logoUrl = useMemo(
        () => resolveBrandAssetPublicUrl(publicSettings.logo_storage_path),
        [publicSettings.logo_storage_path],
    );

    const value = useMemo<AtelierSettingsContextValue>(
        () => ({
            publicSettings,
            settings: isPrivileged ? fullSettings : null,
            logoUrl,
            isLoading,
            isDefault,
            schemaPendingMigration,
            error,
            refreshSettings,
            saveSettings,
        }),
        [
            publicSettings,
            isPrivileged,
            fullSettings,
            logoUrl,
            isLoading,
            isDefault,
            schemaPendingMigration,
            error,
            refreshSettings,
            saveSettings,
        ],
    );

    return (
        <AtelierSettingsContext.Provider value={value}>
            {children}
        </AtelierSettingsContext.Provider>
    );
}

/**
 * Hook seguro: si un componente se renderiza fuera del Provider (por ejemplo en
 * pruebas unitarias aisladas), retorna DEFAULT_CONTEXT_VALUE sin lanzar error.
 */
export function useAtelierSettings(): AtelierSettingsContextValue {
    return useContext(AtelierSettingsContext);
}
