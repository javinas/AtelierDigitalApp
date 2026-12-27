// ==============================================================================
// ATELIER DIGITAL — MÓDULO 05: MODAL DE CREACIÓN / EDICIÓN DE MATERIALES
// Archivo: src/components/commercial/MaterialFormModal.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    Platform,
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
    CANONICAL_MATERIAL_UNITS,
    CreateMaterialDTO,
    MaterialCategory,
    MaterialDrapeProfile,
    MaterialItem,
    MaterialUnit,
} from '../../types/commercial';
import {
    cleanupUnusedCommercialAsset,
    createCommercialAssetSignedUrl,
    createMaterial,
    pickAndUploadCommercialAssetImage,
    removeCommercialAsset,
    updateMaterial,
} from '../../services/commercialService';
import { colors } from '../../theme/colors';
import { commercialStyles as styles } from './commercialStyles';
import {
    MATERIAL_CATEGORY_LABELS,
    MATERIAL_CATEGORY_OPTIONS,
    MATERIAL_DRAPE_LABELS,
    MATERIAL_DRAPE_OPTIONS,
    MATERIAL_UNIT_LABELS,
    formatMaterialMoney,
    getSwatchContrastTextColor,
    isValidHexColor,
} from './materialLabels';
import {
    HAUTE_COUTURE_COLOR_SWATCHES,
    MATERIAL_CARE_SUGGESTIONS,
    MATERIAL_COMPOSITION_SUGGESTIONS,
    MATERIAL_MIN_PURCHASE_SUGGESTIONS,
    MATERIAL_NOTES_SUGGESTIONS,
    MATERIAL_TAG_SUGGESTIONS,
    MATERIAL_WEIGHT_SUGGESTIONS,
    MATERIAL_WIDTH_SUGGESTIONS,
    suggestMaterialSku,
} from './materialPresets';
import { AtelierAiCopilotBar } from '../ai/AtelierAiCopilotBar';
import { parseMaterialWithAi } from '../../services/atelierAiCopilotService';
import {
    MaterialAiProposal,
    mergeUniqueTags,
} from '../../utils/atelierAiCopilotHelpers';

export interface MaterialFormModalProps {
    visible: boolean;
    initialMaterial?: MaterialItem | null;
    suppliers: AtelierSupplier[];
    onClose: () => void;
    onSaved: (material: MaterialItem) => void;
}

export const MaterialFormModal: React.FC<MaterialFormModalProps> = (props) => {
    if (!props.visible) return null;
    return (
        <Modal
            visible={props.visible}
            transparent
            animationType="fade"
            onRequestClose={props.onClose}
        >
            <MaterialFormModalInner
                key={props.initialMaterial?.id || 'new-material'}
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

function normalizePickerHex(raw: string): string {
    const trimmed = raw.trim();
    if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase();
    if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
        const s = trimmed.slice(1);
        return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`.toUpperCase();
    }
    return '#C5A880';
}

const MaterialFormModalInner: React.FC<MaterialFormModalProps> = ({
    initialMaterial,
    suppliers,
    onClose,
    onSaved,
}) => {
    const { width, height } = useWindowDimensions();
    const isTwoCol = width >= 900;
    const isCompact = width < 640;
    const isEditing = Boolean(initialMaterial?.id);
    const modalHeight = Math.min(height * 0.92, 880);

    const [name, setName] = useState(initialMaterial?.name || '');
    const [skuCode, setSkuCode] = useState(initialMaterial?.sku_code || '');
    const [category, setCategory] = useState<MaterialCategory>(
        initialMaterial?.category || 'fabric'
    );
    const [unit, setUnit] = useState<MaterialUnit>(initialMaterial?.unit || 'm');
    const [unitPriceCop, setUnitPriceCop] = useState(
        initialMaterial?.unit_price !== undefined && initialMaterial?.unit_price !== null
            ? String(initialMaterial.unit_price)
            : ''
    );
    const [unitPriceUsd, setUnitPriceUsd] = useState(
        initialMaterial?.unit_price_usd !== undefined && initialMaterial?.unit_price_usd !== null
            ? String(initialMaterial.unit_price_usd)
            : ''
    );
    const [minPurchaseUnit, setMinPurchaseUnit] = useState(
        String(initialMaterial?.min_purchase_unit ?? 1.0)
    );
    const [initialStock, setInitialStock] = useState(
        String(initialMaterial?.current_stock ?? 0)
    );
    const [supplierId, setSupplierId] = useState<string | null>(
        initialMaterial?.supplier_id || null
    );
    const [supplierName, setSupplierName] = useState(initialMaterial?.supplier_name || '');
    const [supplierRef, setSupplierRef] = useState(initialMaterial?.supplier_ref || '');
    const [composition, setComposition] = useState(initialMaterial?.composition || '');
    const [widthCm, setWidthCm] = useState(
        initialMaterial?.width_cm !== null && initialMaterial?.width_cm !== undefined
            ? String(initialMaterial.width_cm)
            : ''
    );
    const [weightGsm, setWeightGsm] = useState(
        initialMaterial?.weight_gsm !== null && initialMaterial?.weight_gsm !== undefined
            ? String(initialMaterial.weight_gsm)
            : ''
    );
    const [drapeProfile, setDrapeProfile] = useState<MaterialDrapeProfile | null>(
        initialMaterial?.drape_profile || null
    );
    const [colorName, setColorName] = useState(initialMaterial?.color_name || '');
    const [colorCode, setColorCode] = useState(initialMaterial?.color_code || '');
    const [careInstructions, setCareInstructions] = useState(
        initialMaterial?.care_instructions || ''
    );
    const [tagsInput, setTagsInput] = useState((initialMaterial?.tags || []).join(', '));
    const [notes, setNotes] = useState(initialMaterial?.notes || '');
    const [storagePath, setStoragePath] = useState<string | null>(
        initialMaterial?.storage_path || null
    );
    const [aiMatBusy, setAiMatBusy] = useState(false);
    const [aiMatError, setAiMatError] = useState<string | null>(null);
    const [aiMatProposal, setAiMatProposal] = useState<MaterialAiProposal | null>(null);
    const [legacyPhotoUrl, setLegacyPhotoUrl] = useState<string | null>(
        initialMaterial?.photo_url || null
    );
    const [previewSignedUrl, setPreviewSignedUrl] = useState<string | null>(null);
    const [tempUploadedPath, setTempUploadedPath] = useState<string | null>(null);

    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        const pathToSign = initialMaterial?.storage_path;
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
    }, [initialMaterial?.storage_path]);

    const handleSelectSupplier = (selected: AtelierSupplier | null) => {
        if (!selected) {
            setSupplierId(null);
            return;
        }
        const prevSelected = suppliers.find((s) => s.id === supplierId);
        setSupplierId(selected.id);
        if (!supplierName.trim() || (prevSelected && supplierName.trim() === prevSelected.name)) {
            setSupplierName(selected.name);
        }
    };

    const handlePickPhoto = async () => {
        setFormError(null);
        setUploadingPhoto(true);
        const res = await pickAndUploadCommercialAssetImage({
            scope: 'materials',
            entityId: initialMaterial?.id || null,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.85,
        });
        setUploadingPhoto(false);

        if (res.cancelled) return;
        if (res.error || !res.data) {
            setFormError(res.error || 'No fue posible subir la muestra fotográfica.');
            return;
        }

        if (tempUploadedPath && tempUploadedPath !== res.data.storagePath) {
            await removeCommercialAsset(tempUploadedPath);
        }

        setStoragePath(res.data.storagePath);
        setPreviewSignedUrl(res.data.signedUrl);
        setTempUploadedPath(res.data.storagePath);
    };

    const handleClearPhoto = async () => {
        if (tempUploadedPath && tempUploadedPath === storagePath) {
            await removeCommercialAsset(tempUploadedPath);
            setTempUploadedPath(null);
        }
        setStoragePath(null);
        setLegacyPhotoUrl(null);
        setPreviewSignedUrl(null);
    };

    const handleCancel = async () => {
        if (tempUploadedPath && tempUploadedPath !== initialMaterial?.storage_path) {
            await removeCommercialAsset(tempUploadedPath);
        }
        onClose();
    };

    const handleSave = async () => {
        setFormError(null);
        if (!name.trim()) {
            setFormError('El nombre del material o tela es obligatorio.');
            return;
        }
        if (!unitPriceCop.trim() && !unitPriceUsd.trim()) {
            setFormError('Ingrese al menos un precio unitario en COP o en USD.');
            return;
        }

        const parsedCop = unitPriceCop.trim() ? Number(unitPriceCop.replace(/,/g, '.')) : 0;
        const parsedUsd = unitPriceUsd.trim() ? Number(unitPriceUsd.replace(/,/g, '.')) : 0;
        const parsedMin = minPurchaseUnit.trim() ? Number(minPurchaseUnit.replace(/,/g, '.')) : 1.0;
        const parsedStock = initialStock.trim() ? Number(initialStock.replace(/,/g, '.')) : 0;
        const parsedWidth = widthCm.trim() ? Number(widthCm.replace(/,/g, '.')) : null;
        const parsedGsm = weightGsm.trim() ? Number(weightGsm.replace(/,/g, '.')) : null;

        if (!Number.isFinite(parsedCop) || parsedCop < 0) {
            setFormError('El precio unitario en COP debe ser mayor o igual a 0.');
            return;
        }
        if (!Number.isFinite(parsedUsd) || parsedUsd < 0) {
            setFormError('El precio unitario en USD debe ser mayor o igual a 0.');
            return;
        }
        if (!Number.isFinite(parsedMin) || parsedMin < 0) {
            setFormError('La compra mínima debe ser mayor o igual a 0.');
            return;
        }
        if (!isEditing && (!Number.isFinite(parsedStock) || parsedStock < 0)) {
            setFormError('El stock inicial debe ser mayor o igual a 0.');
            return;
        }
        if (parsedWidth !== null && (!Number.isFinite(parsedWidth) || parsedWidth < 0)) {
            setFormError('El ancho (cm) debe ser un valor numérico válido >= 0.');
            return;
        }
        if (parsedGsm !== null && (!Number.isFinite(parsedGsm) || parsedGsm < 0)) {
            setFormError('El gramaje (gr/m²) debe ser un valor numérico válido >= 0.');
            return;
        }

        const parsedTags = parseCommaTokens(tagsInput);

        const basePayload: CreateMaterialDTO = {
            name: name.trim(),
            sku_code: skuCode.trim() || null,
            category,
            unit,
            unit_price: parsedCop,
            unit_price_usd: parsedUsd,
            min_purchase_unit: parsedMin,
            supplier_id: supplierId,
            supplier_name: supplierName.trim() || null,
            supplier_ref: supplierRef.trim() || null,
            composition: composition.trim() || null,
            width_cm: parsedWidth,
            weight_gsm: parsedGsm,
            drape_profile: drapeProfile,
            color_name: colorName.trim() || null,
            color_code: colorCode.trim() || null,
            care_instructions: careInstructions.trim() || null,
            storage_path: storagePath,
            photo_url: legacyPhotoUrl,
            tags: parsedTags,
            notes: notes.trim() || null,
        };

        if (!isEditing) {
            basePayload.current_stock = parsedStock;
        }

        const initialSavedPath = initialMaterial?.storage_path || null;
        setSaving(true);
        const res =
            isEditing && initialMaterial
                ? await updateMaterial(initialMaterial.id, basePayload)
                : await createMaterial(basePayload);
        setSaving(false);

        if (res.error || !res.data) {
            setFormError(res.error || 'No fue posible guardar el material.');
            return;
        }

        const nextSavedPath = res.data.storage_path || null;
        if (isEditing && initialSavedPath && initialSavedPath !== nextSavedPath) {
            await cleanupUnusedCommercialAsset(initialSavedPath, { materialId: res.data.id });
        }

        setTempUploadedPath(null);
        onSaved(res.data);
        onClose();
    };

    const resolvedPhotoUri = previewSignedUrl || legacyPhotoUrl;
    const activeSuppliers = suppliers.filter((s) => s.is_active || s.id === supplierId);
    const hasValidHex = isValidHexColor(colorCode);
    const previewHex = hasValidHex ? colorCode.trim().toUpperCase() : '#E6D9C8';
    const previewHexContrast = getSwatchContrastTextColor(previewHex);
    const activeTags = parseCommaTokens(tagsInput);

    const previewCopNum = Number(unitPriceCop.replace(/,/g, '.')) || 0;
    const previewUsdNum = Number(unitPriceUsd.replace(/,/g, '.')) || 0;

    return (
        <View style={styles.modalOverlay}>
            <View
                style={[
                    local.modalShell,
                    { maxWidth: isTwoCol ? 1100 : 800, height: modalHeight, maxHeight: '92%' },
                ]}
            >
                {/* Cabecera Obsidian */}
                <View style={local.obsidianHeader}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                        <Text style={local.eyebrowGold}>
                            ✦ CATÁLOGO TEXTIL M05 · FICHA VISUAL DE AUTOR
                        </Text>
                        <Text style={local.headerTitle}>
                            {isEditing ? 'Editar Material / Insumo' : 'Registrar Material / Insumo'}
                        </Text>
                        <Text style={local.headerSubtitle}>
                            8 categorías, 7 unidades, selector visual de color Pantone/HEX y sugerencias técnicas en 1 clic.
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

                    {/* Copiloto IA M05 (Foto de etiqueta/factura o dictado -> precarga técnica) */}
                    {!isEditing ? (
                        <AtelierAiCopilotBar
                            eyebrow="M05 · TELAS, ETIQUETAS Y FACTURAS"
                            title="Sube foto de etiqueta/factura o dicta el material"
                            placeholder='Ej: "Seda duquesa marfil 100% seda, 140 cm de ancho, 95 mil el metro, caída fluida"'
                            actionLabel="Leer y precargar"
                            allowImage
                            imageButtonLabel="📷 Foto etiqueta / factura"
                            busy={aiMatBusy}
                            errorText={aiMatError}
                            onSubmit={async ({ text, image }) => {
                                setAiMatBusy(true);
                                setAiMatError(null);
                                const res = await parseMaterialWithAi({
                                    text,
                                    imageBase64: image?.base64,
                                    imageMimeType: image?.mimeType,
                                });
                                setAiMatBusy(false);
                                if (!res.ok || !res.data) {
                                    setAiMatError(res.error || 'No se pudo interpretar el material.');
                                    return;
                                }
                                setAiMatProposal(res.data);
                            }}
                        >
                            {aiMatProposal ? (
                                <View
                                    style={{
                                        backgroundColor: '#241F1A',
                                        borderWidth: 1,
                                        borderColor: 'rgba(223, 189, 131, 0.45)',
                                        borderRadius: 8,
                                        padding: 10,
                                        gap: 6,
                                    }}
                                >
                                    <Text style={{ color: '#DFBD83', fontSize: 11, fontWeight: '800' }}>
                                        PROPUESTA · {MATERIAL_CATEGORY_LABELS[aiMatProposal.category]} · {MATERIAL_UNIT_LABELS[aiMatProposal.unit]}
                                    </Text>
                                    <Text style={{ color: '#FAF6EE', fontSize: 13, fontWeight: '700' }}>
                                        {aiMatProposal.name || 'Material sin título'}
                                        {aiMatProposal.unit_price_cop
                                            ? ` · $${Math.round(aiMatProposal.unit_price_cop).toLocaleString('es-CO')} COP`
                                            : ''}
                                    </Text>
                                    <Text style={{ color: '#D8C9B0', fontSize: 11.5 }}>
                                        {[
                                            aiMatProposal.composition,
                                            aiMatProposal.width_cm ? `${aiMatProposal.width_cm} cm` : null,
                                            aiMatProposal.color_name,
                                            aiMatProposal.supplier_name,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ') || 'Sin detalles adicionales'}
                                    </Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                                        <TouchableOpacity
                                            style={{
                                                backgroundColor: '#DFBD83',
                                                borderRadius: 6,
                                                paddingHorizontal: 10,
                                                paddingVertical: 6,
                                            }}
                                            onPress={() => {
                                                if (aiMatProposal.name) setName(aiMatProposal.name);
                                                setCategory(aiMatProposal.category);
                                                setUnit(aiMatProposal.unit);
                                                if (aiMatProposal.unit_price_cop !== null) {
                                                    setUnitPriceCop(String(aiMatProposal.unit_price_cop));
                                                }
                                                if (aiMatProposal.unit_price_usd !== null) {
                                                    setUnitPriceUsd(String(aiMatProposal.unit_price_usd));
                                                }
                                                if (aiMatProposal.composition) setComposition(aiMatProposal.composition);
                                                if (aiMatProposal.width_cm !== null) setWidthCm(String(aiMatProposal.width_cm));
                                                if (aiMatProposal.weight_gsm !== null) setWeightGsm(String(aiMatProposal.weight_gsm));
                                                if (aiMatProposal.drape_profile) setDrapeProfile(aiMatProposal.drape_profile);
                                                if (aiMatProposal.color_name) setColorName(aiMatProposal.color_name);
                                                if (aiMatProposal.color_code) setColorCode(aiMatProposal.color_code);
                                                if (aiMatProposal.care_instructions) {
                                                    setCareInstructions(aiMatProposal.care_instructions);
                                                }
                                                if (aiMatProposal.tags.length > 0) {
                                                    setTagsInput((prev) => mergeUniqueTags(prev, aiMatProposal.tags));
                                                }
                                                if (aiMatProposal.supplier_name) {
                                                    setSupplierName(aiMatProposal.supplier_name);
                                                    const matched = suppliers.find(
                                                        (sp) =>
                                                            sp.name.toLowerCase().trim() ===
                                                            aiMatProposal.supplier_name.toLowerCase().trim(),
                                                    );
                                                    if (matched) setSupplierId(matched.id);
                                                }
                                                if (aiMatProposal.notes) setNotes(aiMatProposal.notes);
                                                setAiMatProposal(null);
                                            }}
                                        >
                                            <Text style={{ color: '#171411', fontSize: 11.5, fontWeight: '800' }}>
                                                ✓ Aplicar al material
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                                            onPress={() => setAiMatProposal(null)}
                                        >
                                            <Text style={{ color: '#D8B4B4', fontSize: 11.5, fontWeight: '700' }}>
                                                Descartar
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : null}
                        </AtelierAiCopilotBar>
                    ) : null}

                    <View style={{ flexDirection: isTwoCol ? 'row' : 'column', gap: 18, alignItems: 'flex-start' }}>
                        {/* Columna izquierda: Muestrario Visual en Vivo */}
                        <View style={[local.previewColumn, isTwoCol ? { width: 340 } : { width: '100%' }]}>
                            <Text style={local.previewEyebrow}>MUESTRARIO EDITORIAL EN VIVO</Text>

                            <View style={local.previewCard}>
                                {/* Área visual superior: Foto subida o bloque color */}
                                <View
                                    style={[
                                        local.swatchHeroBox,
                                        !resolvedPhotoUri && {
                                            backgroundColor: hasValidHex ? previewHex : '#EFE8DC',
                                        },
                                    ]}
                                >
                                    {resolvedPhotoUri ? (
                                        <Image
                                            source={{ uri: resolvedPhotoUri }}
                                            style={{ width: '100%', height: '100%' }}
                                            resizeMode="cover"
                                        />
                                    ) : (
                                        <View style={{ alignItems: 'center', padding: 14 }}>
                                            <Text
                                                style={{
                                                    fontFamily: 'serif',
                                                    fontSize: 22,
                                                    color: hasValidHex ? previewHexContrast : '#8A6A4A',
                                                    fontWeight: '700',
                                                }}
                                            >
                                                {hasValidHex ? previewHex : '✦ SIN MUESTRA'}
                                            </Text>
                                            <Text
                                                style={{
                                                    fontSize: 11,
                                                    color: hasValidHex ? previewHexContrast : colors.textSecondary,
                                                    marginTop: 4,
                                                }}
                                            >
                                                {colorName.trim() || 'Sube foto o elige color abajo'}
                                            </Text>
                                        </View>
                                    )}

                                    <View style={local.heroCategoryPill}>
                                        <Text style={local.heroCategoryPillText}>
                                            {MATERIAL_CATEGORY_LABELS[category]}
                                        </Text>
                                    </View>

                                    {hasValidHex ? (
                                        <View style={local.heroColorBadge}>
                                            <View
                                                style={{
                                                    width: 12,
                                                    height: 12,
                                                    borderRadius: 6,
                                                    backgroundColor: previewHex,
                                                    borderWidth: 1,
                                                    borderColor: 'rgba(255,255,255,0.8)',
                                                }}
                                            />
                                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#FAF8F5' }}>
                                                {previewHex}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>

                                <View style={{ padding: 14 }}>
                                    <Text style={local.previewTitle} numberOfLines={2}>
                                        {name.trim() || 'Nombre del Material o Tela'}
                                    </Text>
                                    <Text style={local.previewMeta}>
                                        {skuCode.trim() ? `SKU: ${skuCode.trim()}` : 'SKU pendiente'}
                                        {drapeProfile ? ` · ${MATERIAL_DRAPE_LABELS[drapeProfile]}` : ''}
                                    </Text>

                                    <View style={local.previewPricingBox}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={local.previewMiniLabel}>TARIFA UNITARIA ({unit})</Text>
                                            <Text style={local.previewPriceMain}>
                                                {previewCopNum > 0
                                                    ? `${formatMaterialMoney(previewCopNum, 'COP')} / ${unit}`
                                                    : previewUsdNum > 0
                                                      ? `${formatMaterialMoney(previewUsdNum, 'USD')} / ${unit}`
                                                      : '$0 COP'}
                                            </Text>
                                            {previewCopNum > 0 && previewUsdNum > 0 ? (
                                                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                                                    {formatMaterialMoney(previewUsdNum, 'USD')} / {unit}
                                                </Text>
                                            ) : null}
                                        </View>
                                        <View style={{ alignItems: 'flex-end' }}>
                                            <Text style={local.previewMiniLabel}>MÍN. COMPRA</Text>
                                            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.atelierBlack }}>
                                                {minPurchaseUnit.trim() || '1'} {unit}
                                            </Text>
                                        </View>
                                    </View>

                                    <Text style={local.previewSpecs}>
                                        {[
                                            composition.trim() || 'Composición por definir',
                                            widthCm.trim() ? `Ancho ${widthCm.trim()} cm` : null,
                                            weightGsm.trim() ? `${weightGsm.trim()} gr/m²` : null,
                                            colorName.trim() ? `Color ${colorName.trim()}` : null,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </Text>

                                    {activeTags.length > 0 ? (
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                                            {activeTags.slice(0, 6).map((t) => (
                                                <View key={t} style={local.previewTag}>
                                                    <Text style={local.previewTagText}>#{t}</Text>
                                                </View>
                                            ))}
                                        </View>
                                    ) : null}

                                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                                        <TouchableOpacity
                                            style={styles.secondaryOutlineBtn}
                                            onPress={handlePickPhoto}
                                            disabled={uploadingPhoto || saving}
                                        >
                                            {uploadingPhoto ? (
                                                <ActivityIndicator size="small" color={colors.atelierBlack} />
                                            ) : (
                                                <Text style={styles.secondaryOutlineBtnText}>
                                                    {resolvedPhotoUri ? '↻ Cambiar Muestra' : '+ Subir Muestra Textil'}
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                        {resolvedPhotoUri ? (
                                            <TouchableOpacity
                                                style={styles.secondaryOutlineBtn}
                                                onPress={handleClearPhoto}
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
                        </View>

                        {/* Columna derecha: Formulario asistido */}
                        <View style={{ flex: 1, width: '100%', gap: 14 }}>
                            {/* Bloque 1: Identificación, Categoría & Unidad */}
                            <View style={local.formSectionCard}>
                                <Text style={local.sectionTitle}>1. Identificación & Clasificación</Text>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, { flex: 2 }]}>
                                        <Text style={styles.formLabel}>Nombre del Material / Tela *</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: Mikado de Seda Natural · Marfil Perla"
                                            placeholderTextColor={colors.textMuted}
                                            value={name}
                                            onChangeText={setName}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, { flex: 1 }]}>
                                        <View style={local.labelWithActionRow}>
                                            <Text style={[styles.formLabel, { marginBottom: 0 }]}>Código SKU</Text>
                                            <TouchableOpacity
                                                style={local.suggestBtn}
                                                onPress={() => setSkuCode(suggestMaterialSku(category, name))}
                                            >
                                                <Text style={local.suggestBtnText}>⚡ Sugerir SKU</Text>
                                            </TouchableOpacity>
                                        </View>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: TELA-MIKA-01"
                                            placeholderTextColor={colors.textMuted}
                                            value={skuCode}
                                            onChangeText={setSkuCode}
                                            autoCapitalize="characters"
                                        />
                                    </View>
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Categoría Canónica *</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        {MATERIAL_CATEGORY_OPTIONS.map((opt) => (
                                            <TouchableOpacity
                                                key={opt.id}
                                                style={[styles.chipBtn, category === opt.id && styles.chipBtnActive]}
                                                onPress={() => setCategory(opt.id)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipBtnText,
                                                        category === opt.id && styles.chipBtnTextActive,
                                                    ]}
                                                >
                                                    {opt.label}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Unidad de Medida *</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        {CANONICAL_MATERIAL_UNITS.map((u) => (
                                            <TouchableOpacity
                                                key={u}
                                                style={[styles.chipBtn, unit === u && styles.chipBtnActive]}
                                                onPress={() => setUnit(u)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipBtnText,
                                                        unit === u && styles.chipBtnTextActive,
                                                    ]}
                                                >
                                                    {MATERIAL_UNIT_LABELS[u]}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            </View>

                            {/* Bloque 2: Tarifas, Mínimo & Proveedor */}
                            <View style={local.formSectionCard}>
                                <Text style={local.sectionTitle}>2. Precios, Mínimo & Proveedor</Text>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Precio Unitario (COP)</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: 185000"
                                            placeholderTextColor={colors.textMuted}
                                            value={unitPriceCop}
                                            onChangeText={setUnitPriceCop}
                                            keyboardType="numeric"
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Precio Unitario (USD)</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: 48.50"
                                            placeholderTextColor={colors.textMuted}
                                            value={unitPriceUsd}
                                            onChangeText={setUnitPriceUsd}
                                            keyboardType="numeric"
                                        />
                                    </View>
                                    {!isEditing ? (
                                        <View style={[styles.formGroup, styles.formCol]}>
                                            <Text style={styles.formLabel}>Stock Inicial ({unit})</Text>
                                            <TextInput
                                                style={styles.formInput}
                                                placeholder="0"
                                                placeholderTextColor={colors.textMuted}
                                                value={initialStock}
                                                onChangeText={setInitialStock}
                                                keyboardType="numeric"
                                            />
                                        </View>
                                    ) : (
                                        <View style={[styles.formGroup, styles.formCol]}>
                                            <Text style={styles.formLabel}>Stock Actual (solo bitácora)</Text>
                                            <TextInput
                                                style={[styles.formInput, styles.formInputDisabled]}
                                                value={`${initialStock} ${unit}`}
                                                editable={false}
                                            />
                                        </View>
                                    )}
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Mínimo de Compra ({unit})</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {MATERIAL_MIN_PURCHASE_SUGGESTIONS.map((val) => {
                                            const active = minPurchaseUnit.trim() === val;
                                            return (
                                                <TouchableOpacity
                                                    key={val}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() => setMinPurchaseUnit(val)}
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {val} {unit}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="1.0"
                                        placeholderTextColor={colors.textMuted}
                                        value={minPurchaseUnit}
                                        onChangeText={setMinPurchaseUnit}
                                        keyboardType="numeric"
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Proveedor Vinculado (Directorio M05)</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        <TouchableOpacity
                                            style={[styles.chipBtn, supplierId === null && styles.chipBtnActive]}
                                            onPress={() => handleSelectSupplier(null)}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipBtnText,
                                                    supplierId === null && styles.chipBtnTextActive,
                                                ]}
                                            >
                                                Sin vínculo directo
                                            </Text>
                                        </TouchableOpacity>
                                        {activeSuppliers.map((sup) => (
                                            <TouchableOpacity
                                                key={sup.id}
                                                style={[styles.chipBtn, supplierId === sup.id && styles.chipBtnActive]}
                                                onPress={() => handleSelectSupplier(sup)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipBtnText,
                                                        supplierId === sup.id && styles.chipBtnTextActive,
                                                    ]}
                                                >
                                                    {sup.is_preferred ? '★ ' : ''}
                                                    {sup.name} ({sup.default_currency})
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Casa Textil (Texto M03)</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: Taroni Seta Como"
                                            placeholderTextColor={colors.textMuted}
                                            value={supplierName}
                                            onChangeText={setSupplierName}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Referencia de Proveedor</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: ART-4082-IVORY"
                                            placeholderTextColor={colors.textMuted}
                                            value={supplierRef}
                                            onChangeText={setSupplierRef}
                                        />
                                    </View>
                                </View>
                            </View>

                            {/* Bloque 3: COLOR VISUAL + HEXADECIMAL (ZONA VERDE MEJORADA) */}
                            <View style={local.colorSectionCard}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                                    <View>
                                        <Text style={local.sectionTitle}>3. Color / Tono Comercial & Hexadecimal</Text>
                                        <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: -8 }}>
                                            Toca un tono de Alta Costura o usa el selector visual para rellenar nombre y HEX automáticamente.
                                        </Text>
                                    </View>
                                    {Platform.OS === 'web' ? (
                                        <View style={local.webPickerPill}>
                                            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.atelierBlack }}>
                                                🎨 Selector Visual:
                                            </Text>
                                            {React.createElement('input', {
                                                type: 'color',
                                                value: normalizePickerHex(colorCode),
                                                onChange: (e: { target: { value: string } }) =>
                                                    setColorCode(e.target.value.toUpperCase()),
                                                style: {
                                                    width: 34,
                                                    height: 28,
                                                    border: '1px solid #C5A880',
                                                    borderRadius: 6,
                                                    backgroundColor: 'transparent',
                                                    cursor: 'pointer',
                                                    padding: 0,
                                                },
                                            })}
                                        </View>
                                    ) : null}
                                </View>

                                {/* Muestra grande visual del tono seleccionado */}
                                <View
                                    style={[
                                        local.selectedColorBanner,
                                        {
                                            backgroundColor: hasValidHex ? previewHex : '#FAF8F5',
                                            borderColor: hasValidHex ? 'rgba(23, 20, 17, 0.2)' : '#D7CEC2',
                                        },
                                    ]}
                                >
                                    <View>
                                        <Text
                                            style={{
                                                fontSize: 13,
                                                fontWeight: '700',
                                                color: hasValidHex ? previewHexContrast : colors.atelierBlack,
                                            }}
                                        >
                                            {colorName.trim() || 'Tono personalizado'}
                                        </Text>
                                        <Text
                                            style={{
                                                fontSize: 11,
                                                color: hasValidHex ? previewHexContrast : colors.textSecondary,
                                                opacity: 0.88,
                                            }}
                                        >
                                            {hasValidHex ? previewHex : 'Selecciona un círculo de abajo o usa el selector visual'}
                                        </Text>
                                    </View>
                                    {hasValidHex ? (
                                        <TouchableOpacity
                                            style={{
                                                backgroundColor: 'rgba(255,255,255,0.22)',
                                                paddingHorizontal: 10,
                                                paddingVertical: 5,
                                                borderRadius: 999,
                                            }}
                                            onPress={() => setColorCode('')}
                                        >
                                            <Text style={{ fontSize: 11, fontWeight: '700', color: previewHexContrast }}>
                                                Limpiar HEX
                                            </Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>

                                {/* Paleta visual de 24 tonos de Alta Costura */}
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
                                    {HAUTE_COUTURE_COLOR_SWATCHES.map((sw) => {
                                        const isSelected =
                                            colorCode.trim().toUpperCase() === sw.hex.toUpperCase() ||
                                            colorName.trim().toLowerCase() === sw.name.toLowerCase();
                                        return (
                                            <TouchableOpacity
                                                key={sw.hex}
                                                style={[
                                                    local.swatchChip,
                                                    isSelected && local.swatchChipSelected,
                                                ]}
                                                onPress={() => {
                                                    setColorName(sw.name);
                                                    setColorCode(sw.hex);
                                                }}
                                            >
                                                <View
                                                    style={[
                                                        local.swatchDot,
                                                        { backgroundColor: sw.hex },
                                                    ]}
                                                />
                                                <Text
                                                    style={[
                                                        local.swatchChipText,
                                                        isSelected && local.swatchChipTextSelected,
                                                    ]}
                                                >
                                                    {sw.name}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Color / Tono Comercial</Text>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="Ej: Marfil Perla / Marrón Claro"
                                            placeholderTextColor={colors.textMuted}
                                            value={colorName}
                                            onChangeText={setColorName}
                                        />
                                    </View>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Hexadecimal (#RRGGBB)</Text>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                            <View
                                                style={{
                                                    width: 34,
                                                    height: 34,
                                                    borderRadius: 8,
                                                    marginBottom: 8,
                                                    backgroundColor: hasValidHex ? previewHex : '#EFECE6',
                                                    borderWidth: 1,
                                                    borderColor: '#C5A880',
                                                }}
                                            />
                                            <TextInput
                                                style={[styles.formInput, { flex: 1 }]}
                                                placeholder="#F7F2E7"
                                                placeholderTextColor={colors.textMuted}
                                                value={colorCode}
                                                onChangeText={setColorCode}
                                                autoCapitalize="characters"
                                            />
                                        </View>
                                    </View>
                                </View>
                            </View>

                            {/* Bloque 4: Especificaciones Textiles con Sugerencias Rápidas */}
                            <View style={local.formSectionCard}>
                                <Text style={local.sectionTitle}>4. Ficha Técnica, Caída & Cuidados (1 Clic)</Text>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Composición</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {MATERIAL_COMPOSITION_SUGGESTIONS.map((comp) => {
                                            const active = composition.trim() === comp;
                                            return (
                                                <TouchableOpacity
                                                    key={comp}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() => setComposition(comp)}
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {comp}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="Ej: 100% Seda Natural"
                                        placeholderTextColor={colors.textMuted}
                                        value={composition}
                                        onChangeText={setComposition}
                                    />
                                </View>

                                <View style={[styles.formRow, isCompact && { flexDirection: 'column', gap: 0 }]}>
                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Ancho (cm)</Text>
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
                                            {MATERIAL_WIDTH_SUGGESTIONS.map((wVal) => {
                                                const active = widthCm.trim() === wVal;
                                                return (
                                                    <TouchableOpacity
                                                        key={wVal}
                                                        style={[local.presetChip, active && local.presetChipActive]}
                                                        onPress={() => setWidthCm(wVal)}
                                                    >
                                                        <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                            {wVal}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="145"
                                            placeholderTextColor={colors.textMuted}
                                            value={widthCm}
                                            onChangeText={setWidthCm}
                                            keyboardType="numeric"
                                        />
                                    </View>

                                    <View style={[styles.formGroup, styles.formCol]}>
                                        <Text style={styles.formLabel}>Gramaje (gr/m²)</Text>
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
                                            {MATERIAL_WEIGHT_SUGGESTIONS.map((gVal) => {
                                                const active = weightGsm.trim() === gVal;
                                                return (
                                                    <TouchableOpacity
                                                        key={gVal}
                                                        style={[local.presetChip, active && local.presetChipActive]}
                                                        onPress={() => setWeightGsm(gVal)}
                                                    >
                                                        <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                            {gVal}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="220"
                                            placeholderTextColor={colors.textMuted}
                                            value={weightGsm}
                                            onChangeText={setWeightGsm}
                                            keyboardType="numeric"
                                        />
                                    </View>
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Perfil de Caída Textil</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        <TouchableOpacity
                                            style={[styles.chipBtn, drapeProfile === null && styles.chipBtnActive]}
                                            onPress={() => setDrapeProfile(null)}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipBtnText,
                                                    drapeProfile === null && styles.chipBtnTextActive,
                                                ]}
                                            >
                                                Sin definir
                                            </Text>
                                        </TouchableOpacity>
                                        {MATERIAL_DRAPE_OPTIONS.map((opt) => (
                                            <TouchableOpacity
                                                key={opt.id}
                                                style={[styles.chipBtn, drapeProfile === opt.id && styles.chipBtnActive]}
                                                onPress={() => setDrapeProfile(opt.id)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipBtnText,
                                                        drapeProfile === opt.id && styles.chipBtnTextActive,
                                                    ]}
                                                >
                                                    {opt.label}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Cuidados de Limpieza</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {MATERIAL_CARE_SUGGESTIONS.map((care) => {
                                            const active = careInstructions.trim() === care;
                                            return (
                                                <TouchableOpacity
                                                    key={care}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() => setCareInstructions(care)}
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {care}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="Ej: Limpieza en seco especializada · Vapor suave"
                                        placeholderTextColor={colors.textMuted}
                                        value={careInstructions}
                                        onChangeText={setCareInstructions}
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Etiquetas (toca para activar)</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {MATERIAL_TAG_SUGGESTIONS.map((tag) => {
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
                                        placeholder="novia, sastrería, noche"
                                        placeholderTextColor={colors.textMuted}
                                        value={tagsInput}
                                        onChangeText={setTagsInput}
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.formLabel}>Notas Técnicas de Atelier</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                        {MATERIAL_NOTES_SUGGESTIONS.map((nOpt) => {
                                            const active = notes.trim() === nOpt;
                                            return (
                                                <TouchableOpacity
                                                    key={nOpt}
                                                    style={[local.presetChip, active && local.presetChipActive]}
                                                    onPress={() => setNotes(nOpt)}
                                                >
                                                    <Text style={[local.presetChipText, active && local.presetChipTextActive]}>
                                                        {nOpt}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <TextInput
                                        style={[styles.formInput, { minHeight: 68, textAlignVertical: 'top' }]}
                                        placeholder="Directrices de corte, pre-encogimiento, sentido de caída..."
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
                                {isEditing ? '✓ Guardar Cambios' : '✓ Guardar Material'}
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
        overflow: 'hidden',
    },
    swatchHeroBox: {
        height: 170,
        backgroundColor: '#EFE8DC',
        position: 'relative',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroCategoryPill: {
        position: 'absolute',
        top: 10,
        left: 10,
        backgroundColor: 'rgba(23, 20, 17, 0.86)',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
    },
    heroCategoryPillText: {
        color: '#F8F2E9',
        fontSize: 10,
        fontWeight: '700',
    },
    heroColorBadge: {
        position: 'absolute',
        bottom: 10,
        right: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(23, 20, 17, 0.85)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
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
        marginTop: 3,
    },
    previewPricingBox: {
        marginTop: 10,
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#EAE1D5',
        borderRadius: 10,
        padding: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    previewMiniLabel: {
        fontSize: 9,
        fontWeight: '700',
        color: colors.bronze,
        letterSpacing: 0.6,
    },
    previewPriceMain: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginTop: 2,
    },
    previewSpecs: {
        fontSize: 11,
        color: colors.textSecondary,
        lineHeight: 16,
        marginTop: 10,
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
    colorSectionCard: {
        backgroundColor: '#FFFDF9',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#D6B987',
        padding: 14,
    },
    sectionTitle: {
        fontFamily: 'serif',
        fontSize: 15,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginBottom: 12,
    },
    webPickerPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    selectedColorBanner: {
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    swatchChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 5,
    },
    swatchChipSelected: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    swatchDot: {
        width: 14,
        height: 14,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: 'rgba(23, 20, 17, 0.25)',
    },
    swatchChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#4A3E31',
    },
    swatchChipTextSelected: {
        color: '#F8F2E9',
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
