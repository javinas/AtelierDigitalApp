// ==============================================================================
// ATELIER DIGITAL — MODAL: COPILOTO DE IA CONSULTIVO (M02.13)
// Archivo: src/components/pattern/AICopilotModal.tsx
// ==============================================================================
// Proporciona asistencia de diseño opcional y explicaciones técnicas de alta costura.
// No ejecuta fórmulas arbitrarias; toda propuesta requiere aprobación de la diseñadora.
// ==============================================================================

import React, { useState } from 'react';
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
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
    AICopilotService,
    AIPatternSuggestion,
    formatCopilotParameterEs,
} from '../../services/aiCopilotService';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { GarmentDesignParameters } from '../../types/pattern/ease';
import { GarmentType } from '../../types/pattern/pattern';

interface AICopilotModalProps {
    visible: boolean;
    garmentType: GarmentType;
    currentParams: GarmentDesignParameters;
    engineWarnings: string[];
    isFromHub?: boolean;
    onNavigateToStudio?: (workflow: 'direct_pattern' | 'creation_pattern' | 'free_pattern') => void;
    onClose: () => void;
    onApplyParameters: (params: Partial<GarmentDesignParameters>) => void;
}

export function AICopilotModal({
    visible,
    garmentType,
    currentParams,
    engineWarnings,
    isFromHub = false,
    onNavigateToStudio,
    onClose,
    onApplyParameters,
}: AICopilotModalProps) {
    const [prompt, setPrompt] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);
    const [suggestion, setSuggestion] = useState<AIPatternSuggestion | null>(null);
    const [referenceImageUri, setReferenceImageUri] = useState<string | null>(null);
    const [referenceImageBase64, setReferenceImageBase64] = useState<string | null>(null);
    const [referenceImageMimeType, setReferenceImageMimeType] = useState<string | null>(null);
    const [photoNotice, setPhotoNotice] = useState<string | null>(null);
    const [generatingFigurin, setGeneratingFigurin] = useState<boolean>(false);
    const [figurinImageUrl, setFigurinImageUrl] = useState<string | null>(null);
    const [figurinNotice, setFigurinNotice] = useState<string | null>(null);

    const copilotStatus = AICopilotService.getStatus();
    const explainedWarnings = AICopilotService.explainEngineWarnings(engineWarnings);

    const handlePickReferencePhoto = async () => {
        setPhotoNotice(null);
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: false,
                base64: true,
                quality: 0.65,
            });
            if (!result.canceled && result.assets && result.assets.length > 0) {
                const asset = result.assets[0];
                let cleanBase64 = asset.base64 || null;
                let detectedMime = asset.mimeType || 'image/jpeg';

                if (!cleanBase64 && asset.uri?.startsWith('data:')) {
                    const match = asset.uri.match(/^data:([^;]+);base64,(.+)$/i);
                    if (match) {
                        detectedMime = match[1];
                        cleanBase64 = match[2];
                    }
                } else if (cleanBase64?.startsWith('data:')) {
                    const match = cleanBase64.match(/^data:([^;]+);base64,(.+)$/i);
                    if (match) {
                        detectedMime = match[1];
                        cleanBase64 = match[2];
                    }
                }

                setReferenceImageUri(asset.uri);
                setReferenceImageBase64(cleanBase64);
                setReferenceImageMimeType(detectedMime);
                setFigurinImageUrl(null);
                setPhotoNotice(
                    'Foto cargada. Presiona "Interpretar Descripción / Analizar Foto" para que la diseñadora IA analice la prenda.'
                );
            }
        } catch {
            setPhotoNotice(
                'No fue posible abrir el selector de imágenes en este dispositivo.'
            );
        }
    };

    const handleConsult = async () => {
        if (!prompt.trim() && !referenceImageBase64) return;
        setLoading(true);
        setPhotoNotice(null);
        setFigurinNotice(null);
        setFigurinImageUrl(null);
        try {
            const res = await AICopilotService.analyzeWithAI({
                prompt,
                imageBase64: referenceImageBase64,
                imageMimeType: referenceImageMimeType,
                garmentType,
            });
            if (res.interpretedDescription) {
                setPrompt(res.interpretedDescription);
            }
            if (res.suggestion) {
                setSuggestion(res.suggestion);
            }
            if (res.notice) {
                setPhotoNotice(res.notice);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleGenerateFigurin = async () => {
        if (!suggestion) return;
        setGeneratingFigurin(true);
        setFigurinNotice(null);
        try {
            const parametersSummaryEs = Object.entries(suggestion.suggestedParameters)
                .map(([k, v]) => {
                    const formatted = formatCopilotParameterEs(k, v);
                    return `${formatted.label}: ${formatted.valueLabel}`;
                })
                .join(', ');

            const res = await AICopilotService.generateFigurinImage({
                prompt: prompt.trim() || suggestion.rationaleSpanish,
                parametersSummaryEs,
            });

            if (res.imageDataUrl) {
                setFigurinImageUrl(res.imageDataUrl);
            } else {
                setFigurinNotice(
                    res.error || 'No fue posible generar el figurín editorial en este momento.'
                );
            }
        } finally {
            setGeneratingFigurin(false);
        }
    };

    const handleApply = (targetWorkflow?: 'direct_pattern' | 'creation_pattern' | 'free_pattern') => {
        if (suggestion) {
            onApplyParameters(suggestion.suggestedParameters);
            onClose();
            if (targetWorkflow && onNavigateToStudio) {
                onNavigateToStudio(targetWorkflow);
            }
        }
    };

    return (
        <Modal visible={visible} animationType="slide" transparent>
            <View style={styles.overlay}>
                <View style={styles.container}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerTextCol}>
                            <Text style={styles.superTitle}>✦ ASISTENCIA DE ALTA COSTURA</Text>
                            <Text style={styles.title}>Copiloto Consultivo de Patronaje</Text>
                            <Text style={styles.subtitle}>{copilotStatus.providerName}</Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <Text style={styles.closeBtnText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView style={styles.content}>
                        {/* Indicador de Seguridad y Desacoplamiento */}
                        <View style={styles.securityBanner}>
                            <Text style={styles.securityTitle}>🛡️ Reglas de Seguridad Activas</Text>
                            <Text style={styles.securityText}>
                                El copiloto propone parámetros estilísticos estructurados. El motor matemático es
                                100% determinístico y ninguna fórmula es alterada por inteligencia artificial.
                            </Text>
                        </View>

                        {/* Explicación de advertencias si existen */}
                        {explainedWarnings.length > 0 && (
                            <View style={styles.warningsSection}>
                                <Text style={styles.sectionHeader}>Explicación de Avisos Técnicos del Motor:</Text>
                                {explainedWarnings.map((w, idx) => (
                                    <View key={idx} style={styles.warningItem}>
                                        <Text style={styles.warningText}>{w}</Text>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* Referencia Visual (Foto de Prenda o Modelo — Opcional) */}
                        <View style={styles.photoBox}>
                            <View style={styles.photoHeaderRow}>
                                <View style={{ flex: 1, minWidth: 180 }}>
                                    <Text style={styles.sectionHeader}>
                                        Referencia Visual (Foto de Prenda o Modelo — Opcional)
                                    </Text>
                                    <Text style={styles.photoSubtext}>
                                        Adjunta una fotografía para tenerla a la vista mientras describes la prenda.
                                    </Text>
                                </View>
                                <View style={styles.photoActionsRow}>
                                    <TouchableOpacity
                                        style={styles.photoUploadBtn}
                                        onPress={handlePickReferencePhoto}
                                    >
                                        <Text style={styles.photoUploadBtnText}>
                                            {referenceImageUri ? 'Cambiar Foto' : 'Cargar Foto de Referencia'}
                                        </Text>
                                    </TouchableOpacity>
                                    {referenceImageUri && (
                                        <TouchableOpacity
                                            style={styles.photoRemoveBtn}
                                            onPress={() => {
                                                setReferenceImageUri(null);
                                                setReferenceImageBase64(null);
                                                setReferenceImageMimeType(null);
                                                setPhotoNotice(null);
                                            }}
                                        >
                                            <Text style={styles.photoRemoveBtnText}>Quitar foto</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>

                            {referenceImageUri && (
                                <View style={styles.photoPreviewWrap}>
                                    <Image
                                        source={{ uri: referenceImageUri }}
                                        style={styles.photoPreview}
                                        resizeMode="contain"
                                    />
                                </View>
                            )}

                            {photoNotice && (
                                <View style={styles.inlineNoticeBox}>
                                    <Text style={styles.inlineNoticeText}>{photoNotice}</Text>
                                </View>
                            )}
                        </View>

                        {/* Consulta de diseño */}
                        <Text style={styles.sectionHeader}>Describir estilo deseado para sugerir parámetros:</Text>
                        <TextInput
                            style={styles.promptInput}
                            placeholder="Ej. Vestido evasé midi con escote en V y manga francesa para fiesta..."
                            placeholderTextColor={colors.textMuted}
                            multiline
                            numberOfLines={3}
                            value={prompt}
                            onChangeText={setPrompt}
                        />

                        {/* Ideas rápidas */}
                        <View style={styles.quickPrompts}>
                            {[
                                'Vestido evasé gala con escote barco y pinza francesa',
                                'Silueta imperio midi con escote cuadrado y manga francesa',
                                'Falda sirena midi con talle bajo',
                                'Chaqueta sastre con manga larga y escote en V',
                            ].map((q) => (
                                <TouchableOpacity
                                    key={q}
                                    style={styles.quickChip}
                                    onPress={() => setPrompt(q)}
                                >
                                    <Text style={styles.quickChipText}>{q}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <TouchableOpacity
                            style={[
                                styles.consultBtn,
                                (loading || (!prompt.trim() && !referenceImageBase64)) && { opacity: 0.55 },
                            ]}
                            onPress={handleConsult}
                            disabled={loading || (!prompt.trim() && !referenceImageBase64)}
                        >
                            {loading ? (
                                <ActivityIndicator color="#FFFFFF" size="small" />
                            ) : (
                                <Text style={styles.consultBtnText}>
                                    {referenceImageBase64
                                        ? 'Interpretar Descripción / Analizar Foto'
                                        : 'Interpretar Descripción'}
                                </Text>
                            )}
                        </TouchableOpacity>

                        {/* Propuesta del Copiloto */}
                        {suggestion && (
                            <View style={styles.proposalBox}>
                                <Text style={styles.proposalTitle}>Propuesta Estructurada para Katherine Carroll:</Text>
                                <Text style={styles.proposalRationale}>{suggestion.rationaleSpanish}</Text>

                                <View style={styles.paramsTable}>
                                    {Object.entries(suggestion.suggestedParameters).map(([k, v]) => {
                                        const formatted = formatCopilotParameterEs(k, v);
                                        return (
                                            <View key={k} style={styles.paramRow}>
                                                <Text style={styles.paramKey}>{formatted.label}:</Text>
                                                <Text style={styles.paramVal}>{formatted.valueLabel}</Text>
                                            </View>
                                        );
                                    })}
                                </View>

                                {/* Ficha Visual de la Propuesta — Estilo By Katherine Carroll */}
                                <View style={styles.visualCard}>
                                    <Text style={styles.visualCardEyebrow}>
                                        ✦ FICHA VISUAL DE LA PROPUESTA — ESTILO BY KATHERINE CARROLL
                                    </Text>
                                    <View style={styles.visualBadgesRow}>
                                        {Object.entries(suggestion.suggestedParameters).map(([k, v]) => {
                                            const formatted = formatCopilotParameterEs(k, v);
                                            return (
                                                <View key={k} style={styles.visualBadge}>
                                                    <Text style={styles.visualBadgeLabel}>{formatted.label}</Text>
                                                    <Text style={styles.visualBadgeVal}>{formatted.valueLabel}</Text>
                                                </View>
                                            );
                                        })}
                                    </View>

                                    <TouchableOpacity
                                        style={[styles.figurinBtn, generatingFigurin && { opacity: 0.6 }]}
                                        onPress={handleGenerateFigurin}
                                        disabled={generatingFigurin}
                                    >
                                        {generatingFigurin ? (
                                            <ActivityIndicator color={colors.atelierBlack} size="small" />
                                        ) : (
                                            <Text style={styles.figurinBtnText}>
                                                ✦ Generar Figurín IA By Katherine Carroll
                                            </Text>
                                        )}
                                    </TouchableOpacity>

                                    {figurinImageUrl && (
                                        <View style={styles.figurinPreviewWrap}>
                                            <Image
                                                source={{ uri: figurinImageUrl }}
                                                style={styles.figurinImage}
                                                resizeMode="contain"
                                            />
                                        </View>
                                    )}

                                    {figurinNotice && (
                                        <View style={styles.inlineNoticeBox}>
                                            <Text style={styles.inlineNoticeText}>{figurinNotice}</Text>
                                        </View>
                                    )}
                                </View>

                                {isFromHub && (
                                    <View style={styles.hubNoticeBox}>
                                        <Text style={styles.hubNoticeText}>
                                            Estás consultando desde el Hub principal: al aprobar, estos parámetros
                                            quedarán precargados en el motor CAD. Elige un flujo para trazar la
                                            prenda o solo déjalos aplicados.
                                        </Text>
                                    </View>
                                )}

                                <View style={styles.applyActionsRow}>
                                    <TouchableOpacity style={styles.applyBtn} onPress={() => handleApply()}>
                                        <Text style={styles.applyBtnText}>
                                            Aprobar y Aplicar Parámetros al Motor
                                        </Text>
                                    </TouchableOpacity>

                                    {isFromHub && onNavigateToStudio && (
                                        <>
                                            <TouchableOpacity
                                                style={styles.applyNavPrimaryBtn}
                                                onPress={() => handleApply('direct_pattern')}
                                            >
                                                <Text style={styles.applyNavPrimaryBtnText}>
                                                    Aplicar e Ir a Patronaje Directo →
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.applyNavSecondaryBtn}
                                                onPress={() => handleApply('creation_pattern')}
                                            >
                                                <Text style={styles.applyNavSecondaryBtnText}>
                                                    Ir a Creaciones
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.applyNavSecondaryBtn}
                                                onPress={() => handleApply('free_pattern')}
                                            >
                                                <Text style={styles.applyNavSecondaryBtnText}>
                                                    Patrón Libre
                                                </Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                </View>
                            </View>
                        )}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.72)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 14,
    },
    container: {
        backgroundColor: '#FBF8F3',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        width: '100%',
        maxWidth: 680,
        maxHeight: '92%',
        overflow: 'hidden',
    },
    header: {
        padding: 18,
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(200, 168, 112, 0.35)',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
    },
    headerTextCol: {
        flex: 1,
        paddingRight: 8,
    },
    superTitle: {
        fontSize: 10,
        letterSpacing: 1.8,
        fontWeight: '800',
        color: '#C8A870',
        marginBottom: 3,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FBF8F3',
        fontFamily: typography.serif,
    },
    subtitle: {
        fontSize: 12,
        color: '#C9BCAE',
        marginTop: 3,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.3)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#F5EFE6',
    },
    content: {
        padding: 20,
    },
    securityBanner: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 12,
        marginBottom: 16,
    },
    securityTitle: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 4,
    },
    securityText: {
        fontSize: 11,
        color: colors.textSecondary,
        lineHeight: 16,
    },
    warningsSection: {
        marginBottom: 16,
    },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    warningItem: {
        backgroundColor: colors.surfaceSubtle,
        borderLeftWidth: 3,
        borderLeftColor: colors.accent,
        padding: 8,
        borderRadius: 4,
        marginBottom: 6,
    },
    warningText: {
        fontSize: 11,
        color: colors.textSecondary,
        lineHeight: 16,
    },
    promptInput: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 12,
        fontSize: 13,
        color: colors.textPrimary,
        backgroundColor: colors.surfaceSubtle,
        minHeight: 75,
        textAlignVertical: 'top',
        marginBottom: 10,
    },
    quickPrompts: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 14,
    },
    quickChip: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderWidth: 1,
        borderColor: colors.border,
    },
    quickChipText: {
        fontSize: 11,
        color: colors.textSecondary,
    },
    consultBtn: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 4,
        paddingVertical: 10,
        alignItems: 'center',
    },
    consultBtnText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    proposalBox: {
        marginTop: 20,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.accent,
        borderRadius: 6,
        padding: 16,
    },
    proposalTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.accent,
        marginBottom: 6,
    },
    proposalRationale: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 17,
        marginBottom: 10,
    },
    paramsTable: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 4,
        padding: 10,
        marginBottom: 12,
        gap: 4,
    },
    paramRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 6,
        paddingVertical: 2,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(197, 168, 128, 0.18)',
    },
    paramKey: {
        fontSize: 12,
        color: colors.textPrimary,
        fontWeight: '700',
    },
    paramVal: {
        fontSize: 12,
        color: colors.accent,
        fontWeight: '600',
    },
    photoBox: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 12,
        marginBottom: 14,
    },
    photoHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    photoSubtext: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: -4,
    },
    photoActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        maxWidth: '100%',
    },
    photoUploadBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.accent,
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    photoUploadBtnText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    photoRemoveBtn: {
        backgroundColor: '#FAF2F2',
        borderWidth: 1,
        borderColor: '#E8C5C5',
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    photoRemoveBtnText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#9E3B3B',
    },
    photoPreviewWrap: {
        marginTop: 10,
        backgroundColor: '#FFFFFF',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 8,
        alignItems: 'center',
    },
    photoPreview: {
        width: '100%',
        height: 170,
        borderRadius: 4,
    },
    inlineNoticeBox: {
        marginTop: 10,
        backgroundColor: '#FFF9EC',
        borderWidth: 1,
        borderColor: '#E5CFA3',
        borderRadius: 4,
        padding: 9,
    },
    inlineNoticeText: {
        fontSize: 11,
        color: '#6E5329',
        lineHeight: 16,
    },
    visualCard: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5CFA3',
        borderRadius: 6,
        padding: 12,
        marginBottom: 12,
    },
    visualCardEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.accent,
        marginBottom: 8,
    },
    visualBadgesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 10,
    },
    visualBadge: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 5,
    },
    visualBadgeLabel: {
        fontSize: 9,
        fontWeight: '700',
        color: colors.textMuted,
    },
    visualBadgeVal: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textPrimary,
        marginTop: 1,
    },
    figurinBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.atelierBlack,
        borderRadius: 4,
        paddingVertical: 8,
        paddingHorizontal: 12,
        alignItems: 'center',
    },
    figurinBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    figurinPreviewWrap: {
        marginTop: 10,
        backgroundColor: '#FAF8F4',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        padding: 10,
        alignItems: 'center',
    },
    figurinImage: {
        width: '100%',
        height: 340,
        borderRadius: 4,
    },
    hubNoticeBox: {
        backgroundColor: '#F3F7F4',
        borderWidth: 1,
        borderColor: '#C4DBC9',
        borderRadius: 4,
        padding: 9,
        marginBottom: 10,
    },
    hubNoticeText: {
        fontSize: 11,
        color: '#2F5237',
        lineHeight: 16,
    },
    applyActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        maxWidth: '100%',
    },
    applyBtn: {
        backgroundColor: colors.accent,
        borderRadius: 4,
        paddingVertical: 10,
        paddingHorizontal: 14,
        alignItems: 'center',
        flexGrow: 1,
    },
    applyBtnText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '600',
    },
    applyNavPrimaryBtn: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 4,
        paddingVertical: 10,
        paddingHorizontal: 14,
        alignItems: 'center',
        flexGrow: 1,
    },
    applyNavPrimaryBtnText: {
        color: '#FAF8F4',
        fontSize: 12,
        fontWeight: '600',
    },
    applyNavSecondaryBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 4,
        paddingVertical: 9,
        paddingHorizontal: 12,
        alignItems: 'center',
    },
    applyNavSecondaryBtnText: {
        color: colors.textPrimary,
        fontSize: 11,
        fontWeight: '600',
    },
});
