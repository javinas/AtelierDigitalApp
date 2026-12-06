// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE MEDIOS EDITORIALES (BUCKET 'editorial-media')
// Archivo: src/services/editorialMediaService.ts
// ==============================================================================
// Módulo aislado para carga y limpieza de fotografía editorial (eventos,
// galerías de pasarela y prensa) en el bucket público dedicado 'editorial-media'.
// Reglas:
//   - Formatos: JPG, JPEG, PNG y WEBP (SVG estrictamente prohibido).
//   - Límite: 10 MB (10,485,760 bytes) — separado de brand-assets (2 MB).
//   - Escritura y borrado exclusivos para roles 'admin' y 'designer'.
//   - Nunca importado en app/(client)/* (preserva aislamiento M09 P2-T10).
// ==============================================================================

import { supabase } from '../supabase';
import {
    EDITORIAL_MEDIA_ALLOWED_EXTENSIONS,
    EDITORIAL_MEDIA_ALLOWED_MIME_TYPES,
    EDITORIAL_MEDIA_BUCKET,
    EDITORIAL_MEDIA_MAX_BYTES,
} from '../types/editorial';
import { isSafeEditorialImagePath } from '../utils/editorialHelpers';

export interface EditorialMediaCandidateFile {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    body?: Blob | Uint8Array | ArrayBuffer;
}

export interface EditorialMediaValidationResult {
    valid: boolean;
    error: string | null;
    normalizedExtension?: 'jpg' | 'png' | 'webp';
    normalizedMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface EditorialMediaServiceOptions {
    dbClient?: any;
}

export function validateEditorialMediaFile(
    file: Pick<EditorialMediaCandidateFile, 'fileName' | 'mimeType' | 'sizeBytes'>,
): EditorialMediaValidationResult {
    const cleanName = (file.fileName || '').trim();
    const lowerName = cleanName.toLowerCase();
    const cleanMime = (file.mimeType || '').trim().toLowerCase();

    if (!cleanName) {
        return { valid: false, error: 'Selecciona un archivo de imagen válido.' };
    }

    if (cleanMime.includes('svg') || lowerName.endsWith('.svg')) {
        return {
            valid: false,
            error: 'El formato SVG no está permitido por seguridad. Usa JPG, PNG o WEBP.',
        };
    }

    const extMatch = /\.([a-z0-9]+)$/i.exec(lowerName);
    const rawExt = extMatch ? extMatch[1] : '';
    const isAllowedExt = (EDITORIAL_MEDIA_ALLOWED_EXTENSIONS as readonly string[]).includes(rawExt);
    const isAllowedMime =
        (EDITORIAL_MEDIA_ALLOWED_MIME_TYPES as readonly string[]).includes(cleanMime) ||
        cleanMime === 'image/jpg';

    if (!isAllowedExt || !isAllowedMime) {
        return {
            valid: false,
            error: 'Formato no permitido. Solo se aceptan imágenes JPG, JPEG, PNG o WEBP.',
        };
    }

    if (!Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) {
        return { valid: false, error: 'El archivo seleccionado está vacío o dañado.' };
    }

    if (file.sizeBytes > EDITORIAL_MEDIA_MAX_BYTES) {
        return {
            valid: false,
            error: 'La imagen supera el límite máximo permitido de 10 MB.',
        };
    }

    if (rawExt === 'png' || cleanMime === 'image/png') {
        return {
            valid: true,
            error: null,
            normalizedExtension: 'png',
            normalizedMimeType: 'image/png',
        };
    }
    if (rawExt === 'webp' || cleanMime === 'image/webp') {
        return {
            valid: true,
            error: null,
            normalizedExtension: 'webp',
            normalizedMimeType: 'image/webp',
        };
    }
    return {
        valid: true,
        error: null,
        normalizedExtension: 'jpg',
        normalizedMimeType: 'image/jpeg',
    };
}

export async function uploadEditorialImage(
    file: EditorialMediaCandidateFile,
    folder: 'events' | 'posts' = 'events',
    options?: EditorialMediaServiceOptions,
): Promise<{ success: boolean; storagePath: string | null; error: string | null }> {
    const check = validateEditorialMediaFile(file);
    if (!check.valid || !check.normalizedExtension || !check.normalizedMimeType) {
        return {
            success: false,
            storagePath: null,
            error: check.error || 'Archivo de imagen inválido.',
        };
    }

    if (!file.body) {
        return {
            success: false,
            storagePath: null,
            error: 'No se pudo leer el contenido binario de la imagen.',
        };
    }

    const client = options?.dbClient || supabase;

    try {
        const { data: authData, error: authErr } = await client.auth.getUser();
        if (authErr || !authData?.user) {
            return {
                success: false,
                storagePath: null,
                error: 'Sesión no válida o expirada. Vuelve a iniciar sesión.',
            };
        }

        const { data: profileRow, error: profileErr } = await client
            .from('profiles')
            .select('role')
            .eq('id', authData.user.id)
            .maybeSingle();

        if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
            return {
                success: false,
                storagePath: null,
                error: 'Acceso denegado: solo administración o la diseñadora pueden subir fotografía editorial.',
            };
        }

        const safeSlug = file.fileName
            .replace(/\.[^.]+$/, '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 40) || 'editorial';

        const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const storagePath = `${folder}/${stamp}-${safeSlug}.${check.normalizedExtension}`;

        const { error: uploadErr } = await client.storage
            .from(EDITORIAL_MEDIA_BUCKET)
            .upload(storagePath, file.body, {
                contentType: check.normalizedMimeType,
                cacheControl: '31536000',
                upsert: false,
            });

        if (uploadErr) {
            const missingBucket = /bucket.*not found/i.test(uploadErr.message || '');
            return {
                success: false,
                storagePath: null,
                error: missingBucket
                    ? 'El bucket editorial-media aún no ha sido provisionado en Supabase (migración SQL pendiente).'
                    : `Error subiendo imagen editorial: ${uploadErr.message}`,
            };
        }

        return {
            success: true,
            storagePath,
            error: null,
        };
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error inesperado subiendo imagen.';
        return { success: false, storagePath: null, error: msg };
    }
}

export async function removeEditorialImage(
    storagePath: string,
    options?: EditorialMediaServiceOptions,
): Promise<{ success: boolean; error: string | null }> {
    const clean = (storagePath || '').trim();
    if (!clean || clean.startsWith('local:') || !isSafeEditorialImagePath(clean)) {
        return { success: true, error: null };
    }

    const client = options?.dbClient || supabase;
    try {
        const { error } = await client.storage.from(EDITORIAL_MEDIA_BUCKET).remove([clean]);
        if (error) {
            return { success: false, error: error.message };
        }
        return { success: true, error: null };
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error eliminando imagen.';
        return { success: false, error: msg };
    }
}
