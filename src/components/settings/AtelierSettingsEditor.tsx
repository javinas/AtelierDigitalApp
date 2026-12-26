// ==============================================================================
// ATELIER DIGITAL — COMPONENTE REUTILIZABLE: EDITOR DE CONFIGURACIÓN INSTITUCIONAL
// Archivo: src/components/settings/AtelierSettingsEditor.tsx
// ==============================================================================
// Usado tanto por Katherine en app/(designer)/settings.tsx como por el
// administrador en app/(admin)/settings.tsx (Decisión D4).
// Cubre las 3 secciones institucionales aprobadas:
//   1. Identidad del Atelier (incl. carga segura de logo D1, dirección privada D2, NIT D3)
//   2. Preferencias Generales (país, zona horaria, moneda, fecha, separadores)
//   3. Parámetros Comerciales (anticipo, impuesto sin asumir 19%, validez, entrega,
//      términos, instrucciones de pago + referencia de métodos existentes D6)
// ==============================================================================

import React, { useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { FormButton } from '../FormButton';
import { FormInput } from '../FormInput';
import {
    ALLOWED_SETTING_CURRENCIES,
    ALLOWED_SETTING_DATE_FORMATS,
    ALLOWED_SETTING_LANGUAGES,
    ALLOWED_SETTING_TIMEZONES,
    AtelierSettings,
    DEFAULT_PROJECT_NUMBER_PREFIX,
    DEFAULT_QUOTE_NUMBER_PREFIX,
    DELIVERY_CHECKLIST_MAX_ITEMS,
    REFERENCE_PAYMENT_METHODS,
    SettingCurrency,
    SettingDateFormat,
    SettingLanguage,
    SettingSeparator,
    SettingTimezone,
} from '../../types/settings';
import {
    DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE,
    DEFAULT_QUOTE_WHATSAPP_TEMPLATE,
    validateSettings,
} from '../../services/settingsService';
import { uploadBrandLogo, validateBrandLogoFile } from '../../services/brandLogoService';
import {
    buildLiveFormatPreview,
    resolveBrandAssetPublicUrl,
} from '../../utils/atelierFormatters';
import {
    addChecklistTemplateItem,
    formatDocumentNumberPreview,
    moveChecklistTemplateItem,
    normalizeDocumentPrefixInput,
    removeChecklistTemplateItem,
    renameChecklistTemplateItem,
    toggleChecklistTemplateItemActive,
} from '../../utils/stage2bConfig';

const FALLBACK_LOGO = require('../../../assets/logo_transparent.png');

export type SettingsSectionTab = 'identity' | 'preferences' | 'commercial';

export interface AtelierSettingsEditorProps {
    settings: AtelierSettings;
    onChange: (updater: (prev: AtelierSettings) => AtelierSettings) => void;
    onSave: () => Promise<void>;
    isSaving: boolean;
    activeSection?: SettingsSectionTab | 'all';
    fieldErrors?: Record<string, string>;
    onClearFieldError?: (field: string) => void;
    onLogoUploadedMessage?: (message: string | null, isError?: boolean) => void;
    onOpenCommunications?: () => void;
    /** Ruta actualmente persistida en BD (nunca se elimina antes de confirmar el guardado). */
    persistedLogoPath?: string | null;
    /** Ruta temporal recién subida en esta sesión aún sin confirmar en BD. */
    pendingUploadedLogoPath?: string | null;
    onPendingUploadedLogoChange?: (path: string | null) => void;
    hasUnsavedChanges?: boolean;
    onDiscard?: () => void;
}

const TIMEZONE_LABELS: Record<SettingTimezone, string> = {
    'America/Bogota': 'Colombia (America/Bogota · UTC-5)',
    'America/New_York': 'Este EE. UU. (America/New_York)',
    'America/Mexico_City': 'Ciudad de México (America/Mexico_City)',
    'Europe/Madrid': 'España (Europe/Madrid)',
    UTC: 'UTC (Estándar)',
};

const DATE_FORMAT_LABELS: Record<SettingDateFormat, string> = {
    'DD/MM/YYYY': 'DD/MM/AAAA (04/12/2026)',
    'YYYY-MM-DD': 'AAAA-MM-DD (2026-12-04)',
    'MM/DD/YYYY': 'MM/DD/AAAA (12/04/2026)',
};

export const AtelierSettingsEditor: React.FC<AtelierSettingsEditorProps> = ({
    settings,
    onChange,
    onSave,
    isSaving,
    activeSection = 'all',
    fieldErrors = {},
    onClearFieldError,
    onLogoUploadedMessage,
    onOpenCommunications,
    persistedLogoPath = null,
    pendingUploadedLogoPath = null,
    onPendingUploadedLogoChange,
    hasUnsavedChanges = false,
    onDiscard,
}) => {
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
    const [numericDrafts, setNumericDrafts] = useState<
        Partial<
            Record<
                | 'default_advance_pct'
                | 'default_tax_rate_pct'
                | 'default_quote_validity_days'
                | 'default_delivery_days',
                string
            >
        >
    >({});
    const [localLogoFeedback, setLocalLogoFeedback] = useState<{
        text: string;
        isError: boolean;
    } | null>(null);
    const [newChecklistLabel, setNewChecklistLabel] = useState('');
    const [checklistActionError, setChecklistActionError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const preview = useMemo(() => buildLiveFormatPreview(settings), [settings]);
    const sortedChecklistItems = useMemo(
        () =>
            [...(settings.delivery_checklist_template ?? [])].sort(
                (a, b) => a.sort_order - b.sort_order,
            ),
        [settings.delivery_checklist_template],
    );
    const activeChecklistCount = useMemo(
        () => sortedChecklistItems.filter((item) => item.active).length,
        [sortedChecklistItems],
    );
    const quoteNumberPreview = useMemo(
        () =>
            formatDocumentNumberPreview(
                settings.quote_number_prefix,
                DEFAULT_QUOTE_NUMBER_PREFIX,
            ),
        [settings.quote_number_prefix],
    );
    const projectNumberPreview = useMemo(
        () =>
            formatDocumentNumberPreview(
                settings.project_number_prefix,
                DEFAULT_PROJECT_NUMBER_PREFIX,
            ),
        [settings.project_number_prefix],
    );
    const resolvedLogoUrl = useMemo(
        () => resolveBrandAssetPublicUrl(settings.logo_storage_path),
        [settings.logo_storage_path],
    );
    const effectiveLogoUrl =
        resolvedLogoUrl && resolvedLogoUrl !== failedLogoUrl ? resolvedLogoUrl : null;

    const updateField = <K extends keyof AtelierSettings>(key: K, value: AtelierSettings[K]) => {
        onChange((prev) => ({ ...prev, [key]: value }));
        if (fieldErrors[String(key)] && onClearFieldError) {
            onClearFieldError(String(key));
        }
    };

    const handleDecimalInput = (
        field: 'default_advance_pct' | 'default_tax_rate_pct',
        raw: string,
    ) => {
        const normalized = raw.replace(',', '.').replace(/[^0-9.]/g, '');
        const parts = normalized.split('.');
        const sanitized =
            parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
        setNumericDrafts((prev) => ({ ...prev, [field]: sanitized }));
        if (sanitized === '' || sanitized === '.') {
            updateField(field, 0);
            return;
        }
        const parsed = Number(sanitized);
        if (Number.isFinite(parsed)) {
            updateField(field, parsed);
        }
    };

    const handleIntegerInput = (
        field: 'default_quote_validity_days' | 'default_delivery_days',
        raw: string,
    ) => {
        const cleaned = raw.replace(/[^0-9]/g, '');
        setNumericDrafts((prev) => ({ ...prev, [field]: cleaned }));
        if (cleaned === '') {
            updateField(field, 0);
            return;
        }
        const parsed = parseInt(cleaned, 10);
        if (Number.isFinite(parsed)) {
            updateField(field, parsed);
        }
    };

    const handleWebLogoFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        setLocalLogoFeedback(null);
        const preCheck = validateBrandLogoFile({
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
        });

        if (!preCheck.valid) {
            const errMsg = preCheck.error || 'Archivo de logotipo no válido.';
            setLocalLogoFeedback({ text: errMsg, isError: true });
            onLogoUploadedMessage?.(errMsg, true);
            return;
        }

        // Seguridad transaccional: solo sustituir en Storage una carga temporal previa sin guardar;
        // NUNCA borrar el logotipo persistido en BD antes de confirmar "Guardar Configuración".
        const safePreviousToReplace =
            pendingUploadedLogoPath && pendingUploadedLogoPath !== persistedLogoPath
                ? pendingUploadedLogoPath
                : null;

        setUploadingLogo(true);
        const result = await uploadBrandLogo(
            {
                fileName: file.name,
                mimeType: file.type,
                sizeBytes: file.size,
                body: file,
            },
            safePreviousToReplace,
        );
        setUploadingLogo(false);

        if (result.error || !result.storagePath) {
            const errMsg = result.error || 'No se pudo cargar el logotipo.';
            setLocalLogoFeedback({ text: errMsg, isError: true });
            onLogoUploadedMessage?.(errMsg, true);
            return;
        }

        setFailedLogoUrl(null);
        onPendingUploadedLogoChange?.(result.storagePath);
        updateField('logo_storage_path', result.storagePath);
        const okMsg =
            'Logotipo cargado en brand-assets. Pulsa "Guardar Configuración" para aplicar el cambio.';
        setLocalLogoFeedback({ text: okMsg, isError: false });
        onLogoUploadedMessage?.(okMsg, false);
    };

    const handleNativeLogoPick = async () => {
        setLocalLogoFeedback(null);
        setUploadingLogo(true);
        try {
            const { pickNativeBrandLogoAsset } = await import('../../services/brandLogoNative');
            const picked = await pickNativeBrandLogoAsset();

            if (picked.canceled) {
                setUploadingLogo(false);
                return;
            }

            if (picked.error || !picked.input) {
                setUploadingLogo(false);
                const errMsg = picked.error || 'Archivo de logotipo no válido.';
                setLocalLogoFeedback({ text: errMsg, isError: true });
                onLogoUploadedMessage?.(errMsg, true);
                return;
            }

            const safePreviousToReplace =
                pendingUploadedLogoPath && pendingUploadedLogoPath !== persistedLogoPath
                    ? pendingUploadedLogoPath
                    : null;

            const result = await uploadBrandLogo(picked.input, safePreviousToReplace);
            setUploadingLogo(false);

            if (result.error || !result.storagePath) {
                const errMsg = result.error || 'No se pudo cargar el logotipo.';
                setLocalLogoFeedback({ text: errMsg, isError: true });
                onLogoUploadedMessage?.(errMsg, true);
                return;
            }

            setFailedLogoUrl(null);
            onPendingUploadedLogoChange?.(result.storagePath);
            updateField('logo_storage_path', result.storagePath);
            const okMsg =
                'Logotipo cargado en brand-assets. Pulsa "Guardar Configuración" para aplicar el cambio.';
            setLocalLogoFeedback({ text: okMsg, isError: false });
            onLogoUploadedMessage?.(okMsg, false);
        } catch (err: any) {
            setUploadingLogo(false);
            const errMsg = err?.message || 'No se pudo cargar el logotipo desde el dispositivo.';
            setLocalLogoFeedback({ text: errMsg, isError: true });
            onLogoUploadedMessage?.(errMsg, true);
        }
    };

    const handleRestoreDefaultLogo = () => {
        setFailedLogoUrl(null);
        updateField('logo_storage_path', null);
        const msg =
            'Se restaurará el logotipo oficial empaquetado al guardar la configuración.';
        setLocalLogoFeedback({ text: msg, isError: false });
        onLogoUploadedMessage?.(msg, false);
    };

    const handlePrefixChange = (
        field: 'quote_number_prefix' | 'project_number_prefix',
        raw: string,
    ) => {
        updateField(field, normalizeDocumentPrefixInput(raw));
    };

    const handleAddChecklistItem = () => {
        const result = addChecklistTemplateItem(sortedChecklistItems, newChecklistLabel);
        if (result.error) {
            setChecklistActionError(result.error);
            return;
        }
        setChecklistActionError(null);
        setNewChecklistLabel('');
        updateField('delivery_checklist_template', result.items);
    };

    const handleRenameChecklistItem = (key: string, nextLabel: string) => {
        setChecklistActionError(null);
        updateField(
            'delivery_checklist_template',
            renameChecklistTemplateItem(sortedChecklistItems, key, nextLabel),
        );
    };

    const handleToggleChecklistItem = (key: string) => {
        const result = toggleChecklistTemplateItemActive(sortedChecklistItems, key);
        if (result.error) {
            setChecklistActionError(result.error);
            return;
        }
        setChecklistActionError(null);
        updateField('delivery_checklist_template', result.items);
    };

    const handleMoveChecklistItem = (key: string, direction: 'up' | 'down') => {
        setChecklistActionError(null);
        updateField(
            'delivery_checklist_template',
            moveChecklistTemplateItem(sortedChecklistItems, key, direction),
        );
    };

    const handleRemoveChecklistItem = (key: string) => {
        const result = removeChecklistTemplateItem(sortedChecklistItems, key);
        if (result.error) {
            setChecklistActionError(result.error);
            return;
        }
        setChecklistActionError(null);
        updateField('delivery_checklist_template', result.items);
    };

    const handleSaveClick = async () => {
        setNumericDrafts({});
        setChecklistActionError(null);
        await onSave();
    };

    const handleDiscardClick = () => {
        setNumericDrafts({});
        setLocalLogoFeedback(null);
        setFailedLogoUrl(null);
        setNewChecklistLabel('');
        setChecklistActionError(null);
        onDiscard?.();
    };

    const showIdentity = activeSection === 'all' || activeSection === 'identity';
    const showPreferences = activeSection === 'all' || activeSection === 'preferences';
    const showCommercial = activeSection === 'all' || activeSection === 'commercial';

    const validationPreview = useMemo(() => validateSettings(settings), [settings]);

    return (
        <View style={styles.root}>
            {/* ============================================================== */}
            {/* SECCIÓN 1: IDENTIDAD DEL ATELIER                               */}
            {/* ============================================================== */}
            {showIdentity && (
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderBlock}>
                        <Text style={styles.sectionEyebrow}>SECCIÓN 1 · IDENTIDAD DE MARCA</Text>
                        <Text style={styles.sectionTitle}>Identidad del Atelier</Text>
                        <Text style={styles.sectionDescription}>
                            Define cómo se presenta tu casa de alta costura en la portada, cotizaciones A4 y encabezados institucionales.
                        </Text>
                    </View>

                    {/* Logotipo institucional (Decisión D1) */}
                    <View style={styles.logoCard}>
                        <View style={styles.logoPreviewBox}>
                            <Image
                                source={effectiveLogoUrl ? { uri: effectiveLogoUrl } : FALLBACK_LOGO}
                                onError={() => {
                                    if (resolvedLogoUrl) setFailedLogoUrl(resolvedLogoUrl);
                                }}
                                style={styles.logoPreviewImg}
                                resizeMode="contain"
                            />
                        </View>
                        <View style={styles.logoMetaCol}>
                            <View style={styles.fieldBadgeRow}>
                                <Text style={styles.logoTitle}>Logotipo Institucional</Text>
                                <View style={styles.publicBadge}>
                                    <Text style={styles.publicBadgeText}>VISIBLE EN WEB Y PDF</Text>
                                </View>
                            </View>
                            <Text style={styles.helperText}>
                                Bucket dedicado brand-assets · Formatos PNG, JPG o WEBP (máximo 2 MB · sin SVG).
                            </Text>
                            <View style={styles.logoActionsRow}>
                                {Platform.OS === 'web' ? (
                                    <>
                                        <input
                                            ref={fileInputRef as any}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            style={{ display: 'none' }}
                                            onChange={handleWebLogoFileChange as any}
                                        />
                                        <TouchableOpacity
                                            style={styles.secondaryBtn}
                                            onPress={() => fileInputRef.current?.click()}
                                            disabled={isSaving || uploadingLogo}
                                            activeOpacity={0.85}
                                        >
                                            {uploadingLogo ? (
                                                <ActivityIndicator size="small" color={colors.atelierBlack} />
                                            ) : (
                                                <Text style={styles.secondaryBtnText}>
                                                    ↑ Subir nuevo logotipo
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    </>
                                ) : (
                                    <TouchableOpacity
                                        style={styles.secondaryBtn}
                                        onPress={handleNativeLogoPick}
                                        disabled={isSaving || uploadingLogo}
                                        activeOpacity={0.85}
                                    >
                                        {uploadingLogo ? (
                                            <ActivityIndicator size="small" color={colors.atelierBlack} />
                                        ) : (
                                            <Text style={styles.secondaryBtnText}>
                                                ↑ Subir nuevo logotipo
                                            </Text>
                                        )}
                                    </TouchableOpacity>
                                )}

                                {settings.logo_storage_path ? (
                                    <TouchableOpacity
                                        style={styles.ghostBtn}
                                        onPress={handleRestoreDefaultLogo}
                                        disabled={isSaving || uploadingLogo}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={styles.ghostBtnText}>Restaurar oficial</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                            {localLogoFeedback ? (
                                <Text
                                    style={[
                                        styles.inlineFeedback,
                                        localLogoFeedback.isError
                                            ? styles.inlineFeedbackError
                                            : styles.inlineFeedbackSuccess,
                                    ]}
                                >
                                    {localLogoFeedback.text}
                                </Text>
                            ) : null}
                            {fieldErrors.logo_storage_path ? (
                                <Text style={styles.fieldErrorText}>
                                    {fieldErrors.logo_storage_path}
                                </Text>
                            ) : null}
                        </View>
                    </View>

                    {/* Campos Públicos de Identidad */}
                    <View style={styles.subGroupHeaderRow}>
                        <Text style={styles.subGroupTitle}>Datos Públicos de Marca</Text>
                        <View style={styles.publicBadge}>
                            <Text style={styles.publicBadgeText}>EXPOSICIÓN PÚBLICA APROBADA</Text>
                        </View>
                    </View>

                    <FormInput
                        label="Nombre comercial del atelier *"
                        placeholder="Atelier de Autor · By Katherine Carroll"
                        value={settings.commercial_name}
                        onChangeText={(text) => updateField('commercial_name', text)}
                        editable={!isSaving}
                        error={fieldErrors.commercial_name}
                    />

                    <View style={styles.twoColRow}>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Ciudad pública *"
                                placeholder="Barranquilla"
                                value={settings.city}
                                onChangeText={(text) => updateField('city', text)}
                                editable={!isSaving}
                                error={fieldErrors.city}
                            />
                        </View>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="País *"
                                placeholder="Colombia"
                                value={settings.country}
                                onChangeText={(text) => updateField('country', text)}
                                editable={!isSaving}
                                error={fieldErrors.country}
                            />
                        </View>
                    </View>
                    <Text style={styles.fieldHint}>
                        En la portada web y vista pública se mostrará únicamente: {preview.locationExample} (Decisión D2).
                    </Text>

                    <View style={styles.twoColRow}>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Nombre de firma (Directora Creativa) *"
                                placeholder="Katherine Carroll"
                                value={settings.creative_director_name}
                                onChangeText={(text) => updateField('creative_director_name', text)}
                                editable={!isSaving}
                                error={fieldErrors.creative_director_name}
                            />
                        </View>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Cargo editorial"
                                placeholder="Directora Creativa · Diseñadora"
                                value={settings.creative_director_title}
                                onChangeText={(text) =>
                                    updateField('creative_director_title', text)
                                }
                                editable={!isSaving}
                                error={fieldErrors.creative_director_title}
                            />
                        </View>
                    </View>

                    <View style={styles.twoColRow}>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Correo institucional de contacto *"
                                placeholder="notificaciones@bykatherinecarroll.com"
                                value={settings.contact_email}
                                onChangeText={(text) => updateField('contact_email', text)}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                editable={!isSaving}
                                error={fieldErrors.contact_email}
                            />
                        </View>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Teléfono de atención *"
                                placeholder="+57 305 243 0400"
                                value={settings.contact_phone}
                                onChangeText={(text) => updateField('contact_phone', text)}
                                keyboardType="phone-pad"
                                editable={!isSaving}
                                error={fieldErrors.contact_phone}
                            />
                        </View>
                    </View>

                    <View style={styles.twoColRow}>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="WhatsApp comercial (opcional)"
                                placeholder="+57 305 243 0400"
                                value={settings.whatsapp_number}
                                onChangeText={(text) => updateField('whatsapp_number', text)}
                                keyboardType="phone-pad"
                                editable={!isSaving}
                                error={fieldErrors.whatsapp_number}
                            />
                        </View>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Instagram oficial"
                                placeholder="@carrollkatherine"
                                value={settings.instagram_handle}
                                onChangeText={(text) => updateField('instagram_handle', text)}
                                autoCapitalize="none"
                                editable={!isSaving}
                                error={fieldErrors.instagram_handle}
                            />
                        </View>
                    </View>

                    {onOpenCommunications ? (
                        <TouchableOpacity
                            onPress={onOpenCommunications}
                            style={styles.inlineLinkButton}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.inlineLinkButtonText}>
                                ✉️ Configurar cuentas SMTP por propósito e historial (Solo Admin) →
                            </Text>
                        </TouchableOpacity>
                    ) : null}

                    {/* Sub-bloque Privado / Interno (Decisiones D2 y D3) */}
                    <View style={styles.privateBox}>
                        <View style={styles.subGroupHeaderRow}>
                            <Text style={styles.subGroupTitle}>Datos Internos y Tributarios</Text>
                            <View style={styles.privateBadge}>
                                <Text style={styles.privateBadgeText}>PRIVADO · NUNCA EN WEB PÚBLICA</Text>
                            </View>
                        </View>

                        <FormInput
                            label="Dirección interna del atelier (privada)"
                            placeholder="Solo para registro interno (no se expone en el sitio público)"
                            value={settings.address}
                            onChangeText={(text) => updateField('address', text)}
                            editable={!isSaving}
                            error={fieldErrors.address}
                        />

                        <FormInput
                            label="NIT / Identificación tributaria (opcional)"
                            placeholder="Ej: 901.234.567-8"
                            value={settings.tax_id}
                            onChangeText={(text) => updateField('tax_id', text)}
                            editable={!isSaving}
                            error={fieldErrors.tax_id}
                        />
                        <Text style={styles.fieldHint}>
                            Decisión D3: cuando el NIT esté diligenciado, aparecerá únicamente en la cabecera del PDF A4 de cotización. Nunca se expone en la web pública ni en el portal de clientas M09.
                        </Text>
                    </View>
                </View>
            )}

            {/* ============================================================== */}
            {/* SECCIÓN 2: PREFERENCIAS GENERALES                              */}
            {/* ============================================================== */}
            {showPreferences && (
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderBlock}>
                        <Text style={styles.sectionEyebrow}>SECCIÓN 2 · PREFERENCIAS REGIONALES</Text>
                        <Text style={styles.sectionTitle}>Preferencias Generales</Text>
                        <Text style={styles.sectionDescription}>
                            Configura zona horaria, moneda base y formatos de fecha y números. Cambiar estos ajustes nunca altera ni reconvierte documentos históricos.
                        </Text>
                    </View>

                    {/* Previsualización en vivo */}
                    <View style={styles.previewBanner}>
                        <Text style={styles.previewEyebrow}>VISTA PREVIA DE FORMATOS</Text>
                        <View style={styles.previewGrid}>
                            <View style={styles.previewPill}>
                                <Text style={styles.previewLabel}>Ubicación pública</Text>
                                <Text style={styles.previewValue}>{preview.locationExample}</Text>
                            </View>
                            <View style={styles.previewPill}>
                                <Text style={styles.previewLabel}>Fecha ejemplo</Text>
                                <Text style={styles.previewValue}>{preview.dateExample}</Text>
                            </View>
                            <View style={styles.previewPill}>
                                <Text style={styles.previewLabel}>Monto ejemplo</Text>
                                <Text style={styles.previewValue}>{preview.amountExample}</Text>
                            </View>
                        </View>
                    </View>

                    {/* Zona horaria */}
                    <View style={styles.selectorGroup}>
                        <Text style={styles.selectorLabel}>ZONA HORARIA DEL ATELIER</Text>
                        <View style={styles.optionsWrap}>
                            {ALLOWED_SETTING_TIMEZONES.map((tz) => {
                                const selected = settings.timezone === tz;
                                return (
                                    <TouchableOpacity
                                        key={tz}
                                        style={[
                                            styles.optionButton,
                                            selected && styles.optionButtonActive,
                                        ]}
                                        onPress={() => updateField('timezone', tz)}
                                        disabled={isSaving}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.optionButtonText,
                                                selected && styles.optionButtonTextActive,
                                            ]}
                                        >
                                            {TIMEZONE_LABELS[tz]}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                        {fieldErrors.timezone ? (
                            <Text style={styles.fieldErrorText}>{fieldErrors.timezone}</Text>
                        ) : null}
                    </View>

                    {/* Moneda base */}
                    <View style={styles.selectorGroup}>
                        <Text style={styles.selectorLabel}>MONEDA OPERATIVA PRINCIPAL</Text>
                        <View style={styles.optionsWrap}>
                            {ALLOWED_SETTING_CURRENCIES.map((curr: SettingCurrency) => {
                                const selected = settings.currency === curr;
                                return (
                                    <TouchableOpacity
                                        key={curr}
                                        style={[
                                            styles.optionButton,
                                            selected && styles.optionButtonActive,
                                        ]}
                                        onPress={() => updateField('currency', curr)}
                                        disabled={isSaving}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.optionButtonText,
                                                selected && styles.optionButtonTextActive,
                                            ]}
                                        >
                                            {curr === 'COP'
                                                ? 'COP — Peso Colombiano'
                                                : 'USD — Dólar Estadounidense'}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                        <Text style={styles.fieldHint}>
                            Las cotizaciones y pagos ya registrados conservan siempre su moneda original.
                        </Text>
                    </View>

                    {/* Formato de fecha */}
                    <View style={styles.selectorGroup}>
                        <Text style={styles.selectorLabel}>FORMATO DE FECHAS</Text>
                        <View style={styles.optionsWrap}>
                            {ALLOWED_SETTING_DATE_FORMATS.map((fmt: SettingDateFormat) => {
                                const selected = settings.date_format === fmt;
                                return (
                                    <TouchableOpacity
                                        key={fmt}
                                        style={[
                                            styles.optionButton,
                                            selected && styles.optionButtonActive,
                                        ]}
                                        onPress={() => updateField('date_format', fmt)}
                                        disabled={isSaving}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.optionButtonText,
                                                selected && styles.optionButtonTextActive,
                                            ]}
                                        >
                                            {DATE_FORMAT_LABELS[fmt]}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {/* Separadores numéricos */}
                    <View style={styles.selectorGroup}>
                        <Text style={styles.selectorLabel}>SEPARADORES DE MILES Y DECIMALES</Text>
                        <View style={styles.optionsWrap}>
                            {(
                                [
                                    {
                                        id: 'colombia',
                                        label: 'Estilo Colombia (1.850.000,00)',
                                        dec: ',' as SettingSeparator,
                                        thou: '.' as SettingSeparator,
                                    },
                                    {
                                        id: 'international',
                                        label: 'Estilo Internacional (1,850,000.00)',
                                        dec: '.' as SettingSeparator,
                                        thou: ',' as SettingSeparator,
                                    },
                                ] as const
                            ).map((preset) => {
                                const selected =
                                    settings.decimal_separator === preset.dec &&
                                    settings.thousands_separator === preset.thou;
                                return (
                                    <TouchableOpacity
                                        key={preset.id}
                                        style={[
                                            styles.optionButton,
                                            selected && styles.optionButtonActive,
                                        ]}
                                        onPress={() => {
                                            onChange((prev) => ({
                                                ...prev,
                                                decimal_separator: preset.dec,
                                                thousands_separator: preset.thou,
                                            }));
                                        }}
                                        disabled={isSaving}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.optionButtonText,
                                                selected && styles.optionButtonTextActive,
                                            ]}
                                        >
                                            {preset.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                        {fieldErrors.thousands_separator ? (
                            <Text style={styles.fieldErrorText}>
                                {fieldErrors.thousands_separator}
                            </Text>
                        ) : null}
                    </View>

                    {/* Idioma */}
                    <View style={styles.selectorGroup}>
                        <Text style={styles.selectorLabel}>IDIOMA PREFERENTE</Text>
                        <View style={styles.optionsWrap}>
                            {ALLOWED_SETTING_LANGUAGES.map((lang: SettingLanguage) => {
                                const selected = settings.language === lang;
                                return (
                                    <TouchableOpacity
                                        key={lang}
                                        style={[
                                            styles.optionButton,
                                            selected && styles.optionButtonActive,
                                        ]}
                                        onPress={() => updateField('language', lang)}
                                        disabled={isSaving}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.optionButtonText,
                                                selected && styles.optionButtonTextActive,
                                            ]}
                                        >
                                            {lang === 'es' ? 'Español (ES)' : 'English (EN)'}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                        <Text style={styles.fieldHint}>
                            La portada pública soporta ES/EN; el espacio interno del taller opera actualmente en español.
                        </Text>
                    </View>
                </View>
            )}

            {/* ============================================================== */}
            {/* SECCIÓN 3: PARÁMETROS COMERCIALES                              */}
            {/* ============================================================== */}
            {showCommercial && (
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderBlock}>
                        <View style={styles.subGroupHeaderRow}>
                            <Text style={styles.sectionEyebrow}>SECCIÓN 3 · POLÍTICAS COMERCIALES</Text>
                            <View style={styles.privateBadge}>
                                <Text style={styles.privateBadgeText}>USO INTERNO DEL ATELIER</Text>
                            </View>
                        </View>
                        <Text style={styles.sectionTitle}>Parámetros Comerciales Predeterminados</Text>
                        <Text style={styles.sectionDescription}>
                            Referencia institucional para nuevas cotizaciones. Nunca sobrescriben cotizaciones históricas, snapshots sellados ni pagos registrados.
                        </Text>
                    </View>

                    <View style={styles.twoColRow}>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Anticipo predeterminado (%)"
                                placeholder="50"
                                value={
                                    numericDrafts.default_advance_pct ??
                                    String(settings.default_advance_pct)
                                }
                                onChangeText={(text) =>
                                    handleDecimalInput('default_advance_pct', text)
                                }
                                keyboardType="numeric"
                                editable={!isSaving}
                                error={fieldErrors.default_advance_pct}
                            />
                        </View>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Impuesto / IVA predeterminado (%)"
                                placeholder="0"
                                value={
                                    numericDrafts.default_tax_rate_pct ??
                                    String(settings.default_tax_rate_pct)
                                }
                                onChangeText={(text) =>
                                    handleDecimalInput('default_tax_rate_pct', text)
                                }
                                keyboardType="numeric"
                                editable={!isSaving}
                                error={fieldErrors.default_tax_rate_pct}
                            />
                        </View>
                    </View>
                    <Text style={styles.fieldHint}>
                        El valor inicial es 0 % (no se asume 19 % automáticamente). Ajústalo solo si deseas proponer impuesto en futuras operaciones.
                    </Text>

                    <View style={styles.twoColRow}>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Validez de cotización (días)"
                                placeholder="15"
                                value={
                                    numericDrafts.default_quote_validity_days ??
                                    String(settings.default_quote_validity_days)
                                }
                                onChangeText={(text) =>
                                    handleIntegerInput('default_quote_validity_days', text)
                                }
                                keyboardType="numeric"
                                editable={!isSaving}
                                error={fieldErrors.default_quote_validity_days}
                            />
                        </View>
                        <View style={styles.halfCol}>
                            <FormInput
                                label="Plazo estimado de entrega (días)"
                                placeholder="30"
                                value={
                                    numericDrafts.default_delivery_days ??
                                    String(settings.default_delivery_days)
                                }
                                onChangeText={(text) =>
                                    handleIntegerInput('default_delivery_days', text)
                                }
                                keyboardType="numeric"
                                editable={!isSaving}
                                error={fieldErrors.default_delivery_days}
                            />
                        </View>
                    </View>

                    {/* Términos y condiciones */}
                    <View style={styles.multilineGroup}>
                        <Text style={styles.multilineLabel}>
                            Términos y condiciones comerciales base
                        </Text>
                        <TextInput
                            style={styles.multilineInput}
                            value={settings.default_quote_terms}
                            onChangeText={(text) => updateField('default_quote_terms', text)}
                            multiline
                            numberOfLines={5}
                            textAlignVertical="top"
                            editable={!isSaving}
                            placeholder="Condiciones generales de confección, pruebas y entrega..."
                            placeholderTextColor={colors.textMuted}
                        />
                        {fieldErrors.default_quote_terms ? (
                            <Text style={styles.fieldErrorText}>
                                {fieldErrors.default_quote_terms}
                            </Text>
                        ) : null}
                    </View>

                    {/* Instrucciones de pago */}
                    <View style={styles.multilineGroup}>
                        <View style={styles.subGroupHeaderRow}>
                            <Text style={styles.multilineLabel}>Instrucciones de pago (privado)</Text>
                            <View style={styles.privateBadge}>
                                <Text style={styles.privateBadgeText}>NUNCA EN WEB PÚBLICA</Text>
                            </View>
                        </View>
                        <TextInput
                            style={[styles.multilineInput, { minHeight: 88 }]}
                            value={settings.default_payment_instructions}
                            onChangeText={(text) =>
                                updateField('default_payment_instructions', text)
                            }
                            multiline
                            numberOfLines={4}
                            textAlignVertical="top"
                            editable={!isSaving}
                            placeholder="Ej: Transferencia a cuenta de ahorros autorizada o enlace de pago..."
                            placeholderTextColor={colors.textMuted}
                        />
                        {fieldErrors.default_payment_instructions ? (
                            <Text style={styles.fieldErrorText}>
                                {fieldErrors.default_payment_instructions}
                            </Text>
                        ) : null}
                    </View>

                    {/* Bloque M03: Canales parametrizables de envío de cotizaciones (WhatsApp + Correo Zimbra) */}
                    <View style={styles.stage2bCard}>
                        <View style={styles.subGroupHeaderRow}>
                            <Text style={styles.subGroupTitle}>
                                Canales de envío de cotizaciones (M03)
                            </Text>
                            <View style={styles.privateBadge}>
                                <Text style={styles.privateBadgeText}>PARAMETRIZABLE</Text>
                            </View>
                        </View>
                        <Text style={styles.stage2bDescription}>
                            Activa o desactiva los botones de despacho directo en Cotizaciones A4 y personaliza las plantillas institucionales. El correo utiliza tu cuenta SMTP Zimbra asignada a «Cotizaciones Comerciales (M03)» en Comunicaciones.
                        </Text>

                        <View
                            style={{
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                paddingVertical: 10,
                                borderBottomWidth: 1,
                                borderBottomColor: '#EDE6DB',
                                gap: 12,
                            }}
                        >
                            <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }}>
                                    💬 Habilitar envío por WhatsApp
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                                    Muestra el botón «WhatsApp» en cada cotización con mensaje pre-redactado al número de la clienta.
                                </Text>
                            </View>
                            <Switch
                                value={settings.quote_whatsapp_enabled ?? true}
                                onValueChange={(val) => updateField('quote_whatsapp_enabled', val)}
                                trackColor={{ false: colors.border, true: colors.champagneGold }}
                                thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
                                disabled={isSaving}
                            />
                        </View>

                        <View
                            style={{
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                paddingVertical: 10,
                                borderBottomWidth: 1,
                                borderBottomColor: '#EDE6DB',
                                gap: 12,
                                marginBottom: 12,
                            }}
                        >
                            <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }}>
                                    ✉️ Habilitar envío por Correo Corporativo (Zimbra)
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                                    Envía un correo HTML editorial desde tu cuenta SMTP «commercial_quotes» (gerente@) y audita el despacho.
                                </Text>
                            </View>
                            <Switch
                                value={settings.quote_email_enabled ?? true}
                                onValueChange={(val) => updateField('quote_email_enabled', val)}
                                trackColor={{ false: colors.border, true: colors.champagneGold }}
                                thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
                                disabled={isSaving}
                            />
                        </View>

                        <View
                            style={{
                                marginBottom: 14,
                                paddingVertical: 10,
                                borderBottomWidth: 1,
                                borderBottomColor: '#EDE6DB',
                            }}
                        >
                            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }}>
                                📄 Formato predeterminado de cotización (A4, Correo y WhatsApp)
                            </Text>
                            <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2, marginBottom: 8 }}>
                                Elige si al abrir o enviar una cotización se muestran los valores desglosados (telas vs confección) o un valor único consolidado. Siempre podrás cambiarlo por cotización antes de enviar.
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                {(
                                    [
                                        {
                                            mode: 'detailed' as const,
                                            label: '📊 Con detalle de costos',
                                        },
                                        {
                                            mode: 'consolidated' as const,
                                            label: '💎 Valor único (sin desglose)',
                                        },
                                    ]
                                ).map((opt) => {
                                    const active =
                                        (settings.quote_display_mode_default ?? 'detailed') === opt.mode;
                                    return (
                                        <TouchableOpacity
                                            key={opt.mode}
                                            onPress={() =>
                                                updateField('quote_display_mode_default', opt.mode)
                                            }
                                            disabled={isSaving}
                                            style={{
                                                paddingHorizontal: 12,
                                                paddingVertical: 8,
                                                borderRadius: 6,
                                                borderWidth: 1,
                                                borderColor: active
                                                    ? colors.champagneGold
                                                    : colors.border,
                                                backgroundColor: active ? '#161310' : '#FFFFFF',
                                            }}
                                            activeOpacity={0.85}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 12,
                                                    fontWeight: '700',
                                                    color: active ? '#F5E7CE' : colors.textPrimary,
                                                }}
                                            >
                                                {opt.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <FormInput
                            label="Asunto del correo de cotización"
                            value={
                                settings.quote_email_subject_template ??
                                DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE
                            }
                            onChangeText={(text) =>
                                updateField('quote_email_subject_template', text)
                            }
                            placeholder={DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE}
                            editable={!isSaving}
                        />

                        <View style={styles.multilineGroup}>
                            <View style={styles.subGroupHeaderRow}>
                                <Text style={styles.multilineLabel}>
                                    Plantilla de mensaje WhatsApp
                                </Text>
                                <TouchableOpacity
                                    onPress={() => {
                                        updateField(
                                            'quote_whatsapp_template',
                                            DEFAULT_QUOTE_WHATSAPP_TEMPLATE,
                                        );
                                        updateField(
                                            'quote_email_subject_template',
                                            DEFAULT_QUOTE_EMAIL_SUBJECT_TEMPLATE,
                                        );
                                    }}
                                    disabled={isSaving}
                                >
                                    <Text
                                        style={{
                                            fontSize: 11,
                                            fontWeight: '700',
                                            color: colors.champagneGold,
                                        }}
                                    >
                                        ↺ Restaurar sugerida
                                    </Text>
                                </TouchableOpacity>
                            </View>
                            <TextInput
                                style={[styles.multilineInput, { minHeight: 112 }]}
                                value={
                                    settings.quote_whatsapp_template ??
                                    DEFAULT_QUOTE_WHATSAPP_TEMPLATE
                                }
                                onChangeText={(text) =>
                                    updateField('quote_whatsapp_template', text)
                                }
                                multiline
                                numberOfLines={5}
                                textAlignVertical="top"
                                editable={!isSaving}
                                placeholder={DEFAULT_QUOTE_WHATSAPP_TEMPLATE}
                                placeholderTextColor={colors.textMuted}
                            />
                            <Text style={styles.fieldHint}>
                                Variables disponibles: {'{clienta}'}, {'{cotizacion}'}, {'{prenda}'}, {'{total}'}, {'{anticipo}'}, {'{vigencia}'}, {'{portal_url}'}, {'{atelier}'}.
                            </Text>
                        </View>
                    </View>

                    {/* Bloque C2: Prefijos de numeración documental (Etapa 2B) */}
                    <View style={styles.stage2bCard}>
                        <View style={styles.subGroupHeaderRow}>
                            <Text style={styles.subGroupTitle}>Prefijos de numeración documental</Text>
                            <View style={styles.privateBadge}>
                                <Text style={styles.privateBadgeText}>SOLO NUEVOS DOCUMENTOS</Text>
                            </View>
                        </View>
                        <Text style={styles.stage2bDescription}>
                            Personaliza el prefijo (2 a 10 caracteres alfanuméricos en mayúscula) aplicado a nuevas cotizaciones y proyectos. Los registros históricos conservan intacto su número original.
                        </Text>

                        <View style={styles.twoColRow}>
                            <View style={styles.halfCol}>
                                <FormInput
                                    label="Prefijo de cotizaciones (M03)"
                                    value={settings.quote_number_prefix}
                                    onChangeText={(text) =>
                                        handlePrefixChange('quote_number_prefix', text)
                                    }
                                    autoCapitalize="characters"
                                    placeholder="COT"
                                    error={fieldErrors.quote_number_prefix}
                                    editable={!isSaving}
                                />
                                <Text style={styles.prefixPreviewText}>
                                    Vista previa: {quoteNumberPreview}
                                </Text>
                            </View>
                            <View style={styles.halfCol}>
                                <FormInput
                                    label="Prefijo de proyectos de taller"
                                    value={settings.project_number_prefix}
                                    onChangeText={(text) =>
                                        handlePrefixChange('project_number_prefix', text)
                                    }
                                    autoCapitalize="characters"
                                    placeholder="PRJ"
                                    error={fieldErrors.project_number_prefix}
                                    editable={!isSaving}
                                />
                                <Text style={styles.prefixPreviewText}>
                                    Vista previa: {projectNumberPreview}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* Bloque C3: Plantilla editable del checklist ceremonial de entrega M06 (Etapa 2B) */}
                    <View style={styles.stage2bCard}>
                        <View style={styles.subGroupHeaderRow}>
                            <Text style={styles.subGroupTitle}>
                                Checklist ceremonial de entrega (M06)
                            </Text>
                            <View style={styles.checklistCounterBadge}>
                                <Text style={styles.checklistCounterText}>
                                    {sortedChecklistItems.length} / {DELIVERY_CHECKLIST_MAX_ITEMS} ÍTEMS · {activeChecklistCount} ACTIVOS
                                </Text>
                            </View>
                        </View>
                        <Text style={styles.stage2bDescription}>
                            Administra los puntos de verificación disponibles al cerrar la entrega de una prenda en M06 (máximo {DELIVERY_CHECKLIST_MAX_ITEMS} ítems). Las actas ya selladas permanecen inmutables.
                        </Text>

                        <View style={styles.checklistEditorList}>
                            {sortedChecklistItems.map((item, idx) => {
                                const isFirst = idx === 0;
                                const isLast = idx === sortedChecklistItems.length - 1;
                                const canRemove = sortedChecklistItems.length > 1 && !isSaving;
                                return (
                                    <View
                                        key={item.key}
                                        style={[
                                            styles.checklistEditorCard,
                                            !item.active && styles.checklistEditorCardInactive,
                                        ]}
                                    >
                                        <View style={styles.checklistEditorTopRow}>
                                            <View style={styles.checklistOrderPill}>
                                                <Text style={styles.checklistOrderPillText}>
                                                    #{idx + 1}
                                                </Text>
                                            </View>

                                            <TouchableOpacity
                                                style={[
                                                    styles.checklistStatusBtn,
                                                    item.active
                                                        ? styles.checklistStatusBtnActive
                                                        : styles.checklistStatusBtnInactive,
                                                ]}
                                                onPress={() => handleToggleChecklistItem(item.key)}
                                                disabled={isSaving}
                                                activeOpacity={0.8}
                                            >
                                                <Text
                                                    style={[
                                                        styles.checklistStatusBtnText,
                                                        item.active
                                                            ? styles.checklistStatusBtnTextActive
                                                            : styles.checklistStatusBtnTextInactive,
                                                    ]}
                                                >
                                                    {item.active ? '● Activo' : '○ Inactivo'}
                                                </Text>
                                            </TouchableOpacity>

                                            <View style={styles.checklistActionCluster}>
                                                <TouchableOpacity
                                                    style={[
                                                        styles.checklistMiniBtn,
                                                        (isFirst || isSaving) &&
                                                            styles.checklistMiniBtnDisabled,
                                                    ]}
                                                    onPress={() =>
                                                        handleMoveChecklistItem(item.key, 'up')
                                                    }
                                                    disabled={isFirst || isSaving}
                                                    accessibilityLabel={`Subir ítem ${idx + 1}`}
                                                >
                                                    <Text style={styles.checklistMiniBtnText}>↑</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[
                                                        styles.checklistMiniBtn,
                                                        (isLast || isSaving) &&
                                                            styles.checklistMiniBtnDisabled,
                                                    ]}
                                                    onPress={() =>
                                                        handleMoveChecklistItem(item.key, 'down')
                                                    }
                                                    disabled={isLast || isSaving}
                                                    accessibilityLabel={`Bajar ítem ${idx + 1}`}
                                                >
                                                    <Text style={styles.checklistMiniBtnText}>↓</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[
                                                        styles.checklistMiniBtn,
                                                        styles.checklistDeleteBtn,
                                                        !canRemove &&
                                                            styles.checklistMiniBtnDisabled,
                                                    ]}
                                                    onPress={() =>
                                                        handleRemoveChecklistItem(item.key)
                                                    }
                                                    disabled={!canRemove}
                                                    accessibilityLabel={`Eliminar ítem ${idx + 1}`}
                                                >
                                                    <Text style={styles.checklistDeleteBtnText}>
                                                        ✕
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>

                                        <TextInput
                                            style={styles.checklistItemInput}
                                            value={item.label}
                                            onChangeText={(text) =>
                                                handleRenameChecklistItem(item.key, text)
                                            }
                                            maxLength={180}
                                            editable={!isSaving}
                                            placeholder="Descripción del punto de verificación..."
                                            placeholderTextColor={colors.textMuted}
                                        />
                                    </View>
                                );
                            })}
                        </View>

                        {/* Agregar nuevo ítem al checklist */}
                        <View style={styles.addChecklistRow}>
                            <TextInput
                                style={styles.addChecklistInput}
                                value={newChecklistLabel}
                                onChangeText={(text) => {
                                    setNewChecklistLabel(text);
                                    if (checklistActionError) setChecklistActionError(null);
                                }}
                                maxLength={180}
                                editable={
                                    !isSaving &&
                                    sortedChecklistItems.length < DELIVERY_CHECKLIST_MAX_ITEMS
                                }
                                placeholder={
                                    sortedChecklistItems.length >= DELIVERY_CHECKLIST_MAX_ITEMS
                                        ? `Límite de ${DELIVERY_CHECKLIST_MAX_ITEMS} ítems alcanzado`
                                        : 'Nuevo punto de verificación (ej: Etiqueta de cuidados adjunta)...'
                                }
                                placeholderTextColor={colors.textMuted}
                            />
                            <TouchableOpacity
                                style={[
                                    styles.addChecklistBtn,
                                    (isSaving ||
                                        sortedChecklistItems.length >=
                                            DELIVERY_CHECKLIST_MAX_ITEMS ||
                                        newChecklistLabel.trim().length < 3) &&
                                        styles.addChecklistBtnDisabled,
                                ]}
                                onPress={handleAddChecklistItem}
                                disabled={
                                    isSaving ||
                                    sortedChecklistItems.length >= DELIVERY_CHECKLIST_MAX_ITEMS ||
                                    newChecklistLabel.trim().length < 3
                                }
                                activeOpacity={0.85}
                            >
                                <Text style={styles.addChecklistBtnText}>+ Agregar ítem</Text>
                            </TouchableOpacity>
                        </View>

                        {checklistActionError || fieldErrors.delivery_checklist_template ? (
                            <Text style={styles.fieldErrorText}>
                                {checklistActionError || fieldErrors.delivery_checklist_template}
                            </Text>
                        ) : null}

                        {/* Compuerta obligatoria inmutable del sistema M06 */}
                        <View style={styles.lockedGateBox}>
                            <Text style={styles.lockedGateEyebrow}>
                                COMPUERTA OBLIGATORIA INMUTABLE · M06
                            </Text>
                            <Text style={styles.lockedGateTitle}>
                                Plena satisfacción y conformidad expresa de la clienta
                            </Text>
                            <Text style={styles.lockedGateHint}>
                                Requisito fijo del sistema (client_satisfaction_confirmed): siempre aparece al cierre del ceremonial de entrega y no puede editarse, desactivarse ni eliminarse.
                            </Text>
                        </View>
                    </View>

                    {/* Referencia de solo lectura de métodos de pago existentes (Decisión D6) */}
                    <View style={styles.referenceBox}>
                        <Text style={styles.referenceEyebrow}>
                            REFERENCIA ACTUAL (SOLO LECTURA · DECISIÓN D6)
                        </Text>
                        <Text style={styles.referenceTitle}>Métodos de pago soportados en M07</Text>
                        <View style={styles.methodsGrid}>
                            {REFERENCE_PAYMENT_METHODS.map((m) => (
                                <View key={m.code} style={styles.methodChip}>
                                    <Text style={styles.methodChipLabel}>{m.label}</Text>
                                    <Text style={styles.methodChipDesc}>{m.description}</Text>
                                </View>
                            ))}
                        </View>
                        <Text style={styles.fieldHint}>
                            Los métodos de pago soportados en M07 permanecen como referencia de solo lectura (Decisión D6). Los prefijos documentales y el checklist M06 se configuran en los bloques superiores.
                        </Text>
                    </View>
                </View>
            )}

            {/* Botón de guardado */}
            <View style={styles.saveActionBar}>
                {hasUnsavedChanges ? (
                    <View style={styles.unsavedRow}>
                        <Text style={styles.unsavedPillText}>● Tienes cambios sin guardar</Text>
                        {onDiscard ? (
                            <TouchableOpacity
                                style={styles.discardBtn}
                                onPress={handleDiscardClick}
                                disabled={isSaving || uploadingLogo}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.discardBtnText}>Descartar cambios</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}
                <FormButton
                    title={isSaving ? 'Guardando configuración...' : 'Guardar Configuración del Atelier'}
                    onPress={handleSaveClick}
                    loading={isSaving}
                    disabled={isSaving || uploadingLogo}
                />
                {!validationPreview.isValid ? (
                    <Text style={styles.validationSummaryNote}>
                        Revisa los campos marcados antes de guardar.
                    </Text>
                ) : null}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    root: {
        gap: 20,
    },
    sectionCard: {
        backgroundColor: colors.surface,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 24,
        gap: 14,
    },
    sectionHeaderBlock: {
        borderBottomWidth: 1,
        borderBottomColor: colors.sand,
        paddingBottom: 14,
        marginBottom: 4,
    },
    sectionEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
        marginBottom: 4,
    },
    sectionTitle: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: colors.atelierBlack,
        marginBottom: 4,
    },
    sectionDescription: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    logoCard: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        alignItems: 'center',
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 16,
    },
    logoPreviewBox: {
        width: 112,
        height: 82,
        backgroundColor: colors.atelierBlack,
        borderRadius: 4,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 10,
    },
    logoPreviewImg: {
        width: 92,
        height: 62,
    },
    logoMetaCol: {
        flex: 1,
        minWidth: 220,
        gap: 6,
    },
    fieldBadgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    logoTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    logoActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 4,
    },
    secondaryBtn: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.atelierBlack,
        borderRadius: 4,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    secondaryBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    ghostBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.surfaceSubtle,
    },
    ghostBtnText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    subGroupHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginTop: 4,
    },
    subGroupTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
        letterSpacing: 0.3,
    },
    publicBadge: {
        backgroundColor: colors.successBg,
        borderWidth: 1,
        borderColor: colors.successBorder,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    publicBadgeText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.6,
        color: colors.success,
    },
    privateBadge: {
        backgroundColor: '#F6EFE6',
        borderWidth: 1,
        borderColor: '#D8C2A2',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    privateBadgeText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.6,
        color: colors.bronze,
    },
    twoColRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
    },
    halfCol: {
        flex: 1,
        minWidth: 220,
    },
    helperText: {
        fontSize: 12,
        lineHeight: 17,
        color: colors.textSecondary,
    },
    fieldHint: {
        fontSize: 11,
        lineHeight: 16,
        color: colors.textSecondary,
        marginTop: -6,
    },
    inlineFeedback: {
        fontSize: 12,
        lineHeight: 17,
        marginTop: 4,
    },
    inlineFeedbackError: {
        color: colors.error,
    },
    inlineFeedbackSuccess: {
        color: colors.success,
    },
    fieldErrorText: {
        fontSize: 11,
        color: colors.error,
        marginTop: 4,
    },
    inlineLinkButton: {
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 4,
    },
    inlineLinkButtonText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    privateBox: {
        backgroundColor: '#FBF8F3',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 16,
        gap: 12,
        marginTop: 6,
    },
    previewBanner: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 14,
        gap: 10,
    },
    previewEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: colors.bronze,
    },
    previewGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    previewPill: {
        flex: 1,
        minWidth: 150,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        padding: 10,
    },
    previewLabel: {
        fontSize: 10,
        color: colors.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        marginBottom: 3,
    },
    previewValue: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    selectorGroup: {
        gap: 8,
    },
    selectorLabel: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.atelierBlack,
    },
    optionsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    optionButton: {
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 9,
    },
    optionButtonActive: {
        borderColor: colors.champagneGold,
        backgroundColor: colors.atelierBlack,
    },
    optionButtonText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    optionButtonTextActive: {
        color: colors.ivoryWarm,
    },
    multilineGroup: {
        gap: 6,
    },
    multilineLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    multilineInput: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        padding: 12,
        minHeight: 112,
        fontSize: 13,
        lineHeight: 20,
        color: colors.atelierBlack,
    },
    referenceBox: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 16,
        gap: 10,
    },
    referenceEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.bronze,
    },
    referenceTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    methodsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    methodChip: {
        flexBasis: '31%',
        minWidth: 155,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        padding: 10,
    },
    methodChipLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginBottom: 2,
    },
    methodChipDesc: {
        fontSize: 11,
        color: colors.textSecondary,
    },
    saveActionBar: {
        gap: 10,
    },
    unsavedRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F6EFE6',
        borderWidth: 1,
        borderColor: '#D8C2A2',
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    unsavedPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.bronze,
    },
    discardBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.surface,
    },
    discardBtnText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    validationSummaryNote: {
        fontSize: 12,
        color: colors.error,
        textAlign: 'center',
    },
    stage2bCard: {
        backgroundColor: '#FBF8F3',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 16,
        gap: 12,
    },
    stage2bDescription: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
    },
    prefixPreviewText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.bronze,
        marginTop: -6,
    },
    checklistCounterBadge: {
        backgroundColor: '#EFE6DA',
        borderWidth: 1,
        borderColor: '#D8C2A2',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    checklistCounterText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.5,
        color: colors.atelierBlack,
    },
    checklistEditorList: {
        gap: 10,
    },
    checklistEditorCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 5,
        padding: 10,
        gap: 8,
    },
    checklistEditorCardInactive: {
        backgroundColor: '#F4F0EA',
        opacity: 0.78,
    },
    checklistEditorTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    checklistOrderPill: {
        backgroundColor: '#EFE6DA',
        borderRadius: 4,
        paddingHorizontal: 7,
        paddingVertical: 3,
    },
    checklistOrderPillText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    checklistStatusBtn: {
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderWidth: 1,
    },
    checklistStatusBtnActive: {
        backgroundColor: '#EDF6EF',
        borderColor: '#9CC7A4',
    },
    checklistStatusBtnInactive: {
        backgroundColor: '#F3ECE4',
        borderColor: '#D4C7B8',
    },
    checklistStatusBtnText: {
        fontSize: 11,
        fontWeight: '600',
    },
    checklistStatusBtnTextActive: {
        color: '#2B6436',
    },
    checklistStatusBtnTextInactive: {
        color: colors.textSecondary,
    },
    checklistActionCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginLeft: 'auto',
    },
    checklistMiniBtn: {
        minWidth: 28,
        height: 28,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FAF7F2',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 6,
    },
    checklistMiniBtnDisabled: {
        opacity: 0.35,
    },
    checklistMiniBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    checklistDeleteBtn: {
        borderColor: '#E3B9B5',
        backgroundColor: '#FDF4F3',
    },
    checklistDeleteBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.error,
    },
    checklistItemInput: {
        backgroundColor: '#FAF8F4',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 8,
        fontSize: 13,
        color: colors.atelierBlack,
    },
    addChecklistRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        marginTop: 4,
    },
    addChecklistInput: {
        flex: 1,
        minWidth: 220,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 9,
        fontSize: 13,
        color: colors.atelierBlack,
    },
    addChecklistBtn: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 4,
        paddingHorizontal: 14,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addChecklistBtnDisabled: {
        opacity: 0.45,
    },
    addChecklistBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF7F2',
        letterSpacing: 0.3,
    },
    lockedGateBox: {
        backgroundColor: '#F5EDE1',
        borderWidth: 1,
        borderColor: '#D6B990',
        borderRadius: 5,
        padding: 12,
        gap: 4,
    },
    lockedGateEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.bronze,
    },
    lockedGateTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    lockedGateHint: {
        fontSize: 11,
        lineHeight: 16,
        color: colors.textSecondary,
    },
});
