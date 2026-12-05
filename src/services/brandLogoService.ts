// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE LOGOTIPO E IMÁGENES INSTITUCIONALES (DECISIÓN D1)
// Archivo: src/services/brandLogoService.ts
// ==============================================================================
// Módulo aislado para carga y limpieza del logotipo del atelier en el bucket
// dedicado 'brand-assets'.
// Reglas de seguridad (D1):
// - Formatos permitidos: PNG, JPG/JPEG y WEBP.
// - SVG estrictamente prohibido (prevención XSS).
// - Tamaño máximo: 2 MB (2,097,152 bytes).
// - Escritura y eliminación exclusivas para roles 'admin' y 'designer'.
// - Separado de settingsService.ts para mantener 0 referencias a supabase.storage
//   dentro del grafo de imports del portal de clientas (M09 P2-T10).
// ==============================================================================

import { supabase } from '../supabase';
import {
    BRAND_ASSETS_BUCKET,
    BRAND_LOGO_ALLOWED_EXTENSIONS,
    BRAND_LOGO_ALLOWED_MIME_TYPES,
    BRAND_LOGO_MAX_BYTES,
} from '../types/settings';
import { isSafeBrandStoragePath } from '../utils/atelierFormatters';

export interface BrandLogoCandidateFile {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    body?: Blob | Uint8Array | ArrayBuffer;
}

export interface BrandLogoValidationResult {
    valid: boolean;
    error: string | null;
    normalizedExtension?: 'png' | 'jpg' | 'webp';
    normalizedMimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
}

export interface BrandLogoServiceOptions {
    dbClient?: any;
}

/**
 * Valida formato, extensión y tamaño máximo de 2 MB antes de tocar Storage.
 * Bloquea explícitamente SVG y archivos que superen 2 MB.
 */
export function validateBrandLogoFile(
    file: Pick<BrandLogoCandidateFile, 'fileName' | 'mimeType' | 'sizeBytes'>,
): BrandLogoValidationResult {
    const cleanName = (file.fileName || '').trim();
    const lowerName = cleanName.toLowerCase();
    const cleanMime = (file.mimeType || '').trim().toLowerCase();

    if (!cleanName) {
        return { valid: false, error: 'Selecciona un archivo de imagen válido.' };
    }

    // Bloqueo explícito contra SVG (XSS)
    if (cleanMime.includes('svg') || lowerName.endsWith('.svg')) {
        return {
            valid: false,
            error: 'El formato SVG no está permitido por seguridad. Usa PNG, JPG o WEBP.',
        };
    }

    const extMatch = /\.([a-z0-9]+)$/i.exec(lowerName);
    const rawExt = extMatch ? extMatch[1] : '';

    const isAllowedExt = (BRAND_LOGO_ALLOWED_EXTENSIONS as readonly string[]).includes(rawExt);
    const isAllowedMime =
        (BRAND_LOGO_ALLOWED_MIME_TYPES as readonly string[]).includes(cleanMime) ||
        cleanMime === 'image/jpg';

    if (!isAllowedExt || !isAllowedMime) {
        return {
            valid: false,
            error: 'Formato no permitido. Solo se aceptan imágenes PNG, JPG o WEBP.',
        };
    }

    if (!Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) {
        return {
            valid: false,
            error: 'El archivo seleccionado está vacío o dañado.',
        };
    }

    if (file.sizeBytes > BRAND_LOGO_MAX_BYTES) {
        return {
            valid: false,
            error: 'El logotipo supera el límite máximo de 2 MB. Reduce su tamaño e intenta de nuevo.',
        };
    }

    const normalizedExtension: 'png' | 'jpg' | 'webp' =
        rawExt === 'png' ? 'png' : rawExt === 'webp' ? 'webp' : 'jpg';
    const normalizedMimeType: 'image/png' | 'image/jpeg' | 'image/webp' =
        normalizedExtension === 'png'
            ? 'image/png'
            : normalizedExtension === 'webp'
              ? 'image/webp'
              : 'image/jpeg';

    return {
        valid: true,
        error: null,
        normalizedExtension,
        normalizedMimeType,
    };
}

/**
 * Genera una ruta versionada y deterministamente segura dentro de brand-assets
 * separada lógicamente por tipo de recurso ('logo' o 'editorial').
 */
export function buildSafeBrandAssetPath(
    category: 'logo' | 'editorial',
    extension: 'png' | 'jpg' | 'webp',
    timestampMs: number = Date.now(),
    suffix: string = Math.random().toString(36).slice(2, 8),
): string {
    const cleanSuffix = suffix.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'asset';
    const candidate = `${category}/atelier-${category}-${timestampMs}-${cleanSuffix}.${extension}`;
    if (!isSafeBrandStoragePath(candidate)) {
        throw new Error('No se pudo generar una ruta segura para el recurso de marca.');
    }
    return candidate;
}

/**
 * Sube un nuevo logotipo institucional a 'brand-assets' tras validar formato,
 * tamaño (<= 2 MB) y rol autorizado ('admin' o 'designer').
 */
export async function uploadBrandLogo(
    file: BrandLogoCandidateFile,
    previousStoragePath?: string | null,
    options?: BrandLogoServiceOptions,
): Promise<{ storagePath: string | null; error: string | null }> {
    const validation = validateBrandLogoFile(file);
    if (!validation.valid || !validation.normalizedExtension || !validation.normalizedMimeType) {
        return { storagePath: null, error: validation.error || 'Archivo no válido.' };
    }

    if (!file.body) {
        return { storagePath: null, error: 'No se recibió contenido binario del logotipo.' };
    }

    const client = options?.dbClient || supabase;

    try {
        const { data: authData, error: authErr } = await client.auth.getUser();
        if (authErr || !authData?.user) {
            return {
                storagePath: null,
                error: 'Sesión no válida o expirada. Inicia sesión nuevamente.',
            };
        }

        const { data: profileRow, error: profileErr } = await client
            .from('profiles')
            .select('role')
            .eq('id', authData.user.id)
            .maybeSingle();

        if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
            return {
                storagePath: null,
                error: 'Acceso denegado: solo administración o la diseñadora pueden actualizar el logotipo.',
            };
        }

        const targetPath = buildSafeBrandAssetPath('logo', validation.normalizedExtension);

        const { error: uploadErr } = await client.storage
            .from(BRAND_ASSETS_BUCKET)
            .upload(targetPath, file.body, {
                contentType: validation.normalizedMimeType,
                cacheControl: '3600',
                upsert: false,
            });

        if (uploadErr) {
            const msg = uploadErr.message || 'No se pudo subir el logotipo.';
            if (/bucket not found/i.test(msg)) {
                return {
                    storagePath: null,
                    error: 'El bucket de marca (brand-assets) aún no está habilitado en el servidor. Aplica la migración de Etapa 1B para activar la carga de logotipo.',
                };
            }
            return { storagePath: null, error: `No se pudo subir el logotipo: ${msg}` };
        }

        // Limpieza best-effort del logotipo anterior dentro de brand-assets
        if (
            previousStoragePath &&
            previousStoragePath !== targetPath &&
            isSafeBrandStoragePath(previousStoragePath)
        ) {
            await client.storage
                .from(BRAND_ASSETS_BUCKET)
                .remove([previousStoragePath])
                .catch(() => {});
        }

        return { storagePath: targetPath, error: null };
    } catch (err: any) {
        return {
            storagePath: null,
            error: err?.message || 'Error inesperado subiendo el logotipo.',
        };
    }
}

/**
 * Elimina un logotipo previo del bucket dedicado brand-assets (solo admin/designer).
 */
export async function removeBrandLogo(
    storagePath: string,
    options?: BrandLogoServiceOptions,
): Promise<{ success: boolean; error: string | null }> {
    if (!isSafeBrandStoragePath(storagePath)) {
        return { success: false, error: 'Ruta de logotipo no válida.' };
    }

    const client = options?.dbClient || supabase;
    try {
        const { data: authData, error: authErr } = await client.auth.getUser();
        if (authErr || !authData?.user) {
            return { success: false, error: 'Sesión no válida o expirada.' };
        }

        const { data: profileRow } = await client
            .from('profiles')
            .select('role')
            .eq('id', authData.user.id)
            .maybeSingle();

        if (!profileRow || !['admin', 'designer'].includes(profileRow.role)) {
            return { success: false, error: 'Acceso denegado para eliminar recursos de marca.' };
        }

        const { error } = await client.storage.from(BRAND_ASSETS_BUCKET).remove([storagePath]);
        if (error) {
            return { success: false, error: error.message };
        }
        return { success: true, error: null };
    } catch (err: any) {
        return { success: false, error: err?.message || 'Error eliminando logotipo.' };
    }
}
