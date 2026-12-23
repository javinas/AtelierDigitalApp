// ==============================================================================
// ATELIER DIGITAL — SUBCOMPONENTE: VISTA DETALLADA DE CREACIÓN
// Archivo: src/components/creations/CreationDetailView.tsx
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    Image,
    Modal,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { GARMENT_PACKAGES } from '../../engine/pattern/catalog/garmentPackages';
import { MASTER_MEASUREMENT_CATALOG } from '../../engine/pattern/catalog/masterCatalog';
import {
    AnatomicalPerspective,
    BodyDemographicType,
} from '../../engine/pattern/catalog/anatomicalMapping';
import { Creation, CreationStatus } from '../../types/creation';
import { DesignProposal } from '../../types/commercial';
import { CreationMoodboard } from '../../types/design';
import { MeasurementSession } from '../../types/pattern/measurement';
import { PatternExecution } from '../../types/pattern/pattern';
import {
    fetchCommercialProfile,
    fetchProposalsByCreation,
} from '../../services/commercialService';
import { fetchMoodboardByCreation } from '../../services/designService';
import { fetchClientMeasurementSessions } from '../../services/measurementService';
import { AtelierGrandAnatomicalMannequin } from '../pattern/AtelierGrandAnatomicalMannequin';
import {
    NECKLINE_OPTIONS,
    SILHOUETTE_OPTIONS,
    SLEEVE_OPTIONS,
} from '../../services/designMockData';
import { styles } from './creationsModuleStyles';
import { CreationMaterialsTab } from '../commercial/CreationMaterialsTab';
import { CreationQuotesTab } from '../commercial/CreationQuotesTab';
import { ProjectExecutionTab } from '../commercial/ProjectExecutionTab';
import { FinancialControlTab } from '../commercial/FinancialControlTab';
import { CreationLogbookTab } from '../commercial/CreationLogbookTab';
import { CreationMoodboardTab } from '../design/CreationMoodboardTab';
import { CreationFittingTab } from '../fitting/CreationFittingTab';
import {
    CreationDetailTab,
    GARMENT_TYPE_LABELS,
    getCreationPhoto,
    getCreationStages,
    STATUS_LABELS,
    TYPE_LABELS,
} from './creationsModel';

export interface CreationDetailViewProps {
    selectedCreation: Creation;
    setSelectedCreation: (c: Creation | null) => void;
    returnOriginLabel?: string | null;
    onReturnToOrigin?: () => void;
    handleOpenEditModal: () => void;
    handleChangeStatus: (status: CreationStatus) => void;
    onOpenClient?: (clientId: string) => void;
    detailActiveTab: CreationDetailTab;
    setDetailActiveTab: (tab: CreationDetailTab) => void;
    setIsLinkSessionModalOpen: (open: boolean) => void;
    handleSelectSessionToLink: (sessionId: string | null) => void;
    setIsCadOpen: (open: boolean) => void;
}

export const CreationDetailView: React.FC<CreationDetailViewProps> = ({
    selectedCreation,
    setSelectedCreation,
    returnOriginLabel,
    onReturnToOrigin,
    handleOpenEditModal,
    handleChangeStatus,
    onOpenClient,
    detailActiveTab,
    setDetailActiveTab,
    setIsLinkSessionModalOpen,
    handleSelectSessionToLink,
    setIsCadOpen,
}) => {
    const [cadMoodboardRef, setCadMoodboardRef] = useState<CreationMoodboard | null>(null);
    const [activeProposal, setActiveProposal] = useState<DesignProposal | null>(null);
    const [linkedSessionFull, setLinkedSessionFull] = useState<MeasurementSession | null>(null);
    const [showMeasuresModal, setShowMeasuresModal] = useState<boolean>(false);
    const [measuresModalMode, setMeasuresModalMode] = useState<'table' | 'mannequin'>('table');
    const [mannequinPerspective, setMannequinPerspective] = useState<AnatomicalPerspective>('front');
    const [mannequinDemographic, setMannequinDemographic] = useState<BodyDemographicType>('woman');
    const [mannequinViewMode, setMannequinViewMode] = useState<'full_body' | 'torso'>('full_body');
    const [mannequinDensity, setMannequinDensity] = useState<'summary' | 'all'>('all');
    const [selectedMeasureCode, setSelectedMeasureCode] = useState<string | null>(null);

    const effectiveLinkedSession = useMemo(() => {
        if (!selectedCreation.session_id) return null;
        return linkedSessionFull?.id === selectedCreation.session_id ? linkedSessionFull : null;
    }, [linkedSessionFull, selectedCreation.session_id]);

    const linkedMeasurementsMm = useMemo(() => {
        const out: Record<string, number> = {};
        if (!effectiveLinkedSession?.values) return out;
        Object.entries(effectiveLinkedSession.values).forEach(([code, item]) => {
            if (item && typeof item.value_mm === 'number' && item.value_mm > 0) {
                out[code] = item.value_mm;
            }
        });
        return out;
    }, [effectiveLinkedSession]);

    const keyPreviewMeasures = useMemo(() => {
        const keyCodes = [
            { code: 'contorno_busto', short: 'Busto' },
            { code: 'contorno_cintura', short: 'Cintura' },
            { code: 'contorno_cadera', short: 'Cadera' },
            { code: 'largo_talle_delantero', short: 'Talle Del.' },
            { code: 'largo_talle_espalda', short: 'Talle Esp.' },
            { code: 'profundidad_cintura_cadera', short: 'Cint.-Cadera' },
            { code: 'ancho_espalda', short: 'Espalda' },
            { code: 'estatura', short: 'Estatura' },
        ];
        return keyCodes
            .map((k) => ({ ...k, mm: linkedMeasurementsMm[k.code] }))
            .filter((k) => typeof k.mm === 'number' && k.mm > 0);
    }, [linkedMeasurementsMm]);

    const registeredCatalogMeasures = useMemo(() => {
        return MASTER_MEASUREMENT_CATALOG.filter((m) => linkedMeasurementsMm[m.code] > 0);
    }, [linkedMeasurementsMm]);

    useEffect(() => {
        let isActive = true;
        if (selectedCreation?.id) {
            fetchMoodboardByCreation(selectedCreation.id, selectedCreation.name).then((res) => {
                if (isActive) setCadMoodboardRef(res.data);
            });

            if (selectedCreation.client_id && selectedCreation.session_id) {
                fetchClientMeasurementSessions(selectedCreation.client_id, true)
                    .then((sessions) => {
                        if (!isActive) return;
                        const match = sessions.find((s) => s.id === selectedCreation.session_id) || null;
                        setLinkedSessionFull(match);
                    })
                    .catch(() => {
                        if (isActive) setLinkedSessionFull(null);
                    });
            }

            Promise.all([
                fetchCommercialProfile(selectedCreation.id),
                fetchProposalsByCreation(selectedCreation.id),
            ]).then(([profileRes, proposalsRes]) => {
                if (!isActive) return;
                const list = proposalsRes.data || [];
                const profileActiveId = profileRes.data?.active_proposal_id;
                const resolved =
                    (profileActiveId ? list.find((p) => p.id === profileActiveId) : null) ||
                    list.find((p) => p.status === 'approved') ||
                    list[0] ||
                    null;
                setActiveProposal(resolved);
            });
        }

        return () => {
            isActive = false;
        };
    }, [selectedCreation?.id, selectedCreation?.name, selectedCreation?.client_id, selectedCreation?.session_id, detailActiveTab]);

    const silhouetteLabel =
        SILHOUETTE_OPTIONS.find((s) => s.code === cadMoodboardRef?.silhouette_code)?.label ||
        'Evasé Imperial';
    const necklineLabel =
        NECKLINE_OPTIONS.find((n) => n.code === cadMoodboardRef?.neckline_code)?.label ||
        'Reina Ana';
    const sleeveLabel =
        SLEEVE_OPTIONS.find((s) => s.code === cadMoodboardRef?.sleeve_code)?.label ||
        'Sastre Estructurada';

    return (
        <ScrollView contentContainerStyle={styles.detailScrollContent}>
            {/* Barra de navegación interna del detalle */}
            <View style={[styles.detailNavBar, { flexWrap: 'wrap', gap: 8 }]}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    {onReturnToOrigin && returnOriginLabel ? (
                        <TouchableOpacity
                            onPress={onReturnToOrigin}
                            style={{
                                backgroundColor: '#171411',
                                borderWidth: 1,
                                borderColor: '#A78350',
                                borderRadius: 6,
                                paddingHorizontal: 12,
                                paddingVertical: 6,
                            }}
                            activeOpacity={0.85}
                        >
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#F8F2E9' }}>
                                ← {returnOriginLabel}
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                        onPress={() => setSelectedCreation(null)}
                        style={styles.detailBackBtn}
                    >
                        <Text style={styles.detailBackBtnText}>← Volver a la Lista de Creaciones</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.detailNavActions}>
                    <TouchableOpacity
                        style={styles.editCreationBtn}
                        onPress={handleOpenEditModal}
                    >
                        <Text style={styles.editCreationBtnText}>✎ Editar Creación</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Tarjeta Editorial de la Creación */}
            <View style={styles.creationCardHeader}>
                <View style={styles.creationHeaderTopRow}>
                    <Image
                        source={getCreationPhoto(selectedCreation)}
                        style={styles.detailHeaderPhoto}
                        resizeMode="cover"
                    />
                    <View style={{ flex: 1, minWidth: 200 }}>
                        <View style={styles.badgeRow}>
                            <View
                                style={[
                                    styles.statusBadge,
                                    {
                                        backgroundColor: (STATUS_LABELS[selectedCreation.status] || STATUS_LABELS.draft).bg,
                                        borderColor: (STATUS_LABELS[selectedCreation.status] || STATUS_LABELS.draft).border,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.statusBadgeText,
                                        { color: (STATUS_LABELS[selectedCreation.status] || STATUS_LABELS.draft).color },
                                    ]}
                                >
                                    {(STATUS_LABELS[selectedCreation.status] || STATUS_LABELS.draft).label.toUpperCase()}
                                </Text>
                            </View>
                            <View style={styles.typeBadge}>
                                <Text style={styles.typeBadgeText}>
                                    {TYPE_LABELS[selectedCreation.creation_type]}
                                </Text>
                            </View>
                        </View>
                        <Text style={styles.creationTitle}>{selectedCreation.name}</Text>
                        {selectedCreation.occasion && (
                            <Text style={styles.creationOccasion}>
                                Ocasión: {selectedCreation.occasion}
                            </Text>
                        )}
                    </View>

                    {/* Selector rápido de estado */}
                    <View style={styles.statusQuickSwitchBox}>
                        <Text style={styles.quickSwitchLabel}>CAMBIAR ESTADO:</Text>
                        <View style={styles.statusChipsGrid}>
                            {(['draft', 'active', 'fitting', 'approved', 'production', 'completed', 'cancelled'] as CreationStatus[]).map((st) => (
                                <TouchableOpacity
                                    key={st}
                                    style={[
                                        styles.statusChip,
                                        selectedCreation.status === st && styles.statusChipActive,
                                    ]}
                                    onPress={() => handleChangeStatus(st)}
                                >
                                    <Text
                                        style={[
                                            styles.statusChipText,
                                            selectedCreation.status === st && styles.statusChipTextActive,
                                        ]}
                                    >
                                        {STATUS_LABELS[st].label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                </View>

                {/* Descripción / Concepto artístico */}
                {selectedCreation.description ? (
                    <View style={styles.conceptBox}>
                        <Text style={styles.conceptBoxLabel}>CONCEPTO & DESCRIPCIÓN DEL PROYECTO</Text>
                        <Text style={styles.conceptBoxText}>{selectedCreation.description}</Text>
                    </View>
                ) : null}

                {/* Datos de la Clienta */}
                <View style={styles.clientInfoStrip}>
                    <View style={styles.clientAvatar}>
                        <Text style={styles.clientAvatarText}>
                            {selectedCreation.client?.full_name?.slice(0, 2).toUpperCase() || 'LM'}
                        </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 200 }}>
                        <Text style={styles.clientNameLabel}>
                            CLIENTA ASOCIADA · ALTA COSTURA
                        </Text>
                        <Text style={styles.clientFullName}>
                            {selectedCreation.client?.full_name || 'Clienta no identificada'}
                        </Text>
                        <Text style={styles.clientSubDetail}>
                            {selectedCreation.client?.city ? `📍 ${selectedCreation.client.city}  ·  ` : ''}
                            {selectedCreation.client?.phone ? `📞 ${selectedCreation.client.phone}  ·  ` : ''}
                            {selectedCreation.client?.email || ''}
                        </Text>
                        {selectedCreation.person && (
                            <Text style={[styles.clientSubDetail, { color: colors.champagneGold, fontWeight: '700', marginTop: 4 }]}>
                                👤 Sujeto Medido: {selectedCreation.person.full_name} ({selectedCreation.person.demographic_category})
                            </Text>
                        )}
                    </View>
                    {selectedCreation.target_date && (
                        <View style={styles.targetDateBox}>
                            <Text style={styles.targetDateLabel}>FECHA OBJETIVO</Text>
                            <Text style={styles.targetDateValue}>{selectedCreation.target_date}</Text>
                        </View>
                    )}
                    {onOpenClient && selectedCreation.client_id ? (
                        <TouchableOpacity
                            style={styles.viewClientDirBtn}
                            onPress={() => onOpenClient(selectedCreation.client_id)}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.viewClientDirBtnText}>
                                Ver ficha de clienta →
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                {/* Evolución Editorial del Proyecto (7 etapas) */}
                <View style={styles.detailStepperBox}>
                    <Text style={styles.detailStepperHeader}>PROGRESO EDITORIAL DE LA PRENDA</Text>
                    <View style={styles.stepperRow}>
                        {getCreationStages(selectedCreation).map((stg, idx, arr) => (
                            <React.Fragment key={stg.id}>
                                <View style={styles.stepperNode}>
                                    <View
                                        style={[
                                            styles.stepperDot,
                                            stg.status === 'completed' && styles.stepperDotCompleted,
                                            stg.status === 'current' && styles.stepperDotCurrent,
                                            stg.status === 'cancelled' && styles.stepperDotCancelled,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.stepperDotText,
                                                stg.status === 'completed' && styles.stepperDotTextCompleted,
                                                stg.status === 'current' && styles.stepperDotTextCurrent,
                                            ]}
                                        >
                                            {stg.status === 'completed' ? '✓' : stg.status === 'current' ? '●' : stg.status === 'cancelled' ? '✕' : (idx + 1).toString()}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.stepperLabel,
                                            stg.status === 'completed' && styles.stepperLabelCompleted,
                                            stg.status === 'current' && styles.stepperLabelCurrent,
                                        ]}
                                    >
                                        {stg.label}
                                    </Text>
                                </View>
                                {idx < arr.length - 1 && (
                                    <View
                                        style={[
                                            styles.stepperLine,
                                            stg.status === 'completed' && arr[idx + 1].status !== 'pending' && styles.stepperLineCompleted,
                                        ]}
                                    />
                                )}
                            </React.Fragment>
                        ))}
                    </View>
                </View>
            </View>

            {/* Barra de Navegación Editorial por Pestañas (Sección 14) */}
            <View style={styles.detailTabsContainer}>
                <View style={styles.detailTabsScroll}>
                    {[
                        { id: 'resumen', label: 'Resumen' },
                        { id: 'concepto', label: 'Concepto & Moodboard' },
                        { id: 'medidas', label: 'Medidas' },
                        { id: 'patronaje', label: 'Patronaje' },
                        { id: 'fitting', label: 'Fitting' },
                        { id: 'materiales', label: 'Materiales' },
                        { id: 'cotizaciones', label: 'Cotizaciones' },
                        { id: 'confeccion', label: 'Confección' },
                        { id: 'finanzas', label: 'Finanzas' },
                        { id: 'bitacora', label: 'Bitácora' },
                    ].map((tab) => (
                        <TouchableOpacity
                            key={tab.id}
                            testID={`detail-tab-${tab.id}`}
                            style={[
                                styles.detailTabBtn,
                                detailActiveTab === tab.id && styles.detailTabBtnActive,
                            ]}
                            onPress={() => setDetailActiveTab(tab.id as CreationDetailTab)}
                            activeOpacity={0.8}
                        >
                            <Text
                                style={[
                                    styles.detailTabBtnText,
                                    detailActiveTab === tab.id && styles.detailTabBtnTextActive,
                                ]}
                            >
                                {tab.label}
                            </Text>
                            {detailActiveTab === tab.id && <View style={styles.detailTabIndicator} />}
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            {/* SECCIONES EDITORIALES EN REJILLA SEGÚN PESTAÑA ACTIVA */}
            <View style={styles.sectionsGrid}>
                {/* 1. SECCIÓN DE MEDIDAS (REGLA 6) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'medidas') && (
                    <View style={styles.sectionCard}>
                        <View style={styles.sectionCardHeader}>
                            <View style={{ flex: 1, minWidth: 200 }}>
                                <Text style={styles.sectionCardTitle}>1. SESIÓN DE MEDIDAS</Text>
                                <Text style={styles.sectionCardSubtitle}>
                                    Asociación anatómica para el encargo
                                </Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                {selectedCreation.session_id && effectiveLinkedSession && (
                                    <TouchableOpacity
                                        style={{
                                            backgroundColor: colors.atelierBlack,
                                            borderWidth: 1,
                                            borderColor: colors.champagneGold,
                                            paddingHorizontal: 12,
                                            paddingVertical: 7,
                                            borderRadius: 6,
                                        }}
                                        onPress={() => {
                                            setMeasuresModalMode('table');
                                            setShowMeasuresModal(true);
                                        }}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#F5E7CE' }}>
                                            👁 Ver Medidas & Maniquí ({registeredCatalogMeasures.length})
                                        </Text>
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                    style={styles.linkSessionBtn}
                                    onPress={() => setIsLinkSessionModalOpen(true)}
                                >
                                    <Text style={styles.linkSessionBtnText}>
                                        {selectedCreation.session_id ? 'Cambiar Sesión' : '+ Vincular Sesión'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {selectedCreation.session ? (
                            <View style={styles.sessionLinkedBox}>
                                <View style={styles.sessionLinkedRow}>
                                    <Text style={styles.sessionBadge}>
                                        ✓ Sesión v{selectedCreation.session.version_number} ({selectedCreation.session.status.toUpperCase()})
                                    </Text>
                                    <Text style={styles.sessionDate}>
                                        Fecha: {new Date(selectedCreation.session.session_date).toLocaleDateString()}
                                    </Text>
                                </View>
                                <Text style={styles.sessionMeta}>
                                    Sistema de unidades: {selectedCreation.session.unit_system === 'in' ? 'Imperial (pulgadas)' : 'Métrico (cm/mm)'}
                                    {registeredCatalogMeasures.length > 0
                                        ? ` · ${registeredCatalogMeasures.length} medidas corporales registradas`
                                        : ''}
                                </Text>
                                {keyPreviewMeasures.length > 0 && (
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            flexWrap: 'wrap',
                                            gap: 8,
                                            marginTop: 10,
                                            marginBottom: 8,
                                        }}
                                    >
                                        {keyPreviewMeasures.map((m) => (
                                            <View
                                                key={m.code}
                                                style={{
                                                    backgroundColor: '#FFFFFF',
                                                    borderWidth: 1,
                                                    borderColor: '#E6D9C8',
                                                    borderRadius: 6,
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 6,
                                                    minWidth: 105,
                                                }}
                                            >
                                                <Text style={{ fontSize: 10, color: '#8A7E72', fontWeight: '600' }}>
                                                    {m.short}
                                                </Text>
                                                <Text style={{ fontSize: 13, color: '#171411', fontWeight: '700' }}>
                                                    {(m.mm / 10).toFixed(1)} cm
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                )}
                                {!selectedCreation.active_pattern_execution_id ? (
                                    <TouchableOpacity
                                        style={styles.unlinkBtn}
                                        onPress={() => handleSelectSessionToLink(null)}
                                    >
                                        <Text style={styles.unlinkBtnText}>Desvincular sesión</Text>
                                    </TouchableOpacity>
                                ) : (
                                    <Text style={{ fontSize: 11, color: '#6E5B43', marginTop: 4 }}>
                                        🔒 Sesión protegida por patrón CAD activo (usa «Cambiar Sesión» si deseas asociar otra versión).
                                    </Text>
                                )}
                            </View>
                        ) : (
                            <View style={styles.emptySessionBox}>
                                <Text style={styles.emptySessionTitle}>Sin sesión de medidas vinculada</Text>
                                <Text style={styles.emptySessionText}>
                                    La Creación puede permanecer sin medidas tomadas durante la fase conceptual de diseño.
                                </Text>
                                <TouchableOpacity
                                    style={styles.primaryActionBtn}
                                    onPress={() => setIsLinkSessionModalOpen(true)}
                                >
                                    <Text style={styles.primaryActionBtnText}>
                                        Seleccionar Sesión de la Clienta
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                )}

                {/* 2. SECCIÓN DE DISEÑO, MOODBOARD Y BIBLIOTECA (MÓDULO 04) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'concepto') && (
                    <CreationMoodboardTab
                        creation={selectedCreation}
                        compactMode={detailActiveTab === 'resumen'}
                        onOpenFullConceptTab={() => setDetailActiveTab('concepto')}
                    />
                )}

                {/* 3. SECCIÓN DE PATRONAJE CAD (REGLAS 4, 5, 10, 11) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'patronaje') && (
                    <View style={[styles.sectionCard, styles.patternCadSection]}>
                        <View style={styles.sectionCardHeader}>
                            <View style={{ flex: 1, minWidth: 200 }}>
                                <Text style={styles.sectionCardTitleGold}>3. PATRONAJE CAD PARAMÉTRICO</Text>
                                <Text style={styles.sectionCardSubtitle}>
                                    Desacoplado y opcional · Trazado matemático e inmutable
                                </Text>
                            </View>

                            <TouchableOpacity
                                style={styles.openCadBtn}
                                onPress={() => setIsCadOpen(true)}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.openCadBtnText}>
                                    {selectedCreation.active_pattern_execution_id
                                        ? '📐 Abrir Taller CAD / Fitting'
                                        : '✂️ Generar Patrón CAD'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* PUENTE NO INTRUSIVO M04 → M02: Referencia Sartorial y Cromática para Patronaje */}
                        {cadMoodboardRef && (
                            <View
                                style={{
                                    backgroundColor: '#FAF7F2',
                                    borderWidth: 1,
                                    borderColor: '#E5DCCB',
                                    borderRadius: 10,
                                    padding: 12,
                                    marginBottom: 14,
                                }}
                            >
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                                    <Text style={{ fontSize: 10, fontWeight: '700', letterSpacing: 1, color: '#8A6A4A' }}>
                                        ✦ ARQUITECTURA SARTORIAL M04 (REFERENCIA DE DISEÑO PARA TRAZADO CAD)
                                    </Text>
                                    <TouchableOpacity onPress={() => setDetailActiveTab('concepto')}>
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#A78350' }}>
                                            Ver Moodboard M04 ({cadMoodboardRef.status === 'approved' ? '✓ Aprobado' : 'En composición'}) →
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 8, alignItems: 'center' }}>
                                    <Text style={{ fontSize: 12, color: '#171411' }}>
                                        <Text style={{ fontWeight: '700', color: '#5C5248' }}>Silueta:</Text> {silhouetteLabel}
                                    </Text>
                                    <Text style={{ fontSize: 12, color: '#171411' }}>
                                        <Text style={{ fontWeight: '700', color: '#5C5248' }}>Escote:</Text> {necklineLabel}
                                    </Text>
                                    <Text style={{ fontSize: 12, color: '#171411' }}>
                                        <Text style={{ fontWeight: '700', color: '#5C5248' }}>Manga:</Text> {sleeveLabel}
                                    </Text>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#5C5248' }}>Paleta:</Text>
                                        {(cadMoodboardRef.color_palette || []).map((sw) => (
                                            <View
                                                key={sw.id}
                                                style={{
                                                    width: 16,
                                                    height: 16,
                                                    borderRadius: 8,
                                                    backgroundColor: sw.hex,
                                                    borderWidth: 1,
                                                    borderColor: '#C5A880',
                                                }}
                                            />
                                        ))}
                                    </View>
                                </View>
                            </View>
                        )}

                        {selectedCreation.active_pattern ? (
                            <View style={styles.activePatternCard}>
                                <View style={styles.activePatternRow}>
                                    <View style={{ flex: 1, minWidth: 200 }}>
                                        <Text style={styles.activePatternLabel}>PATRÓN CAD ASOCIADO</Text>
                                        <Text style={styles.activePatternVersion}>
                                            {GARMENT_TYPE_LABELS[selectedCreation.active_pattern.garment_type] ||
                                                GARMENT_PACKAGES[selectedCreation.active_pattern.garment_type]?.name ||
                                                'Chaqueta Sastre de Alta Costura'}
                                        </Text>
                                        <Text style={styles.activePatternSubVersion}>
                                            Versión {selectedCreation.active_pattern.version_label} · APROBADO · VIGENTE
                                        </Text>
                                    </View>
                                    <View style={styles.activePatternStatusBadge}>
                                        <Text style={styles.activePatternStatusText}>
                                            {selectedCreation.active_pattern.status.toUpperCase()}
                                        </Text>
                                    </View>
                                </View>

                                <Text style={styles.activePatternDate}>
                                    Generado: {new Date(selectedCreation.active_pattern.created_at).toLocaleString()}
                                </Text>

                                {/* Linaje histórico de ejecuciones vinculadas */}
                                <View style={styles.lineageBox}>
                                    <View style={styles.lineageHeaderRow}>
                                        <Text style={styles.lineageTitle}>
                                            HISTORIAL TÉCNICO · {selectedCreation.total_executions_count || selectedCreation.pattern_executions?.length || 1} EJECUCIONES
                                        </Text>
                                        <View style={styles.patternCounterPill}>
                                            <Text style={styles.patternCounterPillText}>
                                                1 Patrón CAD · {selectedCreation.total_executions_count || selectedCreation.pattern_executions?.length || 1} ejecuciones
                                            </Text>
                                        </View>
                                    </View>
                                    {(selectedCreation.pattern_executions || []).map((exec) => (
                                        <View key={exec.id} style={styles.lineageItem}>
                                            <View style={[styles.lineageDot, exec.id === selectedCreation.active_pattern_execution_id && styles.lineageDotActive]} />
                                            <View style={{ flex: 1, minWidth: 200 }}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                    <Text style={styles.lineageItemTitle}>
                                                        {exec.version_label} · {GARMENT_TYPE_LABELS[exec.garment_type] || GARMENT_PACKAGES[exec.garment_type]?.name || exec.garment_type}
                                                    </Text>
                                                    {exec.id === selectedCreation.active_pattern_execution_id && (
                                                        <View style={styles.activeLeafBadge}>
                                                            <Text style={styles.activeLeafBadgeText}>ACTIVO · VIGENTE</Text>
                                                        </View>
                                                    )}
                                                </View>
                                                <Text style={styles.lineageItemMeta}>
                                                    Estado:{' '}
                                                    {exec.status === 'approved_by_designer'
                                                        ? 'Aprobado'
                                                        : exec.status === 'pending_fitting'
                                                        ? 'En fitting'
                                                        : exec.status === 'needs_revision'
                                                        ? 'En revisión'
                                                        : exec.status === 'generated'
                                                        ? 'Trazado'
                                                        : 'Borrador'}{' '}
                                                    · {new Date(exec.created_at).toLocaleDateString()}
                                                </Text>
                                                {exec.notes && (
                                                    <Text style={styles.lineageItemNotes} numberOfLines={2}>
                                                        {exec.notes}
                                                    </Text>
                                                )}
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            </View>
                        ) : (
                            <View style={styles.emptyPatternBox}>
                                <Text style={styles.emptyPatternTitle}>
                                    Esta Creación no tiene ningún patrón CAD asociado
                                </Text>
                                <Text style={styles.emptyPatternText}>
                                    La diseñadora puede crear el patrón en cualquier momento haciendo clic en el botón superior. El patrón mantendrá su historial inmutable y no alterará ejecuciones históricas existentes.
                                </Text>
                            </View>
                        )}
                    </View>
                )}

                {/* 4. SECCIÓN DE FITTING & PRUEBAS (MÓDULO 06) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'fitting') && (
                    <CreationFittingTab
                        creation={selectedCreation}
                        compactMode={detailActiveTab === 'resumen'}
                        onOpenFullFittingTab={() => setDetailActiveTab('fitting')}
                        onOpenCad={() => setIsCadOpen(true)}
                        onStatusChange={handleChangeStatus}
                    />
                )}

                {/* 5. SECCIÓN MATERIALES (MÓDULO 03: CATÁLOGO Y TELAS) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'materiales') && (
                    <CreationMaterialsTab
                        creation={selectedCreation}
                        onProposalChange={setActiveProposal}
                    />
                )}

                {/* 6. SECCIÓN COTIZACIONES (MÓDULO 03: OFERTAS A4 E INMUTABILIDAD) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'cotizaciones') && (
                    <CreationQuotesTab
                        creation={selectedCreation}
                        activeProposal={activeProposal}
                    />
                )}

                {/* 7. SECCIÓN CONFECCIÓN (MÓDULO 03: SEGUIMIENTO OPERATIVO DE TALLER) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'confeccion') && (
                    <ProjectExecutionTab creation={selectedCreation} />
                )}

                {/* 8. SECCIÓN FINANZAS (MÓDULO 03: CONTROL DE ANTICIPOS Y SALDOS) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'finanzas') && (
                    <FinancialControlTab creation={selectedCreation} />
                )}

                {/* 9. SECCIÓN BITÁCORA EDITORIAL & TRAZABILIDAD (MÓDULO 03: EVENTOS INMUTABLES) */}
                {(detailActiveTab === 'resumen' || detailActiveTab === 'bitacora') && (
                    <CreationLogbookTab creation={selectedCreation} />
                )}
            </View>

            {/* MODAL VISOR DE MEDIDAS & MANIQUÍ DE LA SESIÓN VINCULADA */}
            <Modal
                visible={showMeasuresModal && Boolean(effectiveLinkedSession)}
                transparent
                animationType="fade"
                onRequestClose={() => setShowMeasuresModal(false)}
            >
                <View
                    style={{
                        flex: 1,
                        backgroundColor: 'rgba(18, 15, 12, 0.78)',
                        justifyContent: 'center',
                        alignItems: 'center',
                        padding: 16,
                    }}
                >
                    <View
                        style={{
                            width: '100%',
                            maxWidth: 1040,
                            maxHeight: '92%',
                            backgroundColor: '#FAF7F2',
                            borderRadius: 14,
                            borderWidth: 1,
                            borderColor: colors.champagneGold,
                            overflow: 'hidden',
                        }}
                    >
                        <View
                            style={{
                                backgroundColor: '#161310',
                                paddingHorizontal: 20,
                                paddingVertical: 14,
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                borderBottomWidth: 1,
                                borderBottomColor: 'rgba(197, 168, 128, 0.35)',
                            }}
                        >
                            <View style={{ flex: 1, minWidth: 200 }}>
                                <Text style={{ fontSize: 10, letterSpacing: 1.4, color: '#C5A880', fontWeight: '700' }}>
                                    SESIÓN ANATÓMICA VINCULADA · v{effectiveLinkedSession?.version_number || 1}
                                </Text>
                                <Text style={{ fontSize: 17, fontWeight: '700', color: '#FAF6F0', marginTop: 2 }}>
                                    {selectedCreation.client?.full_name || 'Clienta'} — {registeredCatalogMeasures.length} medidas registradas
                                </Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setShowMeasuresModal(false)}
                                style={{
                                    paddingHorizontal: 12,
                                    paddingVertical: 6,
                                    borderRadius: 6,
                                    borderWidth: 1,
                                    borderColor: 'rgba(197, 168, 128, 0.45)',
                                }}
                            >
                                <Text style={{ color: '#FAF6F0', fontWeight: '700', fontSize: 12 }}>✕ Cerrar</Text>
                            </TouchableOpacity>
                        </View>

                        <View
                            style={{
                                flexDirection: 'row',
                                gap: 8,
                                paddingHorizontal: 20,
                                paddingVertical: 12,
                                backgroundColor: '#F3EEE6',
                                borderBottomWidth: 1,
                                borderBottomColor: '#E6D9C8',
                            }}
                        >
                            <TouchableOpacity
                                onPress={() => setMeasuresModalMode('table')}
                                style={{
                                    paddingHorizontal: 14,
                                    paddingVertical: 8,
                                    borderRadius: 6,
                                    backgroundColor: measuresModalMode === 'table' ? '#161310' : '#FFFFFF',
                                    borderWidth: 1,
                                    borderColor: measuresModalMode === 'table' ? '#161310' : '#D9CCB9',
                                }}
                            >
                                <Text
                                    style={{
                                        fontSize: 12,
                                        fontWeight: '700',
                                        color: measuresModalMode === 'table' ? '#F5E7CE' : '#171411',
                                    }}
                                >
                                    📋 Tabla de Cotas ({registeredCatalogMeasures.length})
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => setMeasuresModalMode('mannequin')}
                                style={{
                                    paddingHorizontal: 14,
                                    paddingVertical: 8,
                                    borderRadius: 6,
                                    backgroundColor: measuresModalMode === 'mannequin' ? '#161310' : '#FFFFFF',
                                    borderWidth: 1,
                                    borderColor: measuresModalMode === 'mannequin' ? '#161310' : '#D9CCB9',
                                }}
                            >
                                <Text
                                    style={{
                                        fontSize: 12,
                                        fontWeight: '700',
                                        color: measuresModalMode === 'mannequin' ? '#F5E7CE' : '#171411',
                                    }}
                                >
                                    🧍 Ver en Maniquí Anatómico
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ padding: 18 }}>
                            {measuresModalMode === 'table' ? (
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 18 }}>
                                    {registeredCatalogMeasures.map((m) => (
                                        <TouchableOpacity
                                            key={m.code}
                                            onPress={() => {
                                                setSelectedMeasureCode(m.code);
                                                setMeasuresModalMode('mannequin');
                                            }}
                                            style={{
                                                width: '31%',
                                                minWidth: 190,
                                                flexGrow: 1,
                                                backgroundColor: '#FFFFFF',
                                                borderWidth: 1,
                                                borderColor: '#E6D9C8',
                                                borderRadius: 8,
                                                padding: 12,
                                            }}
                                        >
                                            <Text style={{ fontSize: 11, color: '#6E6256', fontWeight: '600' }}>
                                                {m.name}
                                            </Text>
                                            <Text style={{ fontSize: 16, color: '#171411', fontWeight: '700', marginTop: 4 }}>
                                                {(linkedMeasurementsMm[m.code] / 10).toFixed(1)} cm
                                            </Text>
                                            <Text style={{ fontSize: 10, color: '#9A8B7A', marginTop: 2 }}>
                                                {linkedMeasurementsMm[m.code]} mm · Ver en maniquí →
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            ) : (
                                <View style={{ paddingBottom: 18 }}>
                                    <AtelierGrandAnatomicalMannequin
                                        measurementsMm={linkedMeasurementsMm}
                                        session={effectiveLinkedSession}
                                        clientName={selectedCreation.client?.full_name || 'Clienta'}
                                        referenceProfileLabel="Sesión vinculada"
                                        demographic={mannequinDemographic}
                                        onDemographicChange={setMannequinDemographic}
                                        perspective={mannequinPerspective}
                                        onPerspectiveChange={setMannequinPerspective}
                                        selectedMeasureCode={selectedMeasureCode}
                                        onSelectMeasureCode={(code: string | null) => setSelectedMeasureCode(code)}
                                        viewMode={mannequinViewMode}
                                        onViewModeChange={setMannequinViewMode}
                                        densityMode={mannequinDensity}
                                        onDensityModeChange={setMannequinDensity}
                                        embeddedInModal={true}
                                        onlyRegistered={true}
                                    />
                                </View>
                            )}
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
};
