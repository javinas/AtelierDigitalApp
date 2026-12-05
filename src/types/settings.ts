// ==============================================================================
// ATELIER DIGITAL — TIPOS CANÓNICOS: CENTRO DE CONFIGURACIÓN (ETAPA 1B)
// Archivo: src/types/settings.ts
// ==============================================================================
// Esquema canónico conciliado de public.atelier_settings:
//   - 9 columnas existentes (conservadas intactas)
//   - 18 columnas nuevas atómicas (aditivas)
//   = 27 columnas totales
// Proyección pública (public.v_atelier_public_settings):
//   - Exactamente 16 columnas en lista positiva (sin SELECT *)
//   - Excluye estrictamente: id, address, tax_id (NIT), default_advance_pct,
//     default_tax_rate_pct, default_quote_validity_days, default_delivery_days,
//     default_quote_terms, default_payment_instructions, updated_at, updated_by.
// ==============================================================================

export type SettingLanguage = 'es' | 'en';
export type SettingCurrency = 'COP' | 'USD';
export type SettingDateFormat = 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';
export type SettingTimezone =
    | 'America/Bogota'
    | 'America/New_York'
    | 'America/Mexico_City'
    | 'Europe/Madrid'
    | 'UTC';
export type SettingSeparator = ',' | '.';

export const ALLOWED_SETTING_LANGUAGES: readonly SettingLanguage[] = ['es', 'en'];
export const ALLOWED_SETTING_CURRENCIES: readonly SettingCurrency[] = ['COP', 'USD'];
export const ALLOWED_SETTING_DATE_FORMATS: readonly SettingDateFormat[] = [
    'DD/MM/YYYY',
    'YYYY-MM-DD',
    'MM/DD/YYYY',
];
export const ALLOWED_SETTING_TIMEZONES: readonly SettingTimezone[] = [
    'America/Bogota',
    'America/New_York',
    'America/Mexico_City',
    'Europe/Madrid',
    'UTC',
];
export const ALLOWED_SETTING_SEPARATORS: readonly SettingSeparator[] = [',', '.'];

// Decisión D1: bucket dedicado para marca (PNG, JPG, WEBP <= 2 MB; prohibido SVG)
export const BRAND_ASSETS_BUCKET = 'brand-assets';
export const BRAND_LOGO_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const BRAND_LOGO_ALLOWED_MIME_TYPES = [
    'image/png',
    'image/jpeg',
    'image/webp',
] as const;
export const BRAND_LOGO_ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'] as const;
export const BRAND_LOGO_PATH_REGEX =
    /^(logo|editorial)\/[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$/i;

/**
 * Lista positiva exacta de las 16 columnas expuestas por public.v_atelier_public_settings.
 * Prohibido usar SELECT * o agregar campos privados/sensibles.
 */
export const PUBLIC_ATELIER_SETTINGS_COLUMNS = [
    'commercial_name',
    'logo_storage_path',
    'city',
    'country',
    'contact_email',
    'contact_phone',
    'whatsapp_number',
    'instagram_handle',
    'creative_director_name',
    'creative_director_title',
    'language',
    'currency',
    'date_format',
    'timezone',
    'decimal_separator',
    'thousands_separator',
] as const;

export const PUBLIC_ATELIER_SETTINGS_SELECT = PUBLIC_ATELIER_SETTINGS_COLUMNS.join(', ');

/**
 * Lista explícita de las 11 columnas estrictamente privadas/internas de public.atelier_settings.
 * Jamás deben proyectarse en la vista pública ni en el portal de clientas.
 */
export const PRIVATE_ATELIER_SETTINGS_COLUMNS = [
    'id',
    'address',
    'tax_id',
    'default_advance_pct',
    'default_tax_rate_pct',
    'default_quote_validity_days',
    'default_delivery_days',
    'default_quote_terms',
    'default_payment_instructions',
    'updated_at',
    'updated_by',
] as const;

export const ALL_ATELIER_SETTINGS_COLUMNS = [
    'id',
    ...PUBLIC_ATELIER_SETTINGS_COLUMNS,
    'address',
    'tax_id',
    'default_advance_pct',
    'default_tax_rate_pct',
    'default_quote_validity_days',
    'default_delivery_days',
    'default_quote_terms',
    'default_payment_instructions',
    'updated_at',
    'updated_by',
] as const;

export const LEGACY_ATELIER_SETTINGS_COLUMNS = [
    'id',
    'commercial_name',
    'contact_email',
    'contact_phone',
    'language',
    'currency',
    'date_format',
    'updated_at',
    'updated_by',
] as const;

export const NEW_STAGE1_ATELIER_SETTINGS_COLUMNS = [
    // Sección 1 — Identidad del Atelier (9 nuevas)
    'logo_storage_path',
    'address',
    'city',
    'country',
    'tax_id',
    'whatsapp_number',
    'instagram_handle',
    'creative_director_name',
    'creative_director_title',
    // Sección 2 — Preferencias Generales (3 nuevas)
    'timezone',
    'decimal_separator',
    'thousands_separator',
    // Sección 3 — Parámetros Comerciales (6 nuevas)
    'default_advance_pct',
    'default_tax_rate_pct',
    'default_quote_validity_days',
    'default_delivery_days',
    'default_quote_terms',
    'default_payment_instructions',
] as const;

/**
 * Proyección pública segura (16 columnas) accesible a landing (anon) y portal (client).
 * Decisión D2: expone exclusivamente city y country (nunca address).
 * Decisión D3: nunca incluye tax_id (NIT).
 */
export interface PublicAtelierSettings {
    commercial_name: string;
    logo_storage_path: string | null;
    city: string;
    country: string;
    contact_email: string;
    contact_phone: string;
    whatsapp_number: string;
    instagram_handle: string;
    creative_director_name: string;
    creative_director_title: string;
    language: SettingLanguage;
    currency: SettingCurrency;
    date_format: SettingDateFormat;
    timezone: SettingTimezone;
    decimal_separator: SettingSeparator;
    thousands_separator: SettingSeparator;
}

/**
 * Configuración completa del Atelier (27 columnas) accesible únicamente a admin y designer.
 */
export interface AtelierSettings extends PublicAtelierSettings {
    id: number;
    address: string;
    tax_id: string;
    default_advance_pct: number;
    default_tax_rate_pct: number;
    default_quote_validity_days: number;
    default_delivery_days: number;
    default_quote_terms: string;
    default_payment_instructions: string;
    updated_at?: string;
    updated_by?: string | null;
}

/**
 * Decisión D6: catálogo de referencia (solo lectura) de los métodos de pago
 * existentes actualmente en M07 (financial_movements_payment_method_check).
 */
export const REFERENCE_PAYMENT_METHODS: readonly {
    code: string;
    label: string;
    description: string;
}[] = [
    { code: 'transfer', label: 'Transferencia Bancaria', description: 'Transferencia directa o PSE' },
    { code: 'wompi', label: 'Wompi', description: 'Enlace o botón de pago registrado manualmente' },
    { code: 'bold', label: 'Bold', description: 'Datáfono o enlace de pago registrado manualmente' },
    { code: 'cash', label: 'Efectivo', description: 'Pago presencial en el atelier' },
    { code: 'card', label: 'Tarjeta', description: 'Débito o crédito presencial' },
    { code: 'other', label: 'Otro', description: 'Otro medio acordado con la clienta' },
];
