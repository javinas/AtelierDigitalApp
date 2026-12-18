// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE CONFIGURACIÓN DE LANDING PÚBLICA (A–F)
// Archivo: src/services/landingConfigService.ts
// ==============================================================================
// Lee de forma pública (solo lectura anon/authenticated) la parametrización de
// secciones editoriales de la portada desde public.landing_showcase_config (id=1).
// Si la tabla aún no existe en Supabase (PGRST205 / 42P01), retorna de manera
// silenciosa y segura DEFAULT_LANDING_CONFIG sin bloquear ni generar errores UI.
// Las escrituras están protegidas por RLS (public.is_admin_or_designer()).
// ==============================================================================

import { supabase } from '../supabase';
import {
    cloneDefaultLandingConfig,
    isSafeLandingUrl,
    mergeLandingConfigWithDefaults,
} from '../data/landingDefaults';
import { LandingShowcaseConfig } from '../types/landingConfig';

export interface LandingConfigReadResult {
    config: LandingShowcaseConfig;
    isDefault: boolean;
    schemaPendingMigration: boolean;
    updatedAt: string | null;
    error: string | null;
}

export interface LandingConfigSaveResult {
    success: boolean;
    config?: LandingShowcaseConfig;
    schemaPendingMigration?: boolean;
    error: string | null;
}

function isMissingSchemaError(err: any): boolean {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const message = String(err.message || '').toLowerCase();
    return (
        code === 'PGRST205' ||
        code === '42P01' ||
        message.includes('landing_showcase_config') && message.includes('does not exist')
    );
}

export function validateLandingConfig(config: LandingShowcaseConfig): string | null {
    if (!config || typeof config !== 'object') {
        return 'Configuración inválida de portada.';
    }

    if (
        config.authorAtelier.runway_profile_url.trim() &&
        !/^https:\/\/[^\s]+$/i.test(config.authorAtelier.runway_profile_url.trim())
    ) {
        return 'El enlace de Runway 7 debe comenzar con https://.';
    }

    if (
        config.authorAtelier.portrait_image_path.trim() &&
        !isSafeLandingUrl(config.authorAtelier.portrait_image_path)
    ) {
        return 'La imagen del retrato debe ser una clave local válida o una URL https://.';
    }

    if (
        config.authorAtelier.workspace_image_path.trim() &&
        !isSafeLandingUrl(config.authorAtelier.workspace_image_path)
    ) {
        return 'La imagen del taller debe ser una clave local válida o una URL https://.';
    }

    if (
        config.portalPreview.hero_image_path.trim() &&
        !isSafeLandingUrl(config.portalPreview.hero_image_path)
    ) {
        return 'La imagen del Salón Privado M09 debe ser una clave local válida o una URL https://.';
    }

    for (const item of config.materialCraft.items) {
        if (item.image_path.trim() && !isSafeLandingUrl(item.image_path)) {
            return `La imagen de "${item.title_es || item.code}" debe ser clave local o URL https://.`;
        }
    }

    return null;
}

export async function fetchPublicLandingConfig(): Promise<LandingConfigReadResult> {
    try {
        const { data, error } = await supabase
            .from('landing_showcase_config')
            .select('config, updated_at')
            .eq('id', 1)
            .maybeSingle();

        if (error) {
            if (isMissingSchemaError(error)) {
                return {
                    config: cloneDefaultLandingConfig(),
                    isDefault: true,
                    schemaPendingMigration: true,
                    updatedAt: null,
                    error: null,
                };
            }
            return {
                config: cloneDefaultLandingConfig(),
                isDefault: true,
                schemaPendingMigration: false,
                updatedAt: null,
                error: error.message,
            };
        }

        if (!data || !data.config || Object.keys(data.config).length === 0) {
            return {
                config: cloneDefaultLandingConfig(),
                isDefault: true,
                schemaPendingMigration: false,
                updatedAt: data?.updated_at ?? null,
                error: null,
            };
        }

        return {
            config: mergeLandingConfigWithDefaults(data.config as Partial<LandingShowcaseConfig>),
            isDefault: false,
            schemaPendingMigration: false,
            updatedAt: data.updated_at ?? null,
            error: null,
        };
    } catch (err: any) {
        return {
            config: cloneDefaultLandingConfig(),
            isDefault: true,
            schemaPendingMigration: false,
            updatedAt: null,
            error: err?.message || 'Error leyendo configuración de portada.',
        };
    }
}

export async function saveLandingShowcaseConfig(
    nextConfig: LandingShowcaseConfig,
): Promise<LandingConfigSaveResult> {
    const validationErr = validateLandingConfig(nextConfig);
    if (validationErr) {
        return { success: false, error: validationErr };
    }

    try {
        const { data: userData } = await supabase.auth.getUser();
        const sanitized = mergeLandingConfigWithDefaults(nextConfig);

        const { data, error } = await supabase
            .from('landing_showcase_config')
            .upsert(
                {
                    id: 1,
                    config: sanitized,
                    updated_by: userData?.user?.id ?? null,
                },
                { onConflict: 'id' },
            )
            .select('config')
            .single();

        if (error) {
            if (isMissingSchemaError(error)) {
                return {
                    success: false,
                    schemaPendingMigration: true,
                    error:
                        'La tabla public.landing_showcase_config aún no ha sido creada en Supabase. Ejecuta la migración 20261218100000_landing_showcase_config.sql para habilitar la edición en la nube.',
                };
            }
            return { success: false, error: error.message };
        }

        return {
            success: true,
            config: mergeLandingConfigWithDefaults(
                (data?.config as Partial<LandingShowcaseConfig>) || sanitized,
            ),
            error: null,
        };
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'No se pudo guardar la configuración de portada.',
        };
    }
}
