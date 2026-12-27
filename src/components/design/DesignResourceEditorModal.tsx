// ==============================================================================
// ATELIER DIGITAL — MÓDULO 04: MODAL EDITORIAL DE RECURSO (2 COLUMNAS)
// Archivo: src/components/design/DesignResourceEditorModal.tsx
// ==============================================================================
// Permite catalogar nuevos recursos o editar existentes directamente en modal
// centrado (sin scroll perdido), mostrando vista previa en vivo de la imagen
// subida o de la referencia editorial antes de guardar y toggle de Sello de Autor.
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
    createDesignLibraryItem,
    pickAndUploadDesignImage,
    updateDesignLibraryItem,
} from '../../services/designService';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import type {
    CreateLibraryItemDTO,
    DesignLibraryCategory,
    DesignLibraryItem,
} from '../../types/design';
import {
    CREATION_EDITORIAL_IMAGES,
    DEFAULT_CREATION_IMAGE,
} from '../creations/creationsModel';
import { AtelierAiCopilotBar } from '../ai/AtelierAiCopilotBar';
import { curateDesignResourceWithAi } from '../../services/atelierAiCopilotService';
import {
    DesignResourceAiProposal,
    mergeUniqueTags,
} from '../../utils/atelierAiCopilotHelpers';

export interface DesignResourceEditorModalProps {
    visible: boolean;
    editingItem: DesignLibraryItem | null;
    defaultCategory?: DesignLibraryCategory;
    onClose: () => void;
    onSaved: (savedItem: DesignLibraryItem, wasEdit: boolean) => void;
}

const RESOURCE_CATEGORIES: { key: DesignLibraryCategory; label: string }[] = [
    { key: 'silhouette', label: '👗 Siluetas' },
    { key: 'neckline', label: '💎 Escotes & Cuellos' },
    { key: 'sleeve', label: '✂ Mangas & Puños' },
    { key: 'fabric_drape', label: '🧶 Caídas Textiles' },
    { key: 'embroidery_finish', label: '✦ Bordados & Acabados' },
    { key: 'historical_archive', label: '🏛 Piezas Insignia' },
];

const EDITORIAL_PRESETS: { key: string; label: string }[] = [
    { key: 'dress', label: 'Vestido' },
    { key: 'bodice', label: 'Corpiño' },
    { key: 'jacket', label: 'Chaqueta' },
    { key: 'corset', label: 'Corsé' },
    { key: 'skirt', label: 'Falda' },
    { key: 'pants', label: 'Pantalón' },
];

export const DesignResourceEditorModal: React.FC<DesignResourceEditorModalProps> = ({
    visible,
    editingItem,
    defaultCategory = 'silhouette',
    onClose,
    onSaved,
}) => {
    const { width } = useWindowDimensions();
    const isTwoCol = width >= 840;

    const [category, setCategory] = useState<DesignLibraryCategory>(defaultCategory);
    const [title, setTitle] = useState('');
    const [subtitle, setSubtitle] = useState('Sello de Autor · By Katherine Carroll');
    const [description, setDescription] = useState('');
    const [technicalNotes, setTechnicalNotes] = useState('');
    const [imageKey, setImageKey] = useState('dress');
    const [imageUrl, setImageUrl] = useState('');
    const [storagePath, setStoragePath] = useState<string | null>(null);
    const [tagsText, setTagsText] = useState('');
    const [isSignature, setIsSignature] = useState(true);

    const [uploadingImage, setUploadingImage] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [aiDesignBusy, setAiDesignBusy] = useState(false);
    const [aiDesignError, setAiDesignError] = useState<string | null>(null);
    const [aiDesignProposal, setAiDesignProposal] = useState<DesignResourceAiProposal | null>(null);

    useEffect(() => {
        if (!visible) return;
        Promise.resolve().then(() => {
            setErrorMessage(null);
            if (editingItem) {
                setCategory(
                    editingItem.category === 'color_palette'
                        ? 'silhouette'
                        : editingItem.category
                );
                setTitle(editingItem.title || '');
                setSubtitle(editingItem.subtitle || '');
                setDescription(editingItem.description || '');
                setTechnicalNotes(editingItem.technical_notes || '');
                setImageKey(editingItem.image_key || 'dress');
                setImageUrl(editingItem.image_url || '');
                setStoragePath(editingItem.storage_path || null);
                setTagsText((editingItem.tags || []).join(', '));
                setIsSignature(editingItem.is_signature !== false);
            } else {
                setCategory(
                    defaultCategory === 'color_palette' ? 'silhouette' : defaultCategory
                );
                setTitle('');
                setSubtitle('Sello de Autor · By Katherine Carroll');
                setDescription('');
                setTechnicalNotes('');
                setImageKey('dress');
                setImageUrl('');
                setStoragePath(null);
                setTagsText('');
                setIsSignature(true);
            }
        });
    }, [visible, editingItem, defaultCategory]);

    if (!visible) return null;

    const handleUploadPhoto = async () => {
        setUploadingImage(true);
        setErrorMessage(null);
        const { uri, storagePath: uploadedPath, error } = await pickAndUploadDesignImage(
            'library'
        );
        setUploadingImage(false);
        if (error) {
            setErrorMessage(error);
            return;
        }
        if (uri) {
            setImageUrl(uri);
            setStoragePath(uploadedPath);
        }
    };

    const handleClearUploadedPhoto = () => {
        setImageUrl('');
        setStoragePath(null);
    };

    const handleSave = async () => {
        if (!title.trim()) {
            setErrorMessage('El título del recurso es obligatorio.');
            return;
        }
        if (!description.trim()) {
            setErrorMessage('La descripción conceptual es obligatoria.');
            return;
        }

        setSaving(true);
        setErrorMessage(null);
        try {
            const parsedTags = tagsText
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean);

            if (editingItem) {
                const { data, error } = await updateDesignLibraryItem(editingItem.id, {
                    category,
                    title: title.trim(),
                    subtitle: subtitle.trim() || null,
                    description: description.trim(),
                    technical_notes: technicalNotes.trim() || null,
                    image_key: imageKey,
                    image_url: imageUrl.trim() || null,
                    storage_path: storagePath,
                    tags: parsedTags,
                    is_signature: isSignature,
                });
                if (error || !data) {
                    setErrorMessage(error || 'No fue posible actualizar el recurso.');
                    return;
                }
                onSaved(data, true);
            } else {
                const dto: CreateLibraryItemDTO = {
                    category,
                    title: title.trim(),
                    subtitle: subtitle.trim() || null,
                    description: description.trim(),
                    technical_notes: technicalNotes.trim() || null,
                    image_key: imageKey,
                    image_url: imageUrl.trim() || null,
                    storage_path: storagePath,
                    tags: parsedTags,
                    is_signature: isSignature,
                };
                const { data, error } = await createDesignLibraryItem(dto);
                if (error || !data) {
                    setErrorMessage(error || 'No fue posible catalogar el recurso.');
                    return;
                }
                onSaved(data, false);
            }
        } finally {
            setSaving(false);
        }
    };

    const hasCustomPhoto = Boolean(imageUrl.trim());
    const previewSource = hasCustomPhoto
        ? { uri: imageUrl.trim() }
        : CREATION_EDITORIAL_IMAGES[imageKey] || DEFAULT_CREATION_IMAGE;

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={styles.card}>
                    {/* Cabecera Obsidian */}
                    <View style={styles.header}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.eyebrow}>
                                ✦ ARCHIVO DE AUTOR M04 · {editingItem ? 'EDICIÓN DE PIEZA' : 'NUEVA CATALOGACIÓN'}
                            </Text>
                            <Text style={styles.headerTitle}>
                                {editingItem
                                    ? `Editar: ${editingItem.title}`
                                    : 'Catalogar Recurso en Biblioteca de Autor'}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={onClose}
                            style={styles.closeBtn}
                            disabled={saving || uploadingImage}
                        >
                            <Text style={styles.closeBtnText}>✕ Cerrar</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={styles.body}>
                        {/* Copiloto IA M04 (Curaduría visual de referencia y narrativa conceptual) */}
                        <AtelierAiCopilotBar
                            eyebrow="M04 · CURADURÍA VISUAL & NARRATIVA"
                            title="Describe la referencia o sube un boceto/foto"
                            placeholder='Ej: "Escote asimétrico en organza marfil con pliegues inspirados en la brisa del Caribe"'
                            actionLabel="Curar con Gemini"
                            allowImage
                            imageButtonLabel="📷 Foto / Boceto"
                            busy={aiDesignBusy}
                            errorText={aiDesignError}
                            onSubmit={async ({ text, image }) => {
                                setAiDesignBusy(true);
                                setAiDesignError(null);
                                const res = await curateDesignResourceWithAi({
                                    text,
                                    imageBase64: image?.base64,
                                    imageMimeType: image?.mimeType,
                                });
                                setAiDesignBusy(false);
                                if (!res.ok || !res.data) {
                                    setAiDesignError(res.error || 'No se pudo curar la referencia.');
                                    return;
                                }
                                setAiDesignProposal(res.data);
                            }}
                        >
                            {aiDesignProposal ? (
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
                                        PROPUESTA · {aiDesignProposal.category}
                                    </Text>
                                    <Text style={{ color: '#FAF6EE', fontSize: 13, fontWeight: '700' }}>
                                        {aiDesignProposal.title}
                                    </Text>
                                    {aiDesignProposal.description ? (
                                        <Text style={{ color: '#D8C9B0', fontSize: 11.5 }}>
                                            {aiDesignProposal.description}
                                        </Text>
                                    ) : null}
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                                        <TouchableOpacity
                                            style={{
                                                backgroundColor: '#DFBD83',
                                                borderRadius: 6,
                                                paddingHorizontal: 10,
                                                paddingVertical: 6,
                                            }}
                                            onPress={() => {
                                                setCategory(aiDesignProposal.category);
                                                if (aiDesignProposal.title) setTitle(aiDesignProposal.title);
                                                if (aiDesignProposal.subtitle) setSubtitle(aiDesignProposal.subtitle);
                                                if (aiDesignProposal.description) setDescription(aiDesignProposal.description);
                                                if (aiDesignProposal.technical_notes) {
                                                    setTechnicalNotes(aiDesignProposal.technical_notes);
                                                }
                                                if (aiDesignProposal.tags.length > 0) {
                                                    setTagsText((prev) => mergeUniqueTags(prev, aiDesignProposal.tags));
                                                }
                                                setAiDesignProposal(null);
                                            }}
                                        >
                                            <Text style={{ color: '#171411', fontSize: 11.5, fontWeight: '800' }}>
                                                ✓ Aplicar a la ficha
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                                            onPress={() => setAiDesignProposal(null)}
                                        >
                                            <Text style={{ color: '#D8B4B4', fontSize: 11.5, fontWeight: '700' }}>
                                                Descartar
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : null}
                        </AtelierAiCopilotBar>

                        <View
                            style={[
                                styles.columnsWrap,
                                isTwoCol && { flexDirection: 'row', alignItems: 'flex-start' },
                            ]}
                        >
                            {/* COLUMNA IZQUIERDA: ESTUDIO VISUAL EN VIVO */}
                            <View style={[styles.leftCol, isTwoCol && { width: 340 }]}>
                                <Text style={styles.sectionMiniLabel}>
                                    VISTA PREVIA EN VIVO DEL RECURSO
                                </Text>

                                <View style={styles.previewFrame}>
                                    <Image
                                        source={previewSource}
                                        style={styles.previewImage}
                                        resizeMode="cover"
                                    />
                                    <View
                                        style={[
                                            styles.previewBadge,
                                            hasCustomPhoto && styles.previewBadgeGold,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.previewBadgeText,
                                                hasCustomPhoto && { color: '#171411' },
                                            ]}
                                        >
                                            {hasCustomPhoto
                                                ? '✦ Fotografía propia cargada'
                                                : 'Referencia editorial base'}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.uploadActionsRow}>
                                    <TouchableOpacity
                                        onPress={() => void handleUploadPhoto()}
                                        style={styles.uploadBtn}
                                        disabled={uploadingImage || saving}
                                        activeOpacity={0.85}
                                    >
                                        {uploadingImage ? (
                                            <ActivityIndicator size="small" color="#F8F2E9" />
                                        ) : (
                                            <Text style={styles.uploadBtnText}>
                                                {hasCustomPhoto
                                                    ? '📷 Cambiar Imagen / Boceto'
                                                    : '📷 Subir Imagen / Boceto'}
                                            </Text>
                                        )}
                                    </TouchableOpacity>

                                    {hasCustomPhoto ? (
                                        <TouchableOpacity
                                            onPress={handleClearUploadedPhoto}
                                            style={styles.clearPhotoBtn}
                                            disabled={uploadingImage || saving}
                                        >
                                            <Text style={styles.clearPhotoBtnText}>
                                                Usar editorial
                                            </Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>

                                <Text style={[styles.sectionMiniLabel, { marginTop: 6 }]}>
                                    O ELIGE REFERENCIA EDITORIAL DEL ATELIER
                                </Text>
                                <View style={styles.presetsGrid}>
                                    {EDITORIAL_PRESETS.map((preset) => {
                                        const active = !hasCustomPhoto && imageKey === preset.key;
                                        return (
                                            <TouchableOpacity
                                                key={preset.key}
                                                onPress={() => {
                                                    setImageKey(preset.key);
                                                    setImageUrl('');
                                                    setStoragePath(null);
                                                }}
                                                style={[
                                                    styles.presetTile,
                                                    active && styles.presetTileActive,
                                                ]}
                                                activeOpacity={0.85}
                                            >
                                                <Image
                                                    source={
                                                        CREATION_EDITORIAL_IMAGES[preset.key] ||
                                                        DEFAULT_CREATION_IMAGE
                                                    }
                                                    style={styles.presetThumb}
                                                    resizeMode="cover"
                                                />
                                                <Text
                                                    style={[
                                                        styles.presetLabel,
                                                        active && styles.presetLabelActive,
                                                    ]}
                                                >
                                                    {preset.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>

                            {/* COLUMNA DERECHA: FICHA CURATORIAL */}
                            <View style={styles.rightCol}>
                                <View>
                                    <Text style={styles.fieldLabel}>CATEGORÍA DEL RECURSO</Text>
                                    <View style={styles.chipsWrap}>
                                        {RESOURCE_CATEGORIES.map((cat) => {
                                            const active = category === cat.key;
                                            return (
                                                <TouchableOpacity
                                                    key={cat.key}
                                                    onPress={() => setCategory(cat.key)}
                                                    style={[
                                                        styles.catChip,
                                                        active && styles.catChipActive,
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.catChipText,
                                                            active && styles.catChipTextActive,
                                                        ]}
                                                    >
                                                        {cat.label}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>

                                <View>
                                    <Text style={styles.fieldLabel}>TÍTULO DEL RECURSO *</Text>
                                    <TextInput
                                        value={title}
                                        onChangeText={setTitle}
                                        placeholder="Ej. Drapeado líquido en Charmeuse de Seda"
                                        placeholderTextColor="#9A9086"
                                        style={styles.input}
                                    />
                                </View>

                                <View>
                                    <Text style={styles.fieldLabel}>COLECCIÓN / SUBTÍTULO</Text>
                                    <TextInput
                                        value={subtitle}
                                        onChangeText={setSubtitle}
                                        placeholder="Ej. Sello de Autor · By Katherine Carroll"
                                        placeholderTextColor="#9A9086"
                                        style={styles.input}
                                    />
                                </View>

                                {/* INTERRUPTOR CLARO DE SELLO DE AUTOR */}
                                <TouchableOpacity
                                    onPress={() => setIsSignature((prev) => !prev)}
                                    activeOpacity={0.85}
                                    style={[
                                        styles.signatureCard,
                                        isSignature && styles.signatureCardActive,
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.checkbox,
                                            isSignature && styles.checkboxActive,
                                        ]}
                                    >
                                        {isSignature ? (
                                            <Text style={styles.checkboxTick}>★</Text>
                                        ) : null}
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.signatureTitle}>
                                            ★ Sello de Autor By Katherine Carroll
                                        </Text>
                                        <Text style={styles.signatureSub}>
                                            {isSignature
                                                ? 'Destacado como pieza insignia en el Lookbook y filtros de autor.'
                                                : 'Recurso técnico estándar sin distintivo de Sello de Autor.'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>

                                <View>
                                    <Text style={styles.fieldLabel}>
                                        DIRECTRIZ TÉCNICA / CONSTRUCCIÓN
                                    </Text>
                                    <TextInput
                                        value={technicalNotes}
                                        onChangeText={setTechnicalNotes}
                                        placeholder="Ej. Corte al bies 45°, colgar 48h en maniquí antes de nivelar bajo"
                                        placeholderTextColor="#9A9086"
                                        style={styles.input}
                                    />
                                </View>

                                <View>
                                    <Text style={styles.fieldLabel}>
                                        ETIQUETAS (SEPARADAS POR COMA)
                                    </Text>
                                    <TextInput
                                        value={tagsText}
                                        onChangeText={setTagsText}
                                        placeholder="Ej. novia, drapeado, seda, espalda joya"
                                        placeholderTextColor="#9A9086"
                                        style={styles.input}
                                    />
                                </View>

                                <View>
                                    <Text style={styles.fieldLabel}>
                                        DESCRIPCIÓN CONCEPTUAL DE AUTOR *
                                    </Text>
                                    <TextInput
                                        value={description}
                                        onChangeText={setDescription}
                                        placeholder="Descripción estética, caída de tela o intención sartorial..."
                                        placeholderTextColor="#9A9086"
                                        multiline
                                        style={[styles.input, styles.textarea]}
                                    />
                                </View>
                            </View>
                        </View>
                    </ScrollView>

                    {/* FOOTER FIJO CON ERRORES INLINE */}
                    <View style={styles.footer}>
                        {errorMessage ? (
                            <View style={styles.errorBanner}>
                                <Text style={styles.errorText}>⚠ {errorMessage}</Text>
                            </View>
                        ) : null}
                        <View style={styles.footerButtons}>
                            <TouchableOpacity
                                onPress={onClose}
                                style={styles.cancelBtn}
                                disabled={saving || uploadingImage}
                            >
                                <Text style={styles.cancelBtnText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => void handleSave()}
                                style={[
                                    styles.saveBtn,
                                    (!title.trim() || !description.trim() || saving) && {
                                        opacity: 0.6,
                                    },
                                ]}
                                disabled={saving || uploadingImage}
                            >
                                <Text style={styles.saveBtnText}>
                                    {saving
                                        ? 'Guardando...'
                                        : editingItem
                                          ? '✓ Guardar Cambios'
                                          : '✓ Catalogar en Biblioteca'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.68)',
        justifyContent: 'center',
        padding: 16,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.sand,
        maxWidth: 960,
        width: '100%',
        maxHeight: '94%',
        alignSelf: 'center',
        overflow: 'hidden',
    },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 20,
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.35)',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: '#A78350',
        fontFamily: typography.sans,
        marginBottom: 2,
    },
    headerTitle: {
        fontSize: 19,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.serif,
    },
    closeBtn: {
        paddingVertical: 7,
        paddingHorizontal: 13,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    closeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    body: {
        padding: 20,
    },
    columnsWrap: {
        gap: 20,
    },
    leftCol: {
        gap: 10,
    },
    rightCol: {
        flex: 1,
        gap: 12,
    },
    sectionMiniLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    previewFrame: {
        height: 260,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#171411',
        position: 'relative',
    },
    previewImage: {
        width: '100%',
        height: '100%',
    },
    previewBadge: {
        position: 'absolute',
        bottom: 10,
        left: 10,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: 'rgba(23, 20, 17, 0.85)',
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
    },
    previewBadgeGold: {
        backgroundColor: '#DFBD83',
        borderColor: '#A78350',
    },
    previewBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    uploadActionsRow: {
        flexDirection: 'row',
        gap: 8,
        flexWrap: 'wrap',
    },
    uploadBtn: {
        flex: 1,
        minWidth: 180,
        backgroundColor: '#171411',
        borderRadius: 8,
        paddingVertical: 10,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    uploadBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    clearPhotoBtn: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 8,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    clearPhotoBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    presetsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    presetTile: {
        width: 104,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
        overflow: 'hidden',
    },
    presetTileActive: {
        borderColor: '#A78350',
        borderWidth: 2,
        backgroundColor: '#FBF3E4',
    },
    presetThumb: {
        width: '100%',
        height: 54,
    },
    presetLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.atelierBlack,
        textAlign: 'center',
        paddingVertical: 5,
        fontFamily: typography.sans,
    },
    presetLabelActive: {
        color: '#8A6A4A',
    },
    fieldLabel: {
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.textSecondary,
        marginBottom: 4,
        fontFamily: typography.sans,
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    catChip: {
        paddingVertical: 6,
        paddingHorizontal: 11,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
    },
    catChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    catChipText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    catChipTextActive: {
        color: '#F8F2E9',
    },
    input: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    textarea: {
        minHeight: 82,
        textAlignVertical: 'top',
    },
    signatureCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
    },
    signatureCardActive: {
        borderColor: '#A78350',
        backgroundColor: '#FBF5EA',
    },
    checkbox: {
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: '#A78350',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
    },
    checkboxActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    checkboxTick: {
        color: '#DFBD83',
        fontSize: 13,
        fontWeight: '800',
    },
    signatureTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    signatureSub: {
        fontSize: 11.5,
        color: colors.textSecondary,
        marginTop: 2,
        fontFamily: typography.sans,
    },
    footer: {
        paddingHorizontal: 20,
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: colors.sand,
        backgroundColor: colors.surface,
        gap: 10,
    },
    errorBanner: {
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        borderRadius: 8,
        padding: 10,
    },
    errorText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#9E3B3B',
        fontFamily: typography.sans,
    },
    footerButtons: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        flexWrap: 'wrap',
        gap: 10,
    },
    cancelBtn: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
    },
    cancelBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    saveBtn: {
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 8,
        backgroundColor: '#A78350',
    },
    saveBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.sans,
    },
});
