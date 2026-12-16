// ==============================================================================
// ATELIER DIGITAL — MÓDULO 04: MODAL EDITOR DE ARMONÍA CROMÁTICA (PANTONE)
// Archivo: src/components/design/DesignPaletteEditorModal.tsx
// ==============================================================================
// Permite crear, duplicar y editar Armonías Cromáticas personalizadas en
// public.design_library_items (category = 'color_palette') para reutilizarlas en
// cualquier Moodboard de Creación (M03).
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import {
    createDesignLibraryItem,
    updateDesignLibraryItem,
} from '../../services/designService';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import type {
    ColorFinishType,
    ColorRoleType,
    DesignLibraryItem,
    MoodboardColorSwatch,
} from '../../types/design';

export interface DuplicatePalettePreset {
    title: string;
    subtitle: string;
    description: string;
    swatches: MoodboardColorSwatch[];
}

export interface DesignPaletteEditorModalProps {
    visible: boolean;
    editingItem: DesignLibraryItem | null;
    duplicatePreset?: DuplicatePalettePreset | null;
    onClose: () => void;
    onSaved: (saved: DesignLibraryItem, wasEdit: boolean) => void;
}

const FINISH_OPTIONS: { key: ColorFinishType; label: string }[] = [
    { key: 'silk_sheen', label: 'Brillo Seda' },
    { key: 'satin', label: 'Satén' },
    { key: 'matte', label: 'Crepé Mate' },
    { key: 'metallic', label: 'Metálico' },
    { key: 'translucent', label: 'Translúcido' },
    { key: 'velvet', label: 'Terciopelo' },
];

const ROLE_OPTIONS: { key: ColorRoleType; label: string }[] = [
    { key: 'primary', label: 'Tela Principal' },
    { key: 'secondary', label: 'Contraste' },
    { key: 'accent', label: 'Acento' },
    { key: 'lining', label: 'Forrería' },
    { key: 'embroidery', label: 'Bordado' },
];

const QUICK_COUTURE_HEXES = [
    '#F7F2E7',
    '#C5A880',
    '#171411',
    '#9E4738',
    '#5E2129',
    '#234B3C',
    '#1E293B',
    '#D8B4A6',
];

const DEFAULT_SWATCHES: MoodboardColorSwatch[] = [
    {
        id: 'sw-1',
        name: 'Marfil Imperial',
        hex: '#F7F2E7',
        finish: 'silk_sheen',
        role: 'primary',
    },
    {
        id: 'sw-2',
        name: 'Oro Champagne',
        hex: '#C5A880',
        finish: 'metallic',
        role: 'embroidery',
    },
    {
        id: 'sw-3',
        name: 'Negro Atelier',
        hex: '#171411',
        finish: 'matte',
        role: 'accent',
    },
];

function normalizeHex(raw: string): string {
    const cleaned = raw.trim().toUpperCase();
    const withHash = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    return /^#[0-9A-F]{6}$/.test(withHash) ? withHash : '#C5A880';
}

export const DesignPaletteEditorModal: React.FC<DesignPaletteEditorModalProps> = ({
    visible,
    editingItem,
    duplicatePreset,
    onClose,
    onSaved,
}) => {
    const [title, setTitle] = useState('');
    const [subtitle, setSubtitle] = useState('Armonía de Autor · By Katherine Carroll');
    const [description, setDescription] = useState('');
    const [isSignature, setIsSignature] = useState(true);
    const [swatches, setSwatches] = useState<MoodboardColorSwatch[]>(DEFAULT_SWATCHES);
    const [saving, setSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        if (!visible) return;
        Promise.resolve().then(() => {
            setErrorMessage(null);
            if (editingItem) {
                setTitle(editingItem.title || '');
                setSubtitle(editingItem.subtitle || '');
                setDescription(editingItem.description || '');
                setIsSignature(editingItem.is_signature !== false);
                const list =
                    Array.isArray(editingItem.palette_swatches) &&
                    editingItem.palette_swatches.length > 0
                        ? editingItem.palette_swatches.map((s, idx) => ({
                              ...s,
                              id: s.id || `sw-${Date.now()}-${idx}`,
                          }))
                        : DEFAULT_SWATCHES;
                setSwatches(list);
            } else if (duplicatePreset) {
                setTitle(duplicatePreset.title);
                setSubtitle(duplicatePreset.subtitle);
                setDescription(duplicatePreset.description);
                setIsSignature(true);
                setSwatches(
                    duplicatePreset.swatches.map((s, idx) => ({
                        ...s,
                        id: `sw-${Date.now()}-${idx}`,
                    }))
                );
            } else {
                setTitle('');
                setSubtitle('Armonía de Autor · By Katherine Carroll');
                setDescription('Composición cromática exclusiva del atelier.');
                setIsSignature(true);
                setSwatches(
                    DEFAULT_SWATCHES.map((s, idx) => ({
                        ...s,
                        id: `sw-${Date.now()}-${idx}`,
                    }))
                );
            }
        });
    }, [visible, editingItem, duplicatePreset]);

    if (!visible) return null;

    const handleUpdateSwatch = (
        id: string,
        patch: Partial<MoodboardColorSwatch>
    ) => {
        setSwatches((prev) =>
            prev.map((sw) => (sw.id === id ? { ...sw, ...patch } : sw))
        );
    };

    const handleAddSwatch = () => {
        if (swatches.length >= 6) return;
        setSwatches((prev) => [
            ...prev,
            {
                id: `sw-${Date.now()}`,
                name: 'Nuevo Tono',
                hex: '#8A6A4A',
                finish: 'satin',
                role: 'secondary',
            },
        ]);
    };

    const handleRemoveSwatch = (id: string) => {
        if (swatches.length <= 2) return;
        setSwatches((prev) => prev.filter((sw) => sw.id !== id));
    };

    const handleSave = async () => {
        if (!title.trim()) {
            setErrorMessage('Ingresa un nombre para la armonía cromática.');
            return;
        }
        const cleanedSwatches = swatches.map((sw, idx) => ({
            ...sw,
            name: sw.name.trim() || `Tono ${idx + 1}`,
            hex: normalizeHex(sw.hex),
        }));

        setSaving(true);
        setErrorMessage(null);
        try {
            if (editingItem) {
                const { data, error } = await updateDesignLibraryItem(editingItem.id, {
                    category: 'color_palette',
                    title: title.trim(),
                    subtitle: subtitle.trim() || null,
                    description:
                        description.trim() || 'Composición cromática de colección.',
                    accent_hex: cleanedSwatches[0]?.hex || '#C5A880',
                    palette_swatches: cleanedSwatches,
                    is_signature: isSignature,
                });
                if (error || !data) {
                    setErrorMessage(
                        error || 'No fue posible actualizar la armonía cromática.'
                    );
                    return;
                }
                onSaved(data, true);
            } else {
                const { data, error } = await createDesignLibraryItem({
                    category: 'color_palette',
                    title: title.trim(),
                    subtitle: subtitle.trim() || 'Armonía de Autor',
                    description:
                        description.trim() || 'Composición cromática de colección.',
                    image_key: 'dress',
                    accent_hex: cleanedSwatches[0]?.hex || '#C5A880',
                    palette_swatches: cleanedSwatches,
                    tags: ['Paleta', 'Color', 'Autor'],
                    is_signature: isSignature,
                });
                if (error || !data) {
                    setErrorMessage(
                        error || 'No fue posible guardar la nueva armonía cromática.'
                    );
                    return;
                }
                onSaved(data, false);
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <View style={styles.header}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.eyebrow}>
                                ✦ MUESTRARIO PANTONE ATELIER · M04
                            </Text>
                            <Text style={styles.headerTitle}>
                                {editingItem
                                    ? `Editar Armonía: ${editingItem.title}`
                                    : 'Nueva Armonía Cromática de Firma'}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={onClose}
                            style={styles.closeBtn}
                            disabled={saving}
                        >
                            <Text style={styles.closeBtnText}>✕ Cerrar</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={styles.body}>
                        {/* TIRA PANTONE EN VIVO */}
                        <View style={styles.liveStrip}>
                            {swatches.map((sw) => (
                                <View
                                    key={sw.id}
                                    style={[
                                        styles.liveStripBlock,
                                        { backgroundColor: normalizeHex(sw.hex) },
                                    ]}
                                />
                            ))}
                        </View>

                        <View style={styles.metaGrid}>
                            <View style={{ flex: 1, minWidth: 220 }}>
                                <Text style={styles.fieldLabel}>NOMBRE DE LA ARMONÍA *</Text>
                                <TextInput
                                    value={title}
                                    onChangeText={setTitle}
                                    placeholder="Ej. Noche de Esmeralda & Oro"
                                    placeholderTextColor="#9A9086"
                                    style={styles.input}
                                />
                            </View>
                            <View style={{ flex: 1, minWidth: 220 }}>
                                <Text style={styles.fieldLabel}>COLECCIÓN / TEMPORADA</Text>
                                <TextInput
                                    value={subtitle}
                                    onChangeText={setSubtitle}
                                    placeholder="Ej. Gala 2027 · Alta Costura"
                                    placeholderTextColor="#9A9086"
                                    style={styles.input}
                                />
                            </View>
                        </View>

                        <View>
                            <Text style={styles.fieldLabel}>INSPIRACIÓN CROMÁTICA</Text>
                            <TextInput
                                value={description}
                                onChangeText={setDescription}
                                placeholder="Describe la atmósfera, luz y tejidos de esta paleta..."
                                placeholderTextColor="#9A9086"
                                style={styles.input}
                            />
                        </View>

                        <View style={styles.swatchesHeaderRow}>
                            <Text style={styles.fieldLabel}>
                                TONOS DE LA PALETA ({swatches.length}/6)
                            </Text>
                            {swatches.length < 6 ? (
                                <TouchableOpacity
                                    onPress={handleAddSwatch}
                                    style={styles.addSwatchBtn}
                                >
                                    <Text style={styles.addSwatchBtnText}>+ Añadir Tono</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <View style={{ gap: 10 }}>
                            {swatches.map((sw, idx) => {
                                const validHex = normalizeHex(sw.hex);
                                return (
                                    <View key={sw.id} style={styles.swatchCard}>
                                        <View style={styles.swatchTopRow}>
                                            <View
                                                style={[
                                                    styles.swatchDot,
                                                    { backgroundColor: validHex },
                                                ]}
                                            />
                                            <TextInput
                                                value={sw.name}
                                                onChangeText={(txt) =>
                                                    handleUpdateSwatch(sw.id, { name: txt })
                                                }
                                                placeholder={`Tono ${idx + 1}`}
                                                style={[styles.input, { flex: 1, minWidth: 140 }]}
                                            />
                                            <TextInput
                                                value={sw.hex}
                                                onChangeText={(txt) =>
                                                    handleUpdateSwatch(sw.id, { hex: txt })
                                                }
                                                placeholder="#C5A880"
                                                autoCapitalize="characters"
                                                style={[styles.input, { width: 100 }]}
                                            />
                                            {Platform.OS === 'web' ? (
                                                <input
                                                    type="color"
                                                    value={validHex}
                                                    onChange={(e: any) =>
                                                        handleUpdateSwatch(sw.id, {
                                                            hex: String(e.target.value || '').toUpperCase(),
                                                        })
                                                    }
                                                    style={{
                                                        width: 38,
                                                        height: 38,
                                                        borderRadius: 8,
                                                        border: '1px solid #E6D9C8',
                                                        backgroundColor: 'transparent',
                                                        cursor: 'pointer',
                                                    }}
                                                    title="Elegir color visualmente"
                                                />
                                            ) : null}
                                            {swatches.length > 2 ? (
                                                <TouchableOpacity
                                                    onPress={() => handleRemoveSwatch(sw.id)}
                                                    style={styles.removeBtn}
                                                >
                                                    <Text style={styles.removeBtnText}>✕</Text>
                                                </TouchableOpacity>
                                            ) : null}
                                        </View>

                                        {/* Puntos rápidos de alta costura */}
                                        <View style={styles.quickDotsRow}>
                                            {QUICK_COUTURE_HEXES.map((qHex) => (
                                                <TouchableOpacity
                                                    key={qHex}
                                                    onPress={() =>
                                                        handleUpdateSwatch(sw.id, { hex: qHex })
                                                    }
                                                    style={[
                                                        styles.quickDot,
                                                        { backgroundColor: qHex },
                                                        validHex === qHex && styles.quickDotActive,
                                                    ]}
                                                />
                                            ))}
                                        </View>

                                        {/* Rol y Acabado en Español */}
                                        <View style={styles.metaChipsRow}>
                                            {ROLE_OPTIONS.map((r) => {
                                                const active = sw.role === r.key;
                                                return (
                                                    <TouchableOpacity
                                                        key={r.key}
                                                        onPress={() =>
                                                            handleUpdateSwatch(sw.id, {
                                                                role: r.key,
                                                            })
                                                        }
                                                        style={[
                                                            styles.miniChip,
                                                            active && styles.miniChipActive,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.miniChipText,
                                                                active && styles.miniChipTextActive,
                                                            ]}
                                                        >
                                                            {r.label}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                        <View style={styles.metaChipsRow}>
                                            {FINISH_OPTIONS.map((f) => {
                                                const active = sw.finish === f.key;
                                                return (
                                                    <TouchableOpacity
                                                        key={f.key}
                                                        onPress={() =>
                                                            handleUpdateSwatch(sw.id, {
                                                                finish: f.key,
                                                            })
                                                        }
                                                        style={[
                                                            styles.miniChip,
                                                            active && styles.miniChipGoldActive,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.miniChipText,
                                                                active && { color: '#171411' },
                                                            ]}
                                                        >
                                                            {f.label}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    </ScrollView>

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
                                disabled={saving}
                            >
                                <Text style={styles.cancelBtnText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => void handleSave()}
                                style={styles.saveBtn}
                                disabled={saving}
                            >
                                <Text style={styles.saveBtnText}>
                                    {saving ? 'Guardando...' : '✓ Guardar Armonía Cromática'}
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
        maxWidth: 780,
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
        gap: 14,
    },
    liveStrip: {
        flexDirection: 'row',
        height: 44,
        borderRadius: 10,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.sand,
    },
    liveStripBlock: {
        flex: 1,
        height: '100%',
    },
    metaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    fieldLabel: {
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.textSecondary,
        marginBottom: 4,
        fontFamily: typography.sans,
    },
    input: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13.5,
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    swatchesHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    addSwatchBtn: {
        backgroundColor: '#171411',
        borderRadius: 8,
        paddingVertical: 7,
        paddingHorizontal: 12,
    },
    addSwatchBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    swatchCard: {
        backgroundColor: colors.ivoryWarm,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 12,
        gap: 8,
    },
    swatchTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    swatchDot: {
        width: 34,
        height: 34,
        borderRadius: 17,
        borderWidth: 1.5,
        borderColor: '#C5A880',
    },
    removeBtn: {
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#FAF2F2',
        borderWidth: 1,
        borderColor: '#E8C5C5',
    },
    removeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#9E3B3B',
    },
    quickDotsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 7,
    },
    quickDot: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 1,
        borderColor: '#D6C7B2',
    },
    quickDotActive: {
        borderWidth: 2,
        borderColor: '#171411',
    },
    metaChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    miniChip: {
        paddingVertical: 4,
        paddingHorizontal: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
    },
    miniChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    miniChipGoldActive: {
        backgroundColor: '#DFBD83',
        borderColor: '#A78350',
    },
    miniChipText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    miniChipTextActive: {
        color: '#F8F2E9',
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
    },
});
