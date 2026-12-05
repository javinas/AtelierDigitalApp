// ==============================================================================
// ATELIER DIGITAL — FORMATEADORES Y UTILIDADES DE CONFIGURACIÓN (ETAPA 1B)
// Archivo: src/utils/atelierFormatters.ts
// ==============================================================================
// Funciones puras sin dependencias de la API de Storage ni servicios privilegiados,
// seguras para su consumo desde landing, PDFs, taller y portal M09.
// ==============================================================================

import {
    BRAND_ASSETS_BUCKET,
    BRAND_LOGO_PATH_REGEX,
    PublicAtelierSettings,
    SettingCurrency,
    SettingDateFormat,
    SettingSeparator,
} from '../types/settings';
import { extractBogotaIsoDate, isValidIsoCalendarDate } from './fittingDates';

export interface NumberFormatPrefs {
    decimal_separator: SettingSeparator;
    thousands_separator: SettingSeparator;
}

export interface DateFormatPrefs {
    date_format: SettingDateFormat;
}

/**
 * Verifica que una ruta relativa en el bucket brand-assets cumpla la lista
 * positiva segura (solo carpetas logo/ o editorial/, solo PNG/JPG/WEBP, sin SVG
 * ni path traversal).
 */
export function isSafeBrandStoragePath(path?: string | null): boolean {
    if (!path) return false;
    const trimmed = path.trim();
    if (!trimmed || trimmed.length > 240) return false;
    if (trimmed.includes('..') || trimmed.includes('\\') || /[\r\n]/.test(trimmed)) {
        return false;
    }
    if (/^(https?:|data:|javascript:|file:)/i.test(trimmed)) {
        return false;
    }
    if (/\.svg$/i.test(trimmed)) {
        return false;
    }
    return BRAND_LOGO_PATH_REGEX.test(trimmed);
}

/**
 * Construye la URL pública CDN de un recurso institucional en brand-assets sin
 * invocar la API de Storage (preserva el aislamiento del grafo de imports M09).
 */
export function resolveBrandAssetPublicUrl(
    storagePath?: string | null,
    supabaseUrlOverride?: string,
): string | null {
    if (!isSafeBrandStoragePath(storagePath)) {
        return null;
    }
    const baseUrl = (
        supabaseUrlOverride ||
        (typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_SUPABASE_URL : '') ||
        ''
    )
        .trim()
        .replace(/\/+$/, '');

    if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
        return null;
    }

    const encodedPath = storagePath!
        .trim()
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');

    return `${baseUrl}/storage/v1/object/public/${BRAND_ASSETS_BUCKET}/${encodedPath}`;
}

/**
 * Decisión D2: formatea exclusivamente ciudad y país para exposición pública
 * (ej. "Barranquilla, Colombia"), sin exponer jamás dirección completa ni barrio.
 */
export function formatAtelierPublicLocation(
    city?: string | null,
    country?: string | null,
): string {
    const cleanCity = (city || '').trim() || 'Barranquilla';
    const cleanCountry = (country || '').trim() || 'Colombia';
    return `${cleanCity}, ${cleanCountry}`;
}

/**
 * Decisión D3: formatea el NIT únicamente cuando está configurado para su
 * inclusión condicional en documentos PDF A4. Devuelve null si está vacío.
 */
export function formatQuoteHeaderTaxId(taxId?: string | null): string | null {
    if (!taxId) return null;
    const cleaned = taxId.trim();
    if (!cleaned) return null;
    if (/^nit\b/i.test(cleaned)) {
        return cleaned;
    }
    return `NIT: ${cleaned}`;
}

/**
 * Formatea un número respetando explícitamente decimal_separator y
 * thousands_separator sin depender de variaciones de locale del navegador.
 */
export function formatAtelierNumber(
    amount: number,
    prefs?: Partial<NumberFormatPrefs> | null,
    decimals: number = 0,
): string {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const decSep: SettingSeparator = prefs?.decimal_separator === '.' ? '.' : ',';
    const thouSep: SettingSeparator =
        prefs?.thousands_separator === ',' && decSep !== ','
            ? ','
            : decSep === '.'
              ? ','
              : '.';

    const isNegative = safeAmount < 0;
    const absValue = Math.abs(safeAmount);
    const fixed = absValue.toFixed(Math.max(0, Math.min(4, decimals)));
    const [intPart, fracPart] = fixed.split('.');
    const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thouSep);
    const sign = isNegative ? '-' : '';

    if (decimals > 0 && fracPart !== undefined) {
        return `${sign}${groupedInt}${decSep}${fracPart}`;
    }
    return `${sign}${groupedInt}`;
}

/**
 * Formatea un valor monetario respetando SIEMPRE la moneda del documento
 * (currencyOverride) y los separadores configurados, sin reconvertir montos
 * históricos al cambiar la moneda base del atelier.
 */
export function formatAtelierCurrency(
    amount: number,
    currency: SettingCurrency | string = 'COP',
    prefs?: Partial<NumberFormatPrefs> | null,
    options?: { includeCode?: boolean },
): string {
    const normalizedCurrency: SettingCurrency = currency === 'USD' ? 'USD' : 'COP';
    const decimals = normalizedCurrency === 'USD' ? 2 : 0;
    const formatted = formatAtelierNumber(amount, prefs, decimals);
    const includeCode = options?.includeCode !== false;
    return includeCode ? `$${formatted} ${normalizedCurrency}` : `$${formatted}`;
}

/**
 * Formatea una fecha o timestamp ISO según el formato configurado (DD/MM/YYYY,
 * YYYY-MM-DD o MM/DD/YYYY) sobre el día calendario de America/Bogota.
 */
export function formatAtelierDate(
    isoString?: string | null,
    prefs?: Partial<DateFormatPrefs> | null,
): string {
    if (!isoString) return '—';
    const bogotaIso = extractBogotaIsoDate(isoString);
    if (!bogotaIso || !isValidIsoCalendarDate(bogotaIso)) {
        return isoString.slice(0, 10);
    }

    const [year, month, day] = bogotaIso.split('-');
    const format: SettingDateFormat = prefs?.date_format || 'DD/MM/YYYY';

    if (format === 'YYYY-MM-DD') {
        return `${year}-${month}-${day}`;
    }
    if (format === 'MM/DD/YYYY') {
        return `${month}/${day}/${year}`;
    }
    return `${day}/${month}/${year}`;
}

export function normalizeInstagramHandle(handle?: string | null): string {
    const cleaned = (handle || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
    if (!cleaned) return '@carrollkatherine';
    return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
}

export function buildInstagramUrl(handle?: string | null): string {
    const normalized = normalizeInstagramHandle(handle).replace(/^@/, '');
    const safeUser = normalized.replace(/[^a-zA-Z0-9._]/g, '') || 'carrollkatherine';
    return `https://www.instagram.com/${safeUser}/`;
}

export function buildLiveFormatPreview(settings: Pick<
    PublicAtelierSettings,
    'currency' | 'date_format' | 'decimal_separator' | 'thousands_separator' | 'city' | 'country'
>): {
    dateExample: string;
    amountExample: string;
    locationExample: string;
} {
    const sampleAmount = settings.currency === 'USD' ? 1250.5 : 1850000;
    return {
        dateExample: formatAtelierDate('2026-12-04', settings),
        amountExample: formatAtelierCurrency(sampleAmount, settings.currency, settings),
        locationExample: formatAtelierPublicLocation(settings.city, settings.country),
    };
}
