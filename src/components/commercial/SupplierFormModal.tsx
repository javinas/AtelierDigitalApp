// ==============================================================================
// ATELIER DIGITAL — MÓDULO 05: MODAL DE CREACIÓN / EDICIÓN DE PROVEEDORES
// Archivo: src/components/commercial/SupplierFormModal.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import {
    AtelierSupplier,
    CreateSupplierDTO,
    SUPPLIER_CURRENCIES,
    SupplierCurrency,
    SupplierType,
} from '../../types/commercial';
import {
    cleanupUnusedCommercialAsset,
    createCommercialAssetSignedUrl,
    createSupplier,
    pickAndUploadCommercialAssetImage,
    removeCommercialAsset,
    updateSupplier,
} from '../../services/commercialService';
import { colors } from '../../theme/colors';
import { commercialStyles as styles } from './commercialStyles';
import { SUPPLIER_TYPE_LABELS, SUPPLIER_TYPE_OPTIONS } from './materialLabels';
import {
    SUPPLIER_LEAD_TIME_PRESETS,
    SUPPLIER_LOCATION_PRESETS,
    SUPPLIER_MIN_ORDER_PRESETS,
    SUPPLIER_PAYMENT_TERMS_PRESETS,
    SUPPLIER_SPECIALTY_TAG_SUGGESTIONS,
    suggestSupplierCode,
} from './materialPresets';

export interface SupplierFormModalProps {
    visible: boolean;
    initialSupplier?: AtelierSupplier | null;
    onClose: () => void;
    onSaved: (supplier: AtelierSupplier) => void;
}

export const SupplierFormModal: React.FC<SupplierFormModalProps> = (props) => {
    if (!props.visible) return null;
    return (
        <Modal
            visible={props.visible}
            transparent
            animationType="fade"
            onRequestClose={props.onClose}
        >
            <SupplierFormModalInner
                key={props.initialSupplier?.id || 'new-supplier'}
                {...props}
            />
        </Modal>
    );
};

function parseCommaTokens(raw: string): string[] {
    return raw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
}

function toggleCommaToken(raw: string, token: string): string {
    const existing = parseCommaTokens(raw);
    const exists = existing.some((item) => item.toLowerCase() === token.toLowerCase());
    const next = exists
        ? existing.filter((item) => item.toLowerCase() !== token.toLowerCase())
        : [...existing, token];
    return next.join(', ');
}

const SupplierFormModalInner: React.FC<SupplierFormModalProps> = ({
    initialSupplier,
    onClose,
    onSaved,
}) => {
    const { width, height } = useWindowDimensions();
    const isTwoCol = width >= 860;
    const isCompact = width < 640;
    const isEditing = Boolean(initialSupplier?.id);
    const modalHeight = Math.min(height * 0.92, 860);

    const [code, setCode] = useState(initialSupplier?.code || '');
    const [name, setName] = useState(initialSupplier?.name || '');
    const [tradeName, setTradeName] = useState(initialSupplier?.trade_name || '');
    const [supplierType, setSupplierType] = useState<SupplierType>(
        initialSupplier?.supplier_type || 'fabric_house'
    );
    const [defaultCurrency, setDefaultCurrency] = useState<SupplierCurrency>(
        initialSupplier?.default_currency || 'COP'
    );
    const [isPreferred, setIsPreferred] = useState(Boolean(initialSupplier?.is_preferred));
    const [contactName, setContactName] = useState(initialSupplier?.contact_name || '');
    const [email, setEmail] = useState(initialSupplier?.email || '');
    const [phone, setPhone] = useState(initialSupplier?.phone || '');
    const [whatsapp, setWhatsapp] = useState(initialSupplier?.whatsapp || '');
    const [website, setWebsite] = useState(initialSupplier?.website || '');
    const [city, setCity] = useState(initialSupplier?.city || '');
    const [country, setCountry] = useState(initialSupplier?.country || 'Colombia');
    const [address, setAddress] = useState(initialSupplier?.address || '');
    const [leadTimeDays, setLeadTimeDays] = useState(
        initialSupplier?.lead_time_days !== null &&
            initialSupplier?.lead_time_days !== undefined
            ? String(initialSupplier.lead_time_days)
            : ''
    );
    const [minOrderPolicy, setMinOrderPolicy] = useState(
        initialSupplier?.min_order_policy || ''
    );
    const [paymentTerms, setPaymentTerms] = useState(initialSupplier?.payment_terms || '');
    const [taxId, setTaxId] = useState(initialSupplier?.tax_id || '');
    const [tagsInput, setTagsInput] = useState(
        (initialSupplier?.specialty_tags || []).join(', ')
    );
    const [notes, setNotes] = useState(initialSupplier?.notes || '');
    const [storagePath, setStoragePath] = useState<string | null>(
        initialSupplier?.storage_path || null
    );
    const [previewSignedUrl, setPreviewSignedUrl] = useState<string | null>(null);
    const [tempUploadedPath, setTempUploadedPath] = useState<string | null>(null);

    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        const pathToSign = initialSupplier?.storage_path;
        if (!pathToSign) return;
        let active = true;
        createCommercialAssetSignedUrl(pathToSign).then((res) => {
            if (active && res.data) {
                setPreviewSignedUrl(res.data);
            }
        });
        return () => {
            active = false;
        };
    }, [initialSupplier?.storage_path]);

    const handlePickLogo = async () => {
        setFormError(null);
        setUploadingPhoto(true);
        const res = await pickAndUploadCommercialAssetImage({
            scope: 'suppliers',
            entityId: initialSupplier?.id || null,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.85,
        });
        setUploadingPhoto(false);

        if (res.cancelled) return;
        if (res.error || !res.data) {
            setFormError(res.error || 'No fue posible subir el logotipo o tarjeta.');
            return;
        }

        if (tempUploadedPath && tempUploadedPath !== res.data.storagePath) {
            await removeCommercialAsset(tempUploadedPath);
        }

        setStoragePath(res.data.storagePath);
        setPreviewSignedUrl(res.data.signedUrl);
        setTempUploadedPath(res.data.storagePath);
    };

    const handleClearLogo = async () => {
        if (tempUploadedPath && tempUploadedPath === storagePath) {
            await removeCommercialAsset(tempUploadedPath);
            setTempUploadedPath(null);
        }
        setStoragePath(null);
        setPreviewSignedUrl(null);
    };

    const handleCancel = async () => {
        if (tempUploadedPath && tempUploadedPath !== initialSupplier?.storage_path) {
            await removeCommercialAsset(tempUploadedPath);
        }
        onClose();
    };

    const handleSave = async () => {
        setFormError(null);
        if (!name.trim()) {
            setFormError('El nombre del proveedor es obligatorio.');
            return;
        }

        const parsedLead = leadTimeDays.trim() ? Number(leadTimeDays.trim()) : null;
        if (parsedLead !== null && (!Number.isFinite(parsedLead) || parsedLead < 0)) {
            setFormError('El tiempo de entrega en días debe ser un número mayor o igual a 0.');
            return;
        }

        const specialtyTags = parseCommaTokens(tagsInput);

        const dto: CreateSupplierDTO = {
            code: code.trim() || null,
            name: name.trim(),
            trade_name: tradeName.trim() || null,
            supplier_type: supplierType,
            default_currency: defaultCurrency,
            is_preferred: isPreferred,
            contact_name: contactName.trim() || null,
            email: email.trim() || null,
            phone: phone.trim() || null,
            whatsapp: whatsapp.trim() || null,
            website: website.trim() || null,
            city: city.trim() || null,
            country: country.trim() || 'Colombia',
            address: address.trim() || null,
            lead_time_days: parsedLead !== null ? Math.round(parsedLead) : null,
            min_order_policy: minOrderPolicy.trim() || null,
            payment_terms: paymentTerms.trim() || null,
            tax_id: taxId.trim() || null,
            specialty_tags: specialtyTags,
            storage_path: storagePath,
            notes: notes.trim() || null,
        };

        const initialSavedPath = initialSupplier?.storage_path || null;
        setSaving(true);
        const res =
            isEditing && initialSupplier
                ? await updateSupplier(initialSupplier.id, dto)
                : await createSupplier(dto);
        setSaving(false);

        if (res.error || !res.data) {
            setFormError(res.error || 'No fue posible guardar el proveedor.');
            return;
        }

        const nextSavedPath = res.data.storage_path || null;
        if (isEditing && initialSavedPath && initialSavedPath !== nextSavedPath) {
            await cleanupUnusedCommercialAsset(initialSavedPath, { supplierId: res.data.id });
        }

        setTempUploadedPath(null);
        onSaved(res.data);
        onClose();
    };

    const activeTags = parseCommaTokens(tagsInput);
    const previewLocation = [city.trim(), country.trim()].filter(Boolean).join(', ');

    return (
        <View style={styles.modalOverlay}>
            <View
                style={[
                    local.modalShell,
                    { maxWidth: isTwoCol ? 1040 : 760, height: modalHeight, maxHeight: '92%' },
                ]}
            >
                {/* Cabecera Obsidian & Champagne Gold */}
                <View style={local.obsidianHeader}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                        <Text style={local.eyebrowGold}>
                            ✦ DIRECTORIO PRIVADO M05 · ALTA ASISTIDA
                        </Text>
                        <Text style={local.headerTitle}>
                            {isEditing ? 'Editar Casa Textil / Proveedor' : 'Registrar Casa Textil / Proveedor'}
                        </Text>
                        <Text style={local.headerSubtitle}>
                            Sugerencias rápidas de ciudad, moneda, tiempos de entrega y especialidad para registrar con mínima escritura.
                        </Text>
                    </View>
                    <TouchableOpacity onPress={handleCancel} style={local.closeBtnDark} activeOpacity={0.7}>
                        <Text style={{ color: '#F8F2E9', fontSize: 14, fontWeight: '700' }}>✕</Text>
                    </TouchableOpacity>
                </View>

                <ScrollView
                    style={{ flex: 1 }}
                    showsVerticalScrollIndicator={true}
                    contentContainerStyle={{ padding: isCompact ? 14 : 20, gap: 16 }}
                >
                    {formError ? (
                        <View style={local.errorBanner}>
                            <Text style={{ color: colors.error, fontSize: 12, fontWeight: '600' }}>
                                ⚠ {formError}
                            </Text>
                        </View>
                    ) : null}

                    <View style={{ flexDirection: isTwoCol ? 'row' : 'column', gap: 18, alignItems: 'flex-start' }}>
                        {/* Columna izquierda: Vista previa en vivo */}
                        <View style={[local.previewColumn, isTwoCol ? { width: 320 } : { width: '100%' }]}>
                            <Text style={local.previewEyebrow}>VISTA PREVIA EN DIRECTORIO</Text>

                            <View style={local.previewCard}>
                                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                                    <View style={local.logoFrame}>
                                        {previewSignedUrl ? (
                                            <Image
                                                source={{ uri: previewSignedUrl }}
                                                style={{ width: '100%', height: '100%' }}
                                                resizeMode="cover"
                                            />
                                        ) : (
                                            <Text style={{ fontFamily: 'serif', fontSize: 24, color: '#C5A880', fontWeight: '700' }}>
                                                {name.trim() ? name.trim().charAt(0).toUpperCase() : '✦'}
                                            </Text>
                                        )}
                                    </View>

                                    <View style={{ flex: 1 }}>
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                                            <View style={local.previewBadgeDark}>
                                                <Text style={local.previewBadgeDarkText}>
                                                    {SUPPLIER_TYPE_LABELS[supplierType]}
                                                </Text>
                                            </View>
                                            <View style={local.previewBadgeGold}>
                                                <Text style={local.previewBadgeGoldText}>{defaultCurrency}</Text>
                                            </View>
                                            {isPreferred ? (
                                                <View style={[local.previewBadgeGold, { backgroundColor: '#171411' }]}>
                                                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#E6C999' }}>
                                                        ★ PREFERIDO
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <Text style={local.previewTitle} numberOfLines={2}>
                                            {name.trim() || 'Nombre de la Casa Textil'}
                                        </Text>
                                        <Text style={local.previewMeta} numberOfLines={1}>
                                            {code.trim() || 'Código sugerido automático'}
                                        </Text>
                                    </View>
                                </View>

                                <View style={local.previewDivider} />

                                <View style={{ gap: 5 }}>
                                    <Text style={local.previewInfoLine}>
                                        📍 {previewLocation || 'Ciudad / País por definir'}
                                    </Text>
                                    <Text style={local.previewInfoLine}>
                                        ⏱ Entrega: {leadTimeDays.trim() ? `${leadTimeDays.trim()} días` : 'Por definir'}
                                        {minOrderPolicy.trim() ? ` · ${minOrderPolicy.trim()}` : ''}
                                    </Text>
                                    <Text style={local.previewInfoLine}>
                                        💳 Pago: {paymentTerms.trim() || 'Sin condición especificada'}
                                    </Text>
                                    {contactName.trim() || whatsapp.trim() || email.trim() ? (
                                        <Text style={local.previewInfoLine} numberOfLines={2}>
                                            👤 {[contactName.trim(), whatsapp.trim() || phone.trim(), email.trim()]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </Text>
                                    ) : null}
                                </View>

                                {activeTags.length > 0 ? (
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 10 }}>
                                        {activeTags.slice(0, 5).map((tag) => (
                                            <View key={tag} style={local.previewTag}>
                                                <Text style={local.previewTagText}>#{tag}</Text>
                                            </View>
                                        ))}
                                    </View>
                                ) : null}

                                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                                    <TouchableOpacity
                                        style={styles.secondaryOutlineBtn}
                                        onPress={handlePickLogo}
                                        disabled={uploadingPhoto || saving}
                                    >
                                        {uploadingPhoto ? (
                                            <ActivityIndicator size="small" color={colors.atelierBlack} />
                                        ) : (
                                            <Text style={styles.secondaryOutlineBtnText}>
                                                {storagePath ? '↻ Cambiar Logotipo' : '+ Subir Logotipo'}
                                            </Text>
                                        )}
                                    </TouchableOpacity>
                                    {storagePath ? (
                                        <TouchableOpacity
                                            style={styles.secondaryOutlineBtn}
                                            onPress={handleClearLogo}
                                            disabled={uploadingPhoto || saving}
                                        >
                                            <Text style={[styles.secondaryOutlineBtnText, { color: colors.error }]}>
                                                Quitar
                                            </Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>
                            </View>
                        </View>

                        {/* Columna derecha: Formulario asistido */}
                        <View style={{ flex: 1, width: '100%', gap: 14 }}>
                            {/* Bloque 1: Identidad & Tipo */}
                            <View style={local.formSectionCard}>
                                <Text style={local.sectionTitle}>1. Identidad & Especialidad</Text>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Nombre del Proveedor *</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: Taroni Seta Como / El Encanto"
                                            placeholderTextColor={colors.textMuted}
                                            value={name}
                                            onChangeText={setName}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, { flex: 1 }]}>
                                        <View style={local.labelWithActionRow}>
                                            <Text style={[styles.formLabel, { marginBottom: 0 }]}>Código Interno</Text>
                                            <TouchableOpacity
                                                style={local.suggestBtn}
                                                onPress={() => setCode(suggestSupplierCode(name, city))}
                                            >
                                                <Text style={local.suggestBtnText}>⚡ Sugerir código</Text>
                                            </TouchableOpacity>
                                        </View>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: PROV-COMO-01"
                                            placeholderTextColor={colors.textMuted}
                                            value={code}
                                            onChangeText={setCode}
                                            autoCapitalize="characters"
                                        />
                                    </View>
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Especialidad del Proveedor</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        {SUPPLIER_TYPE_OPTIONS.map((opt) => {
                                            const active = supplierType === opt.id;
                                            return (
                                                <TouchableOpacity
                                                    key={opt.id}
                                                    style={[styles.chipBtn, active && styles.chipBtnActive]}
                                                    onPress={() => setSupplierType(opt.id)}
                                                >
                                                    <Text style={[styles.chipBtnText, active && styles.chipBtnTextActive]}>
                                                        {opt.label}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Moneda Predeterminada</Text>
                                        <View style={{ flexDirection: 'row', gap: 8 }}>
                                            {SUPPLIER_CURRENCIES.map((cur) => {
                                                const active = defaultCurrency === cur;
                                                return (
                                                    <TouchableOpacity
                                                        key={cur}
                                                        style={[styles.chipBtn, active && styles.chipBtnActive]}
                                                        onPress={() => setDefaultCurrency(cur)}
                                                    >
                                                        <Text style={[styles.chipBtnText, active && styles.chipBtnTextActive]}>
                                                            {cur}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>

                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Casa Preferida de Autor</Text>
                                        <TouchableOpacity
                                            style={[
                                                styles.chipBtn,
                                                isPreferred && {
                                                    backgroundColor: '#FFF8E7',
                                                    borderColor: colors.champagneGold,
                                                },
                                            ]}
                                            onPress={() => setIsPreferred(!isPreferred)}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipBtnText,
                                                    isPreferred && { color: colors.atelierBlack, fontWeight: '700' },
                                                ]}
                                            >
                                                {isPreferred
                                                    ? '★ Casa Preferida del Atelier'
                                                    : '☆ Marcar como Preferida'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Razón Social (Opcional)</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Opcional"
                                            placeholderTextColor={colors.textMuted}
                                            value={tradeName}
                                            onChangeText={setTradeName}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>NIT / Tax ID (Opcional)</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Opcional"
                                            placeholderTextColor={colors.textMuted}
                                            value={taxId}
                                            onChangeText={setTaxId}
                                        />
                                    </View>
                                </View>
                            </View>

                            {/* Bloque 2: Ubicación y Moneda Automática */}
                            <View style={local.formSectionCard}>
                                <Text style={local.sectionTitle}>2. Ubicación (Autocompleta País y Moneda)</Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                                    {SUPPLIER_LOCATION_PRESETS.map((loc) => {
                                        const active =
                                            city.trim().toLowerCase() === loc.city.toLowerCase() &&
                                            country.trim().toLowerCase() === loc.country.toLowerCase();
                                        return (
                                            <TouchableOpacity
                                                key={loc.label}
                                                style={[local.presetChip, active && local.presetChipActive]}
                                                onPress={() => {
                                                    setCity(loc.city);
                                                    setCountry(loc.country);
                                                    setDefaultCurrency(loc.currency);
                                                }}
                                            >
                                                <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                    {loc.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Ciudad</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: Bogotá"
                                            placeholderTextColor={colors.textMuted}
                                            value={city}
                                            onChangeText={setCity}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>País</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Colombia"
                                            placeholderTextColor={colors.textMuted}
                                            value={country}
                                            onChangeText={setCountry}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Dirección / Showroom</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Calle / Zona textil"
                                            placeholderTextColor={colors.textMuted}
                                            value={address}
                                            onChangeText={setAddress}
                                        />
                                    </View>
                                </View>
                            </View>

                            {/* Bloque 3: Contacto Directo */}
                            <View style={local.formSectionCard}>
                                <Text style={local.sectionTitle}>3. Contacto y Asesor Comercial</Text>
                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Persona de Contacto</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Nombre asesor"
                                            placeholderTextColor={colors.textMuted}
                                            value={contactName}
                                            onChangeText={setContactName}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Correo Electrónico</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="ventas@casatextil.com"
                                            placeholderTextColor={colors.textMuted}
                                            value={email}
                                            onChangeText={setEmail}
                                            keyboardType="email-address"
                                            autoCapitalize="none"
                                        />
                                    </View>
                                </View>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Teléfono</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="+57 601..."
                                            placeholderTextColor={colors.textMuted}
                                            value={phone}
                                            onChangeText={setPhone}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>WhatsApp Directo</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="+57 300..."
                                            placeholderTextColor={colors.textMuted}
                                            value={whatsapp}
                                            onChangeText={setWhatsapp}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Sitio Web / Catálogo</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="https://..."
                                            placeholderTextColor={colors.textMuted}
                                            value={website}
                                            onChangeText={setWebsite}
                                            autoCapitalize="none"
                                        />
                                    </View>
                                </View>
                            </View>

                            {/* Bloque 4: Condiciones Comerciales & Especialidades con Sugerencias */}
                            <View style={local.formSectionCard}>
                                <Text style={local.sectionTitle}>4. Condiciones y Etiquetas en 1 Clic</Text>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Tiempo de Entrega (Días)</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {SUPPLIER_LEAD_TIME_PRESETS.map((p) => {
                                            const active = leadTimeDays.trim() === p.days;
                                            return (
                                                <TouchableOpacity
                                                    key={p.label}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() => setLeadTimeDays(p.days)}
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {p.label}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="Ej: 4"
                                        placeholderTextColor={colors.textMuted}
                                        value={leadTimeDays}
                                        onChangeText={setLeadTimeDays}
                                        keyboardType="numeric"
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Política Pedido Mínimo</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {SUPPLIER_MIN_ORDER_PRESETS.map((opt) => {
                                            const active = minOrderPolicy.trim() === opt;
                                            return (
                                                <TouchableOpacity
                                                    key={opt}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() => setMinOrderPolicy(opt)}
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {opt}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="O escribe una política personalizada..."
                                        placeholderTextColor={colors.textMuted}
                                        value={minOrderPolicy}
                                        onChangeText={setMinOrderPolicy}
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Condiciones de Pago</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {SUPPLIER_PAYMENT_TERMS_PRESETS.map((opt) => {
                                            const active = paymentTerms.trim() === opt;
                                            return (
                                                <TouchableOpacity
                                                    key={opt}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() => setPaymentTerms(opt)}
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {opt}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="O escribe otra condición comercial..."
                                        placeholderTextColor={colors.textMuted}
                                        value={paymentTerms}
                                        onChangeText={setPaymentTerms}
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Etiquetas de Especialidad (toca para activar)</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {SUPPLIER_SPECIALTY_TAG_SUGGESTIONS.map((tag) => {
                                            const active = activeTags.some(
                                                (t) => t.toLowerCase() === tag.toLowerCase()
                                            );
                                            return (
                                                <TouchableOpacity
                                                    key={tag}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() =>
                                                        setTagsInput((prev) => toggleCommaToken(prev, tag))
                                                    }
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {active ? `✓ ${tag}` : `+ ${tag}`}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="Sedas Naturales, Encajes Franceses..."
                                        placeholderTextColor={colors.textMuted}
                                        value={tagsInput}
                                        onChangeText={setTagsInput}
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Notas Comerciales</Text>
                                    <TextInput
                                        style={[styles.formInput, { minHeight: 68, textAlignVertical: 'top' }]}
                                        placeholder="Descuentos por volumen, horarios de despacho, representante en Bogotá..."
                                        placeholderTextColor={colors.textMuted}
                                        value={notes}
                                        onChangeText={setNotes}
                                        multiline
                                    />
                                </View>
                            </View>
                        </View>
                    </View>
                </ScrollView>

                {/* Pie fijo */}
                <View style={local.modalFooter}>
                    <TouchableOpacity
                        style={styles.secondaryOutlineBtn}
                        onPress={handleCancel}
                        disabled={saving || uploadingPhoto}
                    >
                        <Text style={styles.secondaryOutlineBtnText}>Cancelar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.primaryGoldBtn, (saving || uploadingPhoto) && { opacity: 0.65 }]}
                        onPress={handleSave}
                        disabled={saving || uploadingPhoto}
                    >
                        {saving ? (
                            <ActivityIndicator size="small" color={colors.atelierBlack} />
                        ) : (
                            <Text style={styles.primaryGoldBtnText}>
                                {isEditing ? '✓ Guardar Cambios' : '✓ Guardar Proveedor'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
};

const local = StyleSheet.create({
    modalShell: {
        width: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.sand,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.28,
        shadowRadius: 24,
        elevation: 10,
    },
    obsidianHeader: {
        backgroundColor: '#171411',
        paddingHorizontal: 20,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.35)',
    },
    eyebrowGold: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#C5A880',
        marginBottom: 4,
    },
    headerTitle: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    headerSubtitle: {
        fontSize: 12,
        color: '#C9BEB0',
        marginTop: 3,
    },
    closeBtnDark: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(248, 242, 233, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    errorBanner: {
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        padding: 12,
        borderRadius: 10,
    },
    previewColumn: {
        backgroundColor: '#F8F2E9',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 14,
    },
    previewEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.bronze,
        marginBottom: 10,
    },
    previewCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 14,
    },
    logoFrame: {
        width: 60,
        height: 60,
        borderRadius: 12,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C5A880',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    previewBadgeDark: {
        backgroundColor: '#171411',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 5,
    },
    previewBadgeDarkText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    previewBadgeGold: {
        backgroundColor: '#F6ECD8',
        borderWidth: 1,
        borderColor: '#D4B686',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 5,
    },
    previewBadgeGoldText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#7B5B2D',
    },
    previewTitle: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    previewMeta: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    previewDivider: {
        height: 1,
        backgroundColor: '#EFECE6',
        marginVertical: 10,
    },
    previewInfoLine: {
        fontSize: 11,
        color: colors.textSecondary,
        lineHeight: 16,
    },
    previewTag: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    previewTagText: {
        fontSize: 10,
        fontWeight: '600',
        color: colors.bronze,
    },
    formSectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#EBE4D8',
        padding: 14,
    },
    sectionTitle: {
        fontFamily: 'serif',
        fontSize: 15,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginBottom: 12,
    },
    labelWithActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
        gap: 6,
    },
    suggestBtn: {
        backgroundColor: '#FAF3E6',
        borderWidth: 1,
        borderColor: '#D6B987',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    suggestBtnText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#7B5B2D',
    },
    presetChip: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    presetChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    presetChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#5C5248',
    },
    presetChipTextActive: {
        color: '#F8F2E9',
    },
    modalFooter: {
        paddingHorizontal: 20,
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: '#ECE6DC',
        backgroundColor: '#FAF8F5',
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
    },
});
