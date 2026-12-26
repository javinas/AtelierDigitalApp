// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE CONFIGURACIÓN GLOBAL (ETAPA 1B)
// Archivo: src/services/settingsService.ts
// ==============================================================================
// Gestiona:
// 1. Lectura pública segura vía public.v_atelier_public_settings (lista positiva
//    de 16 columnas, sin SELECT *, sin NIT ni dirección privada).
// 2. Lectura, validación y persistencia completa en public.atelier_settings
//    para roles 'admin' y 'designer' (protegida por RLS is_admin_or_designer()).
// Nota de aislamiento M09: este módulo no invoca la API de Storage de Supabase
// (el manejo de archivos de marca vive aislado en src/services/brandLogoService.ts).
// ==============================================================================

import { supabase } from '../supabase';
import {
    ALL_ATELIER_SETTINGS_COLUMNS,
    ALLOWED_QUOTE_DISPLAY_MODES,
    ALLOWED_SETTING_CURRENCIES,
    ALLOWED_SETTING_DATE_FORMATS,
    ALLOWED_SETTING_LANGUAGES,
    ALLOWED_SETTING_SEPARATORS,
    ALLOWED_SETTING_TIMEZONES,
    AtelierSettings,
    DEFAULT_PROJECT_NUMBER_PREFIX,
    DEFAULT_QUOTE_NUMBER_PREFIX,
    DeliveryChecklistTemplateItem,
    FULL_ATELIER_SETTINGS_COLUMNS,
    LEGACY_ATELIER_SETTINGS_COLUMNS,
    PublicAtelierSettings,
    PUBLIC_ATELIER_SETTINGS_COLUMNS,
    PUBLIC_ATELIER_SETTINGS_SELECT,
    QuoteDisplayMode,
    SettingCurrency,
    SettingDateFormat,
    SettingLanguage,
    SettingSeparator,
    SettingTimezone,
    STAGE2_ALL_ATELIER_SETTINGS_COLUMNS,
} from '../types/settings';
import { isSafeBrandStoragePath, normalizeInstagramHandle } from '../utils/atelierFormatters';
import {
    areChecklistTemplatesEqual,
    cloneDefaultDeliveryChecklistTemplate,
    isValidDocumentPrefix,
    normalizeDeliveryChecklistTemplate,
    resolveSafeDocumentPrefix,
    validateDeliveryChecklistTemplate,
} from '../utils/stage2bConfig';

export type {
    AtelierSettings,
    DeliveryChecklistTemplateItem,
    PublicAtelierSettings,
    QuoteDisplayMode,
    SettingCurrency,
    SettingDateFormat,
    SettingLanguage,
    SettingSeparator,
    SettingTimezone,
};

export const DEFAULT_QUOTE_WHATSAPP_TEMPLATE =
    'Hola {clienta}, te saludamos desde {atelier} ✨\n\n' +
    'Compartimos tu cotización formal *{cotizacion}* para *{prenda}*:\n' +
    '• Total: *{total}*\n' +
    '• Anticipo sugerido: *{anticipo}*\n' +
    '• Vigencia: {vigencia}\n\n' +
    'También puedes consultarla en tu Portal Privado: {portal_url}\n' +
    'Quedamos atentos para confirmar tu aprobación.';

export const DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE =
    'Cotización Formal {cotizacion} · {prenda} — {atelier}';

export const DEFAULT_QUOTE_TERMS_TEXT =
    '1. El inicio de patronaje y corte requiere la cancelación del anticipo acordado.\n' +
    '2. Incluye dos (2) sesiones de fitting y prueba de glasilla sobre clienta.\n' +
    '3. Saldo restante pagadero contra entrega final de la prenda terminada.\n' +
    '4. Propiedad intelectual y autoría del diseño exclusivo de Katherine Carroll.';

export const DEFAULT_PUBLIC_ATELIER_SETTINGS: PublicAtelierSettings = {
    commercial_name: 'Atelier de Autor · By Katherine Carroll',
    logo_storage_path: null,
    city: 'Barranquilla',
    country: 'Colombia',
    contact_email: 'notificaciones@bykatherinecarroll.com',
    contact_phone: '+573052430400',
    whatsapp_number: '',
    instagram_handle: '@carrollkatherine',
    creative_director_name: 'Katherine Carroll',
    creative_director_title: 'Directora Creativa · Diseñadora',
    language: 'es',
    currency: 'COP',
    date_format: 'DD/MM/YYYY',
    timezone: 'America/Bogota',
    decimal_separator: ',',
    thousands_separator: '.',
};

export const DEFAULT_ATELIER_SETTINGS: AtelierSettings = {
    id: 1,
    ...DEFAULT_PUBLIC_ATELIER_SETTINGS,
    address: '',
    tax_id: '',
    default_advance_pct: 50,
    default_tax_rate_pct: 0,
    default_quote_validity_days: 15,
    default_delivery_days: 30,
    default_quote_terms: DEFAULT_QUOTE_TERMS_TEXT,
    default_payment_instructions: '',
    quote_number_prefix: DEFAULT_QUOTE_NUMBER_PREFIX,
    project_number_prefix: DEFAULT_PROJECT_NUMBER_PREFIX,
    delivery_checklist_template: cloneDefaultDeliveryChecklistTemplate(),
    quote_whatsapp_enabled: true,
    quote_email_enabled: true,
    quote_whatsapp_template: DEFAULT_QUOTE_WHATSAPP_TEMPLATE,
    quote_email_subject_template: DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE,
    quote_display_mode_default: 'detailed',
};

export interface SettingsServiceOptions {
    dbClient?: any;
}

const SINGLE_LINE_CONTROL_REGEX = /[\r\n]/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toNumberOrDefault(value: unknown, fallback: number): number {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallback;
}

/**
 * Sanitiza un registro recibido para devolver EXCLUSIVAMENTE las 16 columnas
 * aprobadas de PublicAtelierSettings (descarta tax_id, address, datos bancarios,
 * porcentajes comerciales o metadatos de auditoría si vinieran en un origen).
 */
export function sanitizePublicAtelierSettings(
    raw: Record<string, unknown> | null | undefined,
): PublicAtelierSettings {
    if (!raw || typeof raw !== 'object') {
        return { ...DEFAULT_PUBLIC_ATELIER_SETTINGS };
    }

    const language = ALLOWED_SETTING_LANGUAGES.includes(raw.language as SettingLanguage)
        ? (raw.language as SettingLanguage)
        : DEFAULT_PUBLIC_ATELIER_SETTINGS.language;
    const currency = ALLOWED_SETTING_CURRENCIES.includes(raw.currency as SettingCurrency)
        ? (raw.currency as SettingCurrency)
        : DEFAULT_PUBLIC_ATELIER_SETTINGS.currency;
    const dateFormat = ALLOWED_SETTING_DATE_FORMATS.includes(raw.date_format as SettingDateFormat)
        ? (raw.date_format as SettingDateFormat)
        : DEFAULT_PUBLIC_ATELIER_SETTINGS.date_format;
    const timezone = ALLOWED_SETTING_TIMEZONES.includes(raw.timezone as SettingTimezone)
        ? (raw.timezone as SettingTimezone)
        : DEFAULT_PUBLIC_ATELIER_SETTINGS.timezone;

    const rawDecSep = ALLOWED_SETTING_SEPARATORS.includes(raw.decimal_separator as SettingSeparator)
        ? (raw.decimal_separator as SettingSeparator)
        : DEFAULT_PUBLIC_ATELIER_SETTINGS.decimal_separator;
    const rawThouSep = ALLOWED_SETTING_SEPARATORS.includes(raw.thousands_separator as SettingSeparator)
        ? (raw.thousands_separator as SettingSeparator)
        : DEFAULT_PUBLIC_ATELIER_SETTINGS.thousands_separator;
    const decimalSeparator = rawDecSep;
    const thousandsSeparator: SettingSeparator =
        rawThouSep !== decimalSeparator ? rawThouSep : decimalSeparator === ',' ? '.' : ',';

    const rawLogo =
        typeof raw.logo_storage_path === 'string' && isSafeBrandStoragePath(raw.logo_storage_path)
            ? raw.logo_storage_path.trim()
            : null;

    return {
        commercial_name:
            typeof raw.commercial_name === 'string' && raw.commercial_name.trim().length > 0
                ? raw.commercial_name.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.commercial_name,
        logo_storage_path: rawLogo,
        city:
            typeof raw.city === 'string' && raw.city.trim().length > 0
                ? raw.city.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.city,
        country:
            typeof raw.country === 'string' && raw.country.trim().length > 0
                ? raw.country.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.country,
        contact_email:
            typeof raw.contact_email === 'string'
                ? raw.contact_email.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.contact_email,
        contact_phone:
            typeof raw.contact_phone === 'string'
                ? raw.contact_phone.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.contact_phone,
        whatsapp_number:
            typeof raw.whatsapp_number === 'string'
                ? raw.whatsapp_number.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.whatsapp_number,
        instagram_handle:
            typeof raw.instagram_handle === 'string' && raw.instagram_handle.trim().length > 0
                ? raw.instagram_handle.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.instagram_handle,
        creative_director_name:
            typeof raw.creative_director_name === 'string' &&
                raw.creative_director_name.trim().length > 0
                ? raw.creative_director_name.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.creative_director_name,
        creative_director_title:
            typeof raw.creative_director_title === 'string'
                ? raw.creative_director_title.trim()
                : DEFAULT_PUBLIC_ATELIER_SETTINGS.creative_director_title,
        language,
        currency,
        date_format: dateFormat,
        timezone,
        decimal_separator: decimalSeparator,
        thousands_separator: thousandsSeparator,
    };
}

/**
 * Fusiona un registro parcial (incluso el esquema legado de 9 columnas previo a
 * aplicar la migración Etapa 1B) con los valores por defecto sin sobrescribir
 * ningún dato ya persistido.
 */
export function mergeAtelierSettingsWithDefaults(
    raw: Record<string, unknown> | null | undefined,
): AtelierSettings {
    if (!raw || typeof raw !== 'object') {
        return {
            ...DEFAULT_ATELIER_SETTINGS,
            delivery_checklist_template: cloneDefaultDeliveryChecklistTemplate(),
        };
    }
    const pub = sanitizePublicAtelierSettings(raw);
    return {
        id: 1,
        ...pub,
        address: typeof raw.address === 'string' ? raw.address : DEFAULT_ATELIER_SETTINGS.address,
        tax_id: typeof raw.tax_id === 'string' ? raw.tax_id : DEFAULT_ATELIER_SETTINGS.tax_id,
        default_advance_pct: toNumberOrDefault(
            raw.default_advance_pct,
            DEFAULT_ATELIER_SETTINGS.default_advance_pct,
        ),
        default_tax_rate_pct: toNumberOrDefault(
            raw.default_tax_rate_pct,
            DEFAULT_ATELIER_SETTINGS.default_tax_rate_pct,
        ),
        default_quote_validity_days: Math.round(
            toNumberOrDefault(
                raw.default_quote_validity_days,
                DEFAULT_ATELIER_SETTINGS.default_quote_validity_days,
            ),
        ),
        default_delivery_days: Math.round(
            toNumberOrDefault(
                raw.default_delivery_days,
                DEFAULT_ATELIER_SETTINGS.default_delivery_days,
            ),
        ),
        default_quote_terms:
            typeof raw.default_quote_terms === 'string'
                ? raw.default_quote_terms
                : DEFAULT_ATELIER_SETTINGS.default_quote_terms,
        default_payment_instructions:
            typeof raw.default_payment_instructions === 'string'
                ? raw.default_payment_instructions
                : DEFAULT_ATELIER_SETTINGS.default_payment_instructions,
        quote_number_prefix: resolveSafeDocumentPrefix(
            typeof raw.quote_number_prefix === 'string' ? raw.quote_number_prefix : null,
            DEFAULT_QUOTE_NUMBER_PREFIX,
        ),
        project_number_prefix: resolveSafeDocumentPrefix(
            typeof raw.project_number_prefix === 'string' ? raw.project_number_prefix : null,
            DEFAULT_PROJECT_NUMBER_PREFIX,
        ),
        delivery_checklist_template: normalizeDeliveryChecklistTemplate(
            raw.delivery_checklist_template,
        ),
        quote_whatsapp_enabled:
            typeof raw.quote_whatsapp_enabled === 'boolean'
                ? raw.quote_whatsapp_enabled
                : true,
        quote_email_enabled:
            typeof raw.quote_email_enabled === 'boolean'
                ? raw.quote_email_enabled
                : true,
        quote_whatsapp_template:
            typeof raw.quote_whatsapp_template === 'string' && raw.quote_whatsapp_template.trim()
                ? raw.quote_whatsapp_template
                : DEFAULT_QUOTE_WHATSAPP_TEMPLATE,
        quote_email_subject_template:
            typeof raw.quote_email_subject_template === 'string' &&
                raw.quote_email_subject_template.trim()
                ? raw.quote_email_subject_template
                : DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE,
        quote_display_mode_default: ALLOWED_QUOTE_DISPLAY_MODES.includes(
            raw.quote_display_mode_default as QuoteDisplayMode,
        )
            ? (raw.quote_display_mode_default as QuoteDisplayMode)
            : 'detailed',
        updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
        updated_by:
            typeof raw.updated_by === 'string' || raw.updated_by === null
                ? (raw.updated_by as string | null)
                : undefined,
    };
}

/**
 * Extrae estrictamente la proyección pública (16 columnas) desde un objeto
 * completo de AtelierSettings.
 */
export function projectPublicAtelierSettings(settings: AtelierSettings): PublicAtelierSettings {
    const projected: Record<string, unknown> = {};
    for (const key of PUBLIC_ATELIER_SETTINGS_COLUMNS) {
        projected[key] = settings[key];
    }
    return sanitizePublicAtelierSettings(projected);
}

/**
 * Consulta la vista pública segura public.v_atelier_public_settings usando una
 * lista positiva explícita de 16 columnas (sin SELECT *).
 * Accesible para anon (landing) y client (portal M09).
 */
export async function fetchPublicAtelierSettings(
    options?: SettingsServiceOptions,
): Promise<{
    data: PublicAtelierSettings;
    error: string | null;
    isDefault: boolean;
}> {
    const client = options?.dbClient || supabase;
    try {
        const { data, error } = await client
            .from('v_atelier_public_settings')
            .select(PUBLIC_ATELIER_SETTINGS_SELECT)
            .limit(1)
            .maybeSingle();

        if (error) {
            return {
                data: { ...DEFAULT_PUBLIC_ATELIER_SETTINGS },
                error: error.message,
                isDefault: true,
            };
        }

        if (!data) {
            return {
                data: { ...DEFAULT_PUBLIC_ATELIER_SETTINGS },
                error: null,
                isDefault: true,
            };
        }

        return {
            data: sanitizePublicAtelierSettings(data as Record<string, unknown>),
            error: null,
            isDefault: false,
        };
    } catch (err: any) {
        return {
            data: { ...DEFAULT_PUBLIC_ATELIER_SETTINGS },
            error: err?.message || 'Error consultando la identidad pública del atelier.',
            isDefault: true,
        };
    }
}

/**
 * Consulta la configuración completa del atelier desde public.atelier_settings
 * (protegida por RLS public.is_admin_or_designer()).
 * Incluye fallback seguro a las 9 columnas legadas si la migración aditiva de
 * Etapa 1B aún no ha sido aplicada en la base de datos remota.
 */
export async function fetchAtelierSettings(
    options?: SettingsServiceOptions,
): Promise<{
    data: AtelierSettings;
    error: string | null;
    isDefault: boolean;
    schemaPendingMigration?: boolean;
}> {
    const client = options?.dbClient || supabase;
    try {
        const fullSelect = FULL_ATELIER_SETTINGS_COLUMNS.join(', ');
        const { data, error } = await client
            .from('atelier_settings')
            .select(fullSelect)
            .eq('id', 1)
            .maybeSingle();

        if (error) {
            // Degradación escalonada segura: 34 cols -> 30 cols (Etapa 2B) -> 27 cols (Etapa 1B) -> 9 cols (legadas).
            const isMissingColumn =
                error.code === '42703' ||
                error.code === 'PGRST204' ||
                /column .* does not exist/i.test(error.message || '');

            if (isMissingColumn) {
                const stage2Res = await client
                    .from('atelier_settings')
                    .select(STAGE2_ALL_ATELIER_SETTINGS_COLUMNS.join(', '))
                    .eq('id', 1)
                    .maybeSingle();

                if (!stage2Res.error && stage2Res.data) {
                    return {
                        data: mergeAtelierSettingsWithDefaults(
                            stage2Res.data as Record<string, unknown>,
                        ),
                        error: null,
                        isDefault: false,
                        schemaPendingMigration: true,
                    };
                }

                const stage1Res = await client
                    .from('atelier_settings')
                    .select(ALL_ATELIER_SETTINGS_COLUMNS.join(', '))
                    .eq('id', 1)
                    .maybeSingle();

                if (!stage1Res.error && stage1Res.data) {
                    return {
                        data: mergeAtelierSettingsWithDefaults(
                            stage1Res.data as Record<string, unknown>,
                        ),
                        error: null,
                        isDefault: false,
                        schemaPendingMigration: true,
                    };
                }

                const legacyRes = await client
                    .from('atelier_settings')
                    .select(LEGACY_ATELIER_SETTINGS_COLUMNS.join(', '))
                    .eq('id', 1)
                    .maybeSingle();

                if (!legacyRes.error && legacyRes.data) {
                    return {
                        data: mergeAtelierSettingsWithDefaults(
                            legacyRes.data as Record<string, unknown>,
                        ),
                        error: null,
                        isDefault: false,
                        schemaPendingMigration: true,
                    };
                }
            }

            console.warn('[SettingsService] No se pudo leer atelier_settings:', error.message);
            return {
                data: {
                    ...DEFAULT_ATELIER_SETTINGS,
                    delivery_checklist_template: cloneDefaultDeliveryChecklistTemplate(),
                },
                error: error.message,
                isDefault: true,
            };
        }

        if (!data) {
            return {
                data: {
                    ...DEFAULT_ATELIER_SETTINGS,
                    delivery_checklist_template: cloneDefaultDeliveryChecklistTemplate(),
                },
                error: null,
                isDefault: true,
            };
        }

        return {
            data: mergeAtelierSettingsWithDefaults(data as Record<string, unknown>),
            error: null,
            isDefault: false,
            schemaPendingMigration: false,
        };
    } catch (err: any) {
        console.error('[SettingsService] Error inesperado en fetchAtelierSettings:', err);
        return {
            data: {
                ...DEFAULT_ATELIER_SETTINGS,
                delivery_checklist_template: cloneDefaultDeliveryChecklistTemplate(),
            },
            error: err?.message || 'Error de conexión consultando la configuración.',
            isDefault: true,
        };
    }
}

export interface SettingsValidationResult {
    isValid: boolean;
    errors: Record<string, string>;
}

/**
 * Valida estrictamente todos los campos del Centro de Configuración antes de
 * enviar una escritura a Supabase.
 */
export function validateSettings(settings: Partial<AtelierSettings>): SettingsValidationResult {
    const errors: Record<string, string> = {};

    // Sección 1: Identidad
    const commercialName = (settings.commercial_name || '').trim();
    if (!commercialName) {
        errors.commercial_name = 'El nombre comercial es obligatorio.';
    } else if (commercialName.length < 3) {
        errors.commercial_name = 'El nombre comercial debe tener al menos 3 caracteres.';
    } else if (SINGLE_LINE_CONTROL_REGEX.test(commercialName)) {
        errors.commercial_name = 'El nombre comercial no puede contener saltos de línea.';
    }

    const contactEmail = (settings.contact_email || '').trim();
    if (!contactEmail) {
        errors.contact_email = 'El correo de contacto es obligatorio.';
    } else if (!EMAIL_REGEX.test(contactEmail)) {
        errors.contact_email = 'Ingrese un correo electrónico válido.';
    }

    const contactPhone = (settings.contact_phone || '').trim();
    if (!contactPhone) {
        errors.contact_phone = 'El teléfono de contacto es obligatorio.';
    } else if (contactPhone.length < 7) {
        errors.contact_phone = 'Ingrese un número de teléfono válido (mínimo 7 caracteres).';
    }

    const city = (settings.city ?? DEFAULT_ATELIER_SETTINGS.city).trim();
    if (city.length < 2 || city.length > 100 || SINGLE_LINE_CONTROL_REGEX.test(city)) {
        errors.city = 'Ingresa una ciudad válida (2 a 100 caracteres).';
    }

    const country = (settings.country ?? DEFAULT_ATELIER_SETTINGS.country).trim();
    if (country.length < 2 || country.length > 100 || SINGLE_LINE_CONTROL_REGEX.test(country)) {
        errors.country = 'Ingresa un país válido (2 a 100 caracteres).';
    }

    const address = (settings.address ?? '').trim();
    if (address.length > 300) {
        errors.address = 'La dirección interna no puede superar los 300 caracteres.';
    }

    const taxId = (settings.tax_id ?? '').trim();
    if (taxId.length > 60 || SINGLE_LINE_CONTROL_REGEX.test(taxId)) {
        errors.tax_id = 'El NIT no puede superar 60 caracteres ni contener saltos de línea.';
    }

    const whatsapp = (settings.whatsapp_number ?? '').trim();
    if (whatsapp && (whatsapp.length < 7 || whatsapp.length > 30 || SINGLE_LINE_CONTROL_REGEX.test(whatsapp))) {
        errors.whatsapp_number = 'Ingresa un número de WhatsApp válido (7 a 30 caracteres).';
    }

    const instagram = (settings.instagram_handle ?? '').trim();
    if (instagram.length > 80 || SINGLE_LINE_CONTROL_REGEX.test(instagram)) {
        errors.instagram_handle = 'Ingresa un usuario de Instagram válido.';
    }

    const directorName = (
        settings.creative_director_name ?? DEFAULT_ATELIER_SETTINGS.creative_director_name
    ).trim();
    if (directorName.length < 2 || directorName.length > 120 || SINGLE_LINE_CONTROL_REGEX.test(directorName)) {
        errors.creative_director_name = 'Ingresa el nombre de la directora creativa (2 a 120 caracteres).';
    }

    const directorTitle = (
        settings.creative_director_title ?? DEFAULT_ATELIER_SETTINGS.creative_director_title
    ).trim();
    if (directorTitle.length > 120 || SINGLE_LINE_CONTROL_REGEX.test(directorTitle)) {
        errors.creative_director_title = 'El cargo editorial no puede superar 120 caracteres.';
    }

    if (
        settings.logo_storage_path !== undefined &&
        settings.logo_storage_path !== null &&
        settings.logo_storage_path.trim() !== '' &&
        !isSafeBrandStoragePath(settings.logo_storage_path)
    ) {
        errors.logo_storage_path =
            'Ruta de logotipo no válida. Solo se permiten recursos PNG, JPG o WEBP en brand-assets.';
    }

    // Sección 2: Preferencias generales
    if (settings.language && !ALLOWED_SETTING_LANGUAGES.includes(settings.language)) {
        errors.language = 'Idioma no válido. Debe ser español o inglés.';
    }
    if (settings.currency && !ALLOWED_SETTING_CURRENCIES.includes(settings.currency)) {
        errors.currency = 'Moneda no válida. Debe ser COP o USD.';
    }
    if (settings.date_format && !ALLOWED_SETTING_DATE_FORMATS.includes(settings.date_format)) {
        errors.date_format = 'Formato de fecha no válido.';
    }
    if (settings.timezone && !ALLOWED_SETTING_TIMEZONES.includes(settings.timezone)) {
        errors.timezone = 'Zona horaria no soportada.';
    }

    const decSep = settings.decimal_separator ?? DEFAULT_ATELIER_SETTINGS.decimal_separator;
    const thouSep = settings.thousands_separator ?? DEFAULT_ATELIER_SETTINGS.thousands_separator;
    if (!ALLOWED_SETTING_SEPARATORS.includes(decSep)) {
        errors.decimal_separator = 'El separador decimal debe ser coma (,) o punto (.).';
    }
    if (!ALLOWED_SETTING_SEPARATORS.includes(thouSep)) {
        errors.thousands_separator = 'El separador de miles debe ser punto (.) o coma (,).';
    }
    if (decSep === thouSep) {
        errors.thousands_separator =
            'El separador de miles y el separador decimal deben ser distintos.';
    }

    // Sección 3: Parámetros comerciales
    const advPct = toNumberOrDefault(
        settings.default_advance_pct,
        DEFAULT_ATELIER_SETTINGS.default_advance_pct,
    );
    if (!Number.isFinite(advPct) || advPct < 0 || advPct > 100) {
        errors.default_advance_pct = 'El porcentaje de anticipo debe estar entre 0 y 100.';
    }

    const taxPct = toNumberOrDefault(
        settings.default_tax_rate_pct,
        DEFAULT_ATELIER_SETTINGS.default_tax_rate_pct,
    );
    if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 100) {
        errors.default_tax_rate_pct = 'El porcentaje de impuesto debe estar entre 0 y 100.';
    }

    const validityDays = toNumberOrDefault(
        settings.default_quote_validity_days,
        DEFAULT_ATELIER_SETTINGS.default_quote_validity_days,
    );
    if (!Number.isInteger(validityDays) || validityDays < 1 || validityDays > 365) {
        errors.default_quote_validity_days =
            'Los días de validez deben ser un número entero entre 1 y 365.';
    }

    const deliveryDays = toNumberOrDefault(
        settings.default_delivery_days,
        DEFAULT_ATELIER_SETTINGS.default_delivery_days,
    );
    if (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 365) {
        errors.default_delivery_days =
            'El plazo de entrega debe ser un número entero entre 1 y 365 días.';
    }

    if ((settings.default_quote_terms ?? '').length > 4000) {
        errors.default_quote_terms =
            'Los términos y condiciones no pueden superar los 4000 caracteres.';
    }

    if ((settings.default_payment_instructions ?? '').length > 2000) {
        errors.default_payment_instructions =
            'Las instrucciones de pago no pueden superar los 2000 caracteres.';
    }

    // Etapa 2B (C2): prefijos de numeración COT / PRJ (2-10 alfanuméricos mayúscula)
    const quotePrefix = settings.quote_number_prefix ?? DEFAULT_QUOTE_NUMBER_PREFIX;
    if (!isValidDocumentPrefix(quotePrefix)) {
        errors.quote_number_prefix =
            'El prefijo de cotizaciones debe tener entre 2 y 10 letras/números en mayúscula (sin espacios ni símbolos).';
    }

    const projectPrefix = settings.project_number_prefix ?? DEFAULT_PROJECT_NUMBER_PREFIX;
    if (!isValidDocumentPrefix(projectPrefix)) {
        errors.project_number_prefix =
            'El prefijo de proyectos debe tener entre 2 y 10 letras/números en mayúscula (sin espacios ni símbolos).';
    }

    // Etapa 2B (C3): plantilla configurable del checklist de entrega M06 (1..15 ítems)
    if (settings.delivery_checklist_template !== undefined) {
        const checklistCheck = validateDeliveryChecklistTemplate(
            settings.delivery_checklist_template,
        );
        if (!checklistCheck.isValid && checklistCheck.error) {
            errors.delivery_checklist_template = checklistCheck.error;
        }
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

/**
 * Compara dos estados de configuración sobre los campos editables (Etapa 1 + 2B)
 * para detectar cambios sin guardar de forma determinista (excluye id/updated_at/updated_by).
 */
export function hasAtelierSettingsChanges(
    draft: AtelierSettings,
    baseline: AtelierSettings,
): boolean {
    const normStr = (v?: string | null) => (v ?? '').trim();
    const normNum = (v: unknown) => Math.round(Number(v || 0) * 100) / 100;

    return (
        normStr(draft.commercial_name) !== normStr(baseline.commercial_name) ||
        (draft.logo_storage_path || null) !== (baseline.logo_storage_path || null) ||
        normStr(draft.address) !== normStr(baseline.address) ||
        normStr(draft.city) !== normStr(baseline.city) ||
        normStr(draft.country) !== normStr(baseline.country) ||
        normStr(draft.tax_id) !== normStr(baseline.tax_id) ||
        normStr(draft.contact_email).toLowerCase() !== normStr(baseline.contact_email).toLowerCase() ||
        normStr(draft.contact_phone) !== normStr(baseline.contact_phone) ||
        normStr(draft.whatsapp_number) !== normStr(baseline.whatsapp_number) ||
        normStr(draft.instagram_handle) !== normStr(baseline.instagram_handle) ||
        normStr(draft.creative_director_name) !== normStr(baseline.creative_director_name) ||
        normStr(draft.creative_director_title) !== normStr(baseline.creative_director_title) ||
        draft.language !== baseline.language ||
        draft.currency !== baseline.currency ||
        draft.date_format !== baseline.date_format ||
        draft.timezone !== baseline.timezone ||
        draft.decimal_separator !== baseline.decimal_separator ||
        draft.thousands_separator !== baseline.thousands_separator ||
        normNum(draft.default_advance_pct) !== normNum(baseline.default_advance_pct) ||
        normNum(draft.default_tax_rate_pct) !== normNum(baseline.default_tax_rate_pct) ||
        Math.round(Number(draft.default_quote_validity_days || 0)) !==
        Math.round(Number(baseline.default_quote_validity_days || 0)) ||
        Math.round(Number(draft.default_delivery_days || 0)) !==
        Math.round(Number(baseline.default_delivery_days || 0)) ||
        (draft.default_quote_terms ?? '') !== (baseline.default_quote_terms ?? '') ||
        normStr(draft.default_payment_instructions) !==
        normStr(baseline.default_payment_instructions) ||
        normStr(draft.quote_number_prefix).toUpperCase() !==
        normStr(baseline.quote_number_prefix).toUpperCase() ||
        normStr(draft.project_number_prefix).toUpperCase() !==
        normStr(baseline.project_number_prefix).toUpperCase() ||
        !areChecklistTemplatesEqual(
            draft.delivery_checklist_template,
            baseline.delivery_checklist_template,
        ) ||
        (draft.quote_whatsapp_enabled ?? true) !== (baseline.quote_whatsapp_enabled ?? true) ||
        (draft.quote_email_enabled ?? true) !== (baseline.quote_email_enabled ?? true) ||
        (draft.quote_whatsapp_template ?? DEFAULT_QUOTE_WHATSAPP_TEMPLATE) !==
        (baseline.quote_whatsapp_template ?? DEFAULT_QUOTE_WHATSAPP_TEMPLATE) ||
        normStr(draft.quote_email_subject_template ?? DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE) !==
        normStr(baseline.quote_email_subject_template ?? DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE) ||
        (draft.quote_display_mode_default ?? 'detailed') !==
        (baseline.quote_display_mode_default ?? 'detailed')
    );
}

/**
 * Guarda los cambios de configuración en public.atelier_settings (fila singleton id=1).
 * Verifica sesión activa + rol autorizado ('admin' o 'designer') antes de invocar
 * Supabase, donde RLS (public.is_admin_or_designer()) refuerza la autorización.
 */
export async function saveAtelierSettings(
    newSettings: AtelierSettings,
    _callerUserId?: string,
    options?: SettingsServiceOptions,
): Promise<{ success: boolean; data?: AtelierSettings; error: string | null }> {
    const validation = validateSettings(newSettings);
    if (!validation.isValid) {
        const firstError = Object.values(validation.errors)[0];
        return { success: false, error: firstError };
    }

    const client = options?.dbClient || supabase;

    try {
        const { data: authData, error: authError } = await client.auth.getUser();
        if (authError || !authData?.user) {
            return {
                success: false,
                error: 'Sesión no válida o expirada. Por favor vuelve a iniciar sesión.',
            };
        }

        const authenticatedUserId = authData.user.id;

        // Verificación defensiva de rol en perfil (complementa la política RLS is_admin_or_designer())
        const { data: profileRow, error: profileErr } = await client
            .from('profiles')
            .select('role')
            .eq('id', authenticatedUserId)
            .maybeSingle();

        if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
            return {
                success: false,
                error: 'Acceso denegado: solo administración o la diseñadora pueden modificar la configuración del atelier.',
            };
        }

        const payload = {
            id: 1,
            commercial_name: newSettings.commercial_name.trim(),
            logo_storage_path:
                newSettings.logo_storage_path && newSettings.logo_storage_path.trim()
                    ? newSettings.logo_storage_path.trim()
                    : null,
            address: (newSettings.address || '').trim(),
            city: newSettings.city.trim(),
            country: newSettings.country.trim(),
            tax_id: (newSettings.tax_id || '').trim(),
            contact_email: newSettings.contact_email.trim().toLowerCase(),
            contact_phone: newSettings.contact_phone.trim(),
            whatsapp_number: (newSettings.whatsapp_number || '').trim(),
            instagram_handle: (newSettings.instagram_handle || '').trim()
                ? normalizeInstagramHandle(newSettings.instagram_handle)
                : '',
            creative_director_name: newSettings.creative_director_name.trim(),
            creative_director_title: (newSettings.creative_director_title || '').trim(),
            language: newSettings.language,
            currency: newSettings.currency,
            date_format: newSettings.date_format,
            timezone: newSettings.timezone,
            decimal_separator: newSettings.decimal_separator,
            thousands_separator: newSettings.thousands_separator,
            default_advance_pct: Math.round(Number(newSettings.default_advance_pct) * 100) / 100,
            default_tax_rate_pct: Math.round(Number(newSettings.default_tax_rate_pct) * 100) / 100,
            default_quote_validity_days: Math.round(Number(newSettings.default_quote_validity_days)),
            default_delivery_days: Math.round(Number(newSettings.default_delivery_days)),
            default_quote_terms: newSettings.default_quote_terms || '',
            default_payment_instructions: (newSettings.default_payment_instructions || '').trim(),
            quote_number_prefix: resolveSafeDocumentPrefix(
                newSettings.quote_number_prefix,
                DEFAULT_QUOTE_NUMBER_PREFIX,
            ),
            project_number_prefix: resolveSafeDocumentPrefix(
                newSettings.project_number_prefix,
                DEFAULT_PROJECT_NUMBER_PREFIX,
            ),
            delivery_checklist_template: normalizeDeliveryChecklistTemplate(
                newSettings.delivery_checklist_template,
            ),
            quote_whatsapp_enabled: newSettings.quote_whatsapp_enabled ?? true,
            quote_email_enabled: newSettings.quote_email_enabled ?? true,
            quote_whatsapp_template:
                (newSettings.quote_whatsapp_template || '').trim() ||
                DEFAULT_QUOTE_WHATSAPP_TEMPLATE,
            quote_email_subject_template:
                (newSettings.quote_email_subject_template || '').trim() ||
                DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE,
            quote_display_mode_default: ALLOWED_QUOTE_DISPLAY_MODES.includes(
                newSettings.quote_display_mode_default as QuoteDisplayMode,
            )
                ? (newSettings.quote_display_mode_default as QuoteDisplayMode)
                : 'detailed',
            updated_at: new Date().toISOString(),
            updated_by: authenticatedUserId,
        };

        const { data, error } = await client
            .from('atelier_settings')
            .upsert(payload, { onConflict: 'id' })
            .select(FULL_ATELIER_SETTINGS_COLUMNS.join(', '))
            .single();

        if (error) {
            const isMissingStage2Col =
                error.code === '42703' ||
                error.code === 'PGRST204' ||
                /quote_number_prefix|project_number_prefix|delivery_checklist_template/i.test(
                    error.message || '',
                );
            if (isMissingStage2Col) {
                return {
                    success: false,
                    error: 'La migración SQL de Etapa 2B (prefijos y checklist M06) aún no está aplicada en el servidor.',
                };
            }
            console.error('[SettingsService] Error guardando atelier_settings:', error.message);
            return {
                success: false,
                error: `No se pudo guardar la configuración: ${error.message}`,
            };
        }

        return {
            success: true,
            data: mergeAtelierSettingsWithDefaults(data as Record<string, unknown>),
            error: null,
        };
    } catch (err: any) {
        console.error('[SettingsService] Error inesperado guardando configuración:', err);
        return {
            success: false,
            error: err?.message || 'Error inesperado al conectar con el servidor.',
        };
    }
}
