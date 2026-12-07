// ==============================================================================
// ATELIER DIGITAL — CARGA NATIVA DEL LOGOTIPO (ETAPA 2D — C5)
// Archivo: src/services/brandLogoNative.ts
// ==============================================================================
// Aislado en módulo independiente para que AtelierSettingsEditor.tsx lo importe
// dinámicamente solo en iOS/Android (Platform.OS !== 'web'), sin contaminar el
// grafo de imports Web ni el aislamiento de M09 (P2-T10).
// ==============================================================================

import { BRAND_LOGO_MAX_BYTES } from '../types/settings';
import {
    BrandLogoCandidateFile,
    validateBrandLogoFile,
} from './brandLogoService';

export interface NativeImagePickerLike {
    requestMediaLibraryPermissionsAsync: () => Promise<{ granted: boolean; status?: string }>;
    launchImageLibraryAsync: (options: {
        mediaTypes: ('images' | 'videos' | 'livePhotos')[];
        allowsEditing?: boolean;
        quality?: number;
    }) => Promise<{
        canceled: boolean;
        assets?: {
            uri: string;
            fileName?: string | null;
            mimeType?: string | null;
            fileSize?: number | null;
        }[];
    }>;
}

export interface NativeBrandLogoPickResult {
    canceled: boolean;
    input: BrandLogoCandidateFile | null;
    error: string | null;
}

export interface PickNativeBrandLogoOptions {
    picker?: NativeImagePickerLike;
    fetchBinary?: (uri: string) => Promise<ArrayBuffer>;
}

const HEIC_REGEX = /\.(heic|heif)$/i;
const HEIC_MIME_REGEX = /heic|heif/i;

function inferFileNameFromUri(uri: string, mimeType?: string | null): string {
    const cleanUri = (uri || '').split('?')[0].split('#')[0];
    const lastSegment = cleanUri.split('/').pop() || '';
    if (lastSegment && lastSegment.includes('.')) {
        return lastSegment;
    }
    const lowerMime = (mimeType || '').toLowerCase();
    if (lowerMime === 'image/png') return 'atelier-logo.png';
    if (lowerMime === 'image/webp') return 'atelier-logo.webp';
    return 'atelier-logo.jpg';
}

function inferMimeFromFileName(fileName: string): string {
    const lower = (fileName || '').toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.heic') || lower.endsWith('.heif')) return 'image/heic';
    return 'image/jpeg';
}

export async function pickNativeBrandLogoAsset(
    options?: PickNativeBrandLogoOptions,
): Promise<NativeBrandLogoPickResult> {
    try {
        const picker: NativeImagePickerLike =
            options?.picker || ((await import('expo-image-picker')) as unknown as NativeImagePickerLike);

        const permission = await picker.requestMediaLibraryPermissionsAsync();
        if (!permission?.granted) {
            return {
                canceled: false,
                input: null,
                error: 'Se requiere permiso de acceso a la galería para seleccionar el logotipo.',
            };
        }

        const pickResult = await picker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.9,
        });

        if (pickResult.canceled || !pickResult.assets || pickResult.assets.length === 0) {
            return {
                canceled: true,
                input: null,
                error: null,
            };
        }

        const asset = pickResult.assets[0];
        const fileName = asset.fileName?.trim() || inferFileNameFromUri(asset.uri, asset.mimeType);
        const mimeType = (asset.mimeType || inferMimeFromFileName(fileName)).toLowerCase().trim();

        if (HEIC_REGEX.test(fileName) || HEIC_MIME_REGEX.test(mimeType)) {
            return {
                canceled: false,
                input: null,
                error: 'El formato HEIC/HEIF no es compatible. Exporta o selecciona la imagen en PNG, JPG o WEBP.',
            };
        }

        // Validación temprana (antes de leer el archivo completo) si el sistema reporta tamaño
        const preliminarySize =
            typeof asset.fileSize === 'number' && asset.fileSize > 0 ? asset.fileSize : 1;
        const earlyCheck = validateBrandLogoFile({
            fileName,
            mimeType,
            sizeBytes: preliminarySize,
        });
        if (!earlyCheck.valid) {
            return {
                canceled: false,
                input: null,
                error: earlyCheck.error || 'Archivo de logotipo no válido.',
            };
        }

        const readBinary =
            options?.fetchBinary ||
            (async (uri: string) => {
                const response = await fetch(uri);
                if (!response.ok) {
                    throw new Error('No se pudo leer la imagen seleccionada desde el dispositivo.');
                }
                return response.arrayBuffer();
            });

        const arrayBuffer = await readBinary(asset.uri);
        const realBytes = arrayBuffer.byteLength;

        if (realBytes <= 0 || realBytes > BRAND_LOGO_MAX_BYTES) {
            return {
                canceled: false,
                input: null,
                error:
                    realBytes <= 0
                        ? 'El archivo de imagen está vacío.'
                        : 'El logotipo supera el tamaño máximo permitido de 2 MB.',
            };
        }

        const finalCheck = validateBrandLogoFile({
            fileName,
            mimeType,
            sizeBytes: realBytes,
        });
        if (!finalCheck.valid) {
            return {
                canceled: false,
                input: null,
                error: finalCheck.error || 'Archivo de logotipo no válido.',
            };
        }

        return {
            canceled: false,
            input: {
                fileName,
                mimeType,
                sizeBytes: realBytes,
                body: arrayBuffer,
            },
            error: null,
        };
    } catch (err: any) {
        return {
            canceled: false,
            input: null,
            error: err?.message || 'No se pudo seleccionar el logotipo desde el dispositivo.',
        };
    }
}
