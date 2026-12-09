// ==============================================================================
// COMPONENTE: CONTENEDOR UNIFICADO DE MODALES DEL EXPEDIENTE (ALTA COSTURA)
// Archivo: src/components/clients/dossier/DossierModals.tsx
// Atelier Digital · By Katherine Carroll
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { typography } from '../../../theme/typography';
import { Client } from '../../../types/client';
import { MeasuredPerson } from '../../../types/personGroup';
import { MeasurementSession } from '../../../types/pattern/measurement';
import { MASTER_MEASUREMENT_CATALOG } from '../../../engine/pattern/catalog/masterCatalog';
import { AtelierGrandAnatomicalMannequin } from '../../pattern/AtelierGrandAnatomicalMannequin';
import { AtelierFastMeasurementCaptureModal } from '../../pattern/AtelierFastMeasurementCaptureModal';
import { PersonCreationCadWizardModal } from '../../pattern/PersonCreationCadWizardModal';
import { printA4MeasurementSheet } from '../../../utils/printMeasurementSheetHelper';
import {
    ANATOMICAL_COTAS_MAPPING,
    AnatomicalDisplayGroup,
    AnatomicalPerspective,
    BodyDemographicType,
    DORSAL_EXCLUSIVE_COTA_CODES,
    TORSO_EXCLUDED_COTA_CODES,
    resolveMeasurementValueMm,
} from '../../../engine/pattern/catalog/anatomicalMapping';
import { styles } from './clientDossierStyles';

const DEMOGRAPHIC_AVATARS: Record<string, any> = {
    woman: require('../../../../assets/mannequin_woman_real.jpg'),
    man: require('../../../../assets/mannequin_man_real.jpg'),
    child: require('../../../../assets/mannequin_woman_real.jpg'),
    teen: require('../../../../assets/mannequin_woman_real.jpg'),
};

interface DossierModalsProps {
    client: Client;
    sessions: MeasurementSession[];
    personMap: Map<string, MeasuredPerson>;
    formatDate: (dateStr?: string | null) => string;

    // Modal 1: Inspector Anatómico
    selectedSessionForView: MeasurementSession | null;
    onCloseInspector: () => void;

    // Modal 2: Comparador de Sesiones
    showComparisonModal: boolean;
    compareBaseSession: MeasurementSession | null;
    compareTargetSession: MeasurementSession | null;
    availableComparisonCandidates: MeasurementSession[];
    onCloseComparison: () => void;
    onSelectCompareTarget: (s: MeasurementSession) => void;
    onStartComparison: (s: MeasurementSession) => void;

    // Modal 3: Captura Rápida
    showFastCaptureModal: boolean;
    captureSubjectPerson: MeasuredPerson | null;
    captureDraftSession: MeasurementSession | null;
    onCloseFastCapture: () => void;
    onSessionSaved: () => void;
    onProceedToCadFromCapture: (session: MeasurementSession) => void;

    // Modal 4: Wizard CAD
    showCadWizardModal: boolean;
    cadWizardPerson: MeasuredPerson | null;
    cadWizardSessionId: string | null;
    onCloseCadWizard: () => void;
    onCadExecutionGenerated: () => void;
    onOpenCadWizard: (s: MeasurementSession) => void;
    onOpenFastCapture: (targetPerson: MeasuredPerson | null, draftSession: MeasurementSession | null) => void;
}

export const DossierModals: React.FC<DossierModalsProps> = ({
    client,
    sessions,
    personMap,
    formatDate,
    selectedSessionForView,
    onCloseInspector,
    showComparisonModal,
    compareBaseSession,
    compareTargetSession,
    availableComparisonCandidates,
    onCloseComparison,
    onSelectCompareTarget,
    onStartComparison,
    showFastCaptureModal,
    captureSubjectPerson,
    captureDraftSession,
    onCloseFastCapture,
    onSessionSaved,
    onProceedToCadFromCapture,
    showCadWizardModal,
    cadWizardPerson,
    cadWizardSessionId,
    onCloseCadWizard,
    onCadExecutionGenerated,
    onOpenCadWizard,
    onOpenFastCapture,
}) => {
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const isSideBySide = windowWidth >= 880; // Escritorio y Tableta Horizontal
    const isCompactViewport = windowWidth < 680; // Móvil

    // Estados internos del Inspector Anatómico
    const [inspectorCategoryFilter, setInspectorCategoryFilter] = useState<string>('all');
    const [inspectorViewMode, setInspectorViewMode] = useState<'grid' | 'mannequin'>('grid');
    const [inspectorPerspective, setInspectorPerspective] = useState<AnatomicalPerspective>('front');
    const [inspectorSelectedCode, setInspectorSelectedCode] = useState<string | null>(null);
    const [inspectorMannequinMode, setInspectorMannequinMode] = useState<'full_body' | 'torso'>('full_body');
    const [inspectorDensityMode, setInspectorDensityMode] = useState<'all' | 'summary'>('summary');
    const [inspectorDemographic, setInspectorDemographic] = useState<BodyDemographicType>('woman');
    const [inspectorOnlyRegistered, setInspectorOnlyRegistered] = useState<boolean>(true);
    const [mannequinGroupFilter, setMannequinGroupFilter] = useState<AnatomicalDisplayGroup>('all');
    const [inspectorSearchQuery, setInspectorSearchQuery] = useState<string>('');

    // Demografía derivada para el maniquí
    const derivedInspectorDemographic = useMemo<BodyDemographicType>(() => {
        if (selectedSessionForView) {
            const p = selectedSessionForView.person_id ? personMap.get(selectedSessionForView.person_id) : null;
            const cat = p?.demographic_category;
            if (cat === 'boy' || cat === 'girl' || cat === 'man' || cat === 'woman') {
                return cat;
            }
        }
        return 'woman';
    }, [selectedSessionForView, personMap]);

    const selectedSessionId = selectedSessionForView?.id || null;
    useEffect(() => {
        if (!selectedSessionId) return;
        let cancelled = false;
        Promise.resolve().then(() => {
            if (cancelled) return;
            setInspectorDemographic(derivedInspectorDemographic);
            setInspectorMannequinMode('full_body');
            setInspectorDensityMode('summary');
            setInspectorPerspective('front');
            setInspectorSelectedCode(null);
            setInspectorOnlyRegistered(true);
            setMannequinGroupFilter('all');
            setInspectorSearchQuery('');
        });
        return () => {
            cancelled = true;
        };
    }, [selectedSessionId, derivedInspectorDemographic]);

    const inspectorMeasurementsMm = useMemo(() => {
        const res: Record<string, number> = {};
        if (selectedSessionForView?.values) {
            Object.entries(selectedSessionForView.values).forEach(([code, item]) => {
                if (item && typeof item.value_mm === 'number') {
                    res[code] = item.value_mm;
                }
            });
        }
        return res;
    }, [selectedSessionForView]);

    const registeredMeasureCount = useMemo(() => {
        return Object.values(inspectorMeasurementsMm).filter((v) => typeof v === 'number' && v > 0).length;
    }, [inspectorMeasurementsMm]);

    // Lista sincronizada de cotas para el Inspector Lateral del Maniquí
    const anatomicalGroupByCode = useMemo(() => {
        const map = new Map<string, AnatomicalDisplayGroup>();
        ANATOMICAL_COTAS_MAPPING.forEach((c) => map.set(c.code, c.group));
        return map;
    }, []);

    const inspectorSidebarItems = useMemo(() => {
        const q = inspectorSearchQuery.trim().toLowerCase();
        return MASTER_MEASUREMENT_CATALOG.map((item) => {
            const valMm = resolveMeasurementValueMm(inspectorMeasurementsMm, item.code);
            const isRegistered = typeof valMm === 'number' && Number.isFinite(valMm) && valMm > 0;
            const group = anatomicalGroupByCode.get(item.code) || null;
            return {
                code: item.code,
                name: item.name,
                category: item.category,
                group,
                valMm: isRegistered ? valMm : null,
                isRegistered,
            };
        }).filter((row) => {
            if (inspectorOnlyRegistered && !row.isRegistered && row.code !== inspectorSelectedCode) {
                return false;
            }
            if (mannequinGroupFilter !== 'all') {
                if (row.group && row.group !== mannequinGroupFilter) return false;
                if (!row.group) {
                    if (mannequinGroupFilter === 'arms' && row.category !== 'arms_sleeves') return false;
                    if (mannequinGroupFilter === 'lower' && row.category !== 'legs_pants') return false;
                    if (
                        (mannequinGroupFilter === 'bust_torso' ||
                            mannequinGroupFilter === 'waist_hip' ||
                            mannequinGroupFilter === 'back_neck') &&
                        row.category !== 'torso_body'
                    ) {
                        return false;
                    }
                }
            }
            if (q && !row.name.toLowerCase().includes(q) && !row.code.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }, [
        inspectorMeasurementsMm,
        anatomicalGroupByCode,
        inspectorOnlyRegistered,
        inspectorSelectedCode,
        mannequinGroupFilter,
        inspectorSearchQuery,
    ]);

    const handleSelectSidebarMeasure = (code: string) => {
        if (inspectorSelectedCode === code) {
            setInspectorSelectedCode(null);
            return;
        }
        setInspectorSelectedCode(code);
        // Conmutar automáticamente vista/perspectiva para que la cota elegida siempre brille en el maniquí
        if (DORSAL_EXCLUSIVE_COTA_CODES.has(code)) {
            setInspectorMannequinMode('full_body');
            setInspectorPerspective('back');
        } else if (TORSO_EXCLUDED_COTA_CODES.has(code) && inspectorMannequinMode === 'torso') {
            setInspectorMannequinMode('full_body');
        }
    };

    const computedStageHeight = useMemo(() => {
        if (isSideBySide) {
            return Math.max(460, Math.min(720, Math.round(windowHeight * 0.63)));
        }
        return Math.max(440, Math.min(620, Math.round(windowHeight * 0.54)));
    }, [isSideBySide, windowHeight]);

    return (
        <>
            {/* MODAL 1: VISOR PANORÁMICO DETALLADO DE MEDIDAS Y MANIQUÍ ANATÓMICO (M01) */}
            <Modal visible={Boolean(selectedSessionForView)} animationType="fade" transparent onRequestClose={onCloseInspector}>
                <View style={panoStyles.overlay}>
                    <View
                        style={[
                            panoStyles.modalShell,
                            inspectorViewMode === 'mannequin'
                                ? { maxWidth: 1240, width: isCompactViewport ? '98%' : '95%', height: isCompactViewport ? '96%' : '93%' }
                                : { maxWidth: 960, width: isCompactViewport ? '97%' : '92%', maxHeight: '92%' },
                        ]}
                    >
                        {selectedSessionForView && (() => {
                            const sessionPerson = selectedSessionForView.person_id
                                ? personMap.get(selectedSessionForView.person_id)
                                : null;
                            const isRectification =
                                selectedSessionForView.version_number > 1 ||
                                Boolean(selectedSessionForView.notes && selectedSessionForView.notes.includes('Rectificación'));
                            const avatar = sessionPerson
                                ? DEMOGRAPHIC_AVATARS[sessionPerson.demographic_category]
                                : require('../../../../assets/mannequin_woman_real.jpg');
                            const hasOtherSessions = selectedSessionForView.person_id
                                ? sessions.filter((s) => s.person_id === selectedSessionForView.person_id && s.id !== selectedSessionForView.id).length > 0
                                : sessions.filter((s) => !s.person_id && s.id !== selectedSessionForView.id).length > 0;

                            const filteredCatalog = MASTER_MEASUREMENT_CATALOG.filter((item) => {
                                if (inspectorCategoryFilter === 'all') return true;
                                return item.category === inspectorCategoryFilter;
                            });

                            const inspectorSidebarContent = (
                                <View style={[panoStyles.inspectorPanel, !isSideBySide && panoStyles.inspectorPanelStacked]}>
                                    <View style={panoStyles.inspectorPanelHead}>
                                        <Text style={panoStyles.inspectorPanelTitle}>
                                            INSPECTOR DE COTAS ({registeredMeasureCount} REGISTRADAS)
                                        </Text>
                                        <Text style={panoStyles.inspectorPanelSub}>
                                            Toca cualquier medida para iluminarla sobre el maniquí.
                                        </Text>
                                    </View>

                                    <View style={panoStyles.inspectorSearchWrap}>
                                        <Text style={panoStyles.inspectorSearchIcon}>🔍</Text>
                                        <TextInput
                                            style={panoStyles.inspectorSearchInput}
                                            placeholder="Buscar cota (ej. busto, cintura, brazo)..."
                                            placeholderTextColor="#8B8075"
                                            value={inspectorSearchQuery}
                                            onChangeText={setInspectorSearchQuery}
                                            autoCapitalize="none"
                                        />
                                        {inspectorSearchQuery.length > 0 && (
                                            <TouchableOpacity
                                                onPress={() => setInspectorSearchQuery('')}
                                                style={panoStyles.inspectorSearchClear}
                                            >
                                                <Text style={panoStyles.inspectorSearchClearText}>✕</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>

                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        style={panoStyles.groupChipsScroll}
                                        contentContainerStyle={panoStyles.groupChipsRow}
                                    >
                                        {(
                                            [
                                                { id: 'all', label: 'Todas' },
                                                { id: 'bust_torso', label: 'Busto' },
                                                { id: 'waist_hip', label: 'Cintura' },
                                                { id: 'back_neck', label: 'Espalda' },
                                                { id: 'arms', label: 'Brazos' },
                                                { id: 'lower', label: 'Inferior' },
                                            ] as const
                                        ).map((g) => {
                                            const active = mannequinGroupFilter === g.id;
                                            return (
                                                <TouchableOpacity
                                                    key={g.id}
                                                    style={[panoStyles.groupChip, active && panoStyles.groupChipActive]}
                                                    onPress={() => {
                                                        setMannequinGroupFilter(g.id);
                                                        if ((g.id === 'arms' || g.id === 'lower') && inspectorMannequinMode === 'torso') {
                                                            setInspectorMannequinMode('full_body');
                                                        }
                                                        if (g.id === 'back_neck') {
                                                            setInspectorMannequinMode('full_body');
                                                            setInspectorPerspective('back');
                                                        }
                                                    }}
                                                    activeOpacity={0.82}
                                                >
                                                    <Text style={[panoStyles.groupChipText, active && panoStyles.groupChipTextActive]}>
                                                        {g.label}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>

                                    <ScrollView
                                        style={isSideBySide ? panoStyles.inspectorListFlex : panoStyles.inspectorListStacked}
                                        showsVerticalScrollIndicator={true}
                                        nestedScrollEnabled
                                    >
                                        {inspectorSidebarItems.length === 0 ? (
                                            <View style={panoStyles.inspectorEmpty}>
                                                <Text style={panoStyles.inspectorEmptyText}>
                                                    Sin cotas coincidentes con el filtro actual.
                                                </Text>
                                            </View>
                                        ) : (
                                            inspectorSidebarItems.map((row) => {
                                                const isRowSelected = inspectorSelectedCode === row.code;
                                                const cmStr =
                                                    row.valMm !== null
                                                        ? selectedSessionForView.unit_system === 'in'
                                                            ? `${(row.valMm / 25.4).toFixed(2)} in`
                                                            : `${Number((row.valMm / 10).toFixed(1))} cm`
                                                        : 'No registrada';
                                                const mmStr = row.valMm !== null ? `${Math.round(row.valMm)} mm` : '';

                                                return (
                                                    <TouchableOpacity
                                                        key={row.code}
                                                        style={[
                                                            panoStyles.measureRow,
                                                            isRowSelected && panoStyles.measureRowSelected,
                                                        ]}
                                                        onPress={() => handleSelectSidebarMeasure(row.code)}
                                                        activeOpacity={0.8}
                                                    >
                                                        <Text
                                                            style={[
                                                                panoStyles.measureRowName,
                                                                isRowSelected && panoStyles.measureRowNameSelected,
                                                                !row.isRegistered && panoStyles.measureRowNameMissing,
                                                            ]}
                                                            numberOfLines={1}
                                                        >
                                                            {row.name}
                                                        </Text>
                                                        <View style={panoStyles.measureRowValWrap}>
                                                            <Text
                                                                style={[
                                                                    panoStyles.measureRowVal,
                                                                    isRowSelected && panoStyles.measureRowValSelected,
                                                                    !row.isRegistered && panoStyles.measureRowValMissing,
                                                                ]}
                                                            >
                                                                {cmStr}
                                                            </Text>
                                                            {mmStr ? (
                                                                <Text
                                                                    style={[
                                                                        panoStyles.measureRowMm,
                                                                        isRowSelected && panoStyles.measureRowMmSelected,
                                                                    ]}
                                                                >
                                                                    ({mmStr})
                                                                </Text>
                                                            ) : null}
                                                        </View>
                                                    </TouchableOpacity>
                                                );
                                            })
                                        )}
                                    </ScrollView>
                                </View>
                            );

                            return (
                                <>
                                    {/* 1. CABECERA FIJA OBSIDIAN & CHAMPAGNE GOLD */}
                                    <View style={panoStyles.stickyHeader}>
                                        <View style={panoStyles.headerLeftCluster}>
                                            <View style={panoStyles.headerAvatarWrap}>
                                                <Image source={avatar} style={panoStyles.headerAvatarImg} resizeMode="cover" />
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={panoStyles.headerEyebrow} numberOfLines={1}>
                                                    ✦ DETALLE ANATÓMICO DE LA SESIÓN · ALTA COSTURA
                                                </Text>
                                                <View style={panoStyles.headerTitleRow}>
                                                    <Text style={panoStyles.headerTitle} numberOfLines={1}>
                                                        {sessionPerson ? sessionPerson.full_name : `${client.full_name} (Titular)`}
                                                    </Text>
                                                    <View style={panoStyles.headerVersionPill}>
                                                        <Text style={panoStyles.headerVersionText}>
                                                            {isRectification
                                                                ? `🔄 v${selectedSessionForView.version_number}`
                                                                : `v${selectedSessionForView.version_number}`}
                                                        </Text>
                                                    </View>
                                                    <View
                                                        style={[
                                                            panoStyles.headerStatusPill,
                                                            selectedSessionForView.status === 'completed'
                                                                ? panoStyles.headerStatusDone
                                                                : selectedSessionForView.status === 'verified'
                                                                ? panoStyles.headerStatusVerified
                                                                : panoStyles.headerStatusDraft,
                                                        ]}
                                                    >
                                                        <Text style={panoStyles.headerStatusText}>
                                                            {selectedSessionForView.status === 'completed'
                                                                ? 'FINALIZADA'
                                                                : selectedSessionForView.status === 'verified'
                                                                ? 'VERIFICADA'
                                                                : 'BORRADOR'}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <Text style={panoStyles.headerMeta} numberOfLines={1}>
                                                    Fecha: {formatDate(selectedSessionForView.session_date)} · Sistema:{' '}
                                                    {selectedSessionForView.unit_system?.toUpperCase() || 'CM'} · {registeredMeasureCount}/
                                                    {MASTER_MEASUREMENT_CATALOG.length} medidas registradas
                                                    {sessionPerson?.reference_id ? ` · Ref: ${sessionPerson.reference_id}` : ''}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={panoStyles.headerRightCluster}>
                                            <TouchableOpacity
                                                onPress={() =>
                                                    printA4MeasurementSheet(client, sessionPerson || null, selectedSessionForView)
                                                }
                                                style={panoStyles.headerA4Btn}
                                                activeOpacity={0.82}
                                            >
                                                <Text style={panoStyles.headerA4BtnText}>🖨️ Ficha A4</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                onPress={onCloseInspector}
                                                style={panoStyles.headerCloseBtn}
                                                accessibilityLabel="Cerrar visor anatómico"
                                            >
                                                <Text style={panoStyles.headerCloseBtnText}>✕</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>

                                    {/* 2. BARRA ÚNICA OBSIDIAN DE MODOS Y CONTROLES (SCROLL HORIZONTAL EN TABLETA/MÓVIL) */}
                                    <View style={panoStyles.controlStripWrap}>
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={false}
                                            contentContainerStyle={panoStyles.controlStripRow}
                                        >
                                            {/* Alternador Tabla vs Maniquí */}
                                            <View style={panoStyles.modeTabsGroup}>
                                                <TouchableOpacity
                                                    style={[
                                                        panoStyles.modeTabBtn,
                                                        inspectorViewMode === 'grid' && panoStyles.modeTabBtnActive,
                                                    ]}
                                                    onPress={() => setInspectorViewMode('grid')}
                                                    activeOpacity={0.85}
                                                >
                                                    <Text
                                                        style={[
                                                            panoStyles.modeTabText,
                                                            inspectorViewMode === 'grid' && panoStyles.modeTabTextActive,
                                                        ]}
                                                    >
                                                        Tabla de Cotas ({registeredMeasureCount})
                                                    </Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[
                                                        panoStyles.modeTabBtn,
                                                        inspectorViewMode === 'mannequin' && panoStyles.modeTabBtnActive,
                                                    ]}
                                                    onPress={() => setInspectorViewMode('mannequin')}
                                                    activeOpacity={0.85}
                                                >
                                                    <Text
                                                        style={[
                                                            panoStyles.modeTabText,
                                                            inspectorViewMode === 'mannequin' && panoStyles.modeTabTextActive,
                                                        ]}
                                                    >
                                                        Ver en Maniquí Anatómico
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>

                                            {inspectorViewMode === 'mannequin' && (
                                                <>
                                                    <View style={panoStyles.stripDivider} />

                                                    {/* Vista: Cuerpo Completo | Torso (Stockman) */}
                                                    <View style={panoStyles.segPillGroup}>
                                                        <TouchableOpacity
                                                            style={[
                                                                panoStyles.segPill,
                                                                inspectorMannequinMode === 'full_body' && panoStyles.segPillActive,
                                                            ]}
                                                            onPress={() => setInspectorMannequinMode('full_body')}
                                                        >
                                                            <Text
                                                                style={[
                                                                    panoStyles.segPillText,
                                                                    inspectorMannequinMode === 'full_body' && panoStyles.segPillTextActive,
                                                                ]}
                                                            >
                                                                Cuerpo Completo
                                                            </Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity
                                                            style={[
                                                                panoStyles.segPill,
                                                                inspectorMannequinMode === 'torso' && panoStyles.segPillActive,
                                                            ]}
                                                            onPress={() => {
                                                                setInspectorMannequinMode('torso');
                                                                setInspectorPerspective('front');
                                                                if (mannequinGroupFilter === 'arms' || mannequinGroupFilter === 'lower') {
                                                                    setMannequinGroupFilter('all');
                                                                }
                                                            }}
                                                        >
                                                            <Text
                                                                style={[
                                                                    panoStyles.segPillText,
                                                                    inspectorMannequinMode === 'torso' && panoStyles.segPillTextActive,
                                                                ]}
                                                            >
                                                                Torso
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    {/* Perspectiva: Frontal | Espalda */}
                                                    <View style={panoStyles.segPillGroup}>
                                                        <TouchableOpacity
                                                            style={[
                                                                panoStyles.segPill,
                                                                inspectorPerspective === 'front' && panoStyles.segPillActive,
                                                            ]}
                                                            onPress={() => setInspectorPerspective('front')}
                                                        >
                                                            <Text
                                                                style={[
                                                                    panoStyles.segPillText,
                                                                    inspectorPerspective === 'front' && panoStyles.segPillTextActive,
                                                                ]}
                                                            >
                                                                Frontal
                                                            </Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity
                                                            style={[
                                                                panoStyles.segPill,
                                                                inspectorPerspective === 'back' && panoStyles.segPillActive,
                                                            ]}
                                                            onPress={() => {
                                                                setInspectorMannequinMode('full_body');
                                                                setInspectorPerspective('back');
                                                            }}
                                                        >
                                                            <Text
                                                                style={[
                                                                    panoStyles.segPillText,
                                                                    inspectorPerspective === 'back' && panoStyles.segPillTextActive,
                                                                ]}
                                                            >
                                                                Espalda
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    {/* Modo Visual: Resumen (5) | Todas */}
                                                    <View style={panoStyles.segPillGroup}>
                                                        <TouchableOpacity
                                                            style={[
                                                                panoStyles.segPill,
                                                                inspectorDensityMode === 'summary' && panoStyles.segPillActive,
                                                            ]}
                                                            onPress={() => setInspectorDensityMode('summary')}
                                                        >
                                                            <Text
                                                                style={[
                                                                    panoStyles.segPillText,
                                                                    inspectorDensityMode === 'summary' && panoStyles.segPillTextActive,
                                                                ]}
                                                            >
                                                                Resumen (5)
                                                            </Text>
                                                        </TouchableOpacity>
                                                        <TouchableOpacity
                                                            style={[
                                                                panoStyles.segPill,
                                                                inspectorDensityMode === 'all' && panoStyles.segPillActive,
                                                            ]}
                                                            onPress={() => setInspectorDensityMode('all')}
                                                        >
                                                            <Text
                                                                style={[
                                                                    panoStyles.segPillText,
                                                                    inspectorDensityMode === 'all' && panoStyles.segPillTextActive,
                                                                ]}
                                                            >
                                                                Todas
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    {/* Arquetipo Corporal: Mujer | Hombre | Niña | Niño */}
                                                    <View style={panoStyles.segPillGroup}>
                                                        {(
                                                            [
                                                                { id: 'woman', label: 'Mujer' },
                                                                { id: 'man', label: 'Hombre' },
                                                                { id: 'girl', label: 'Niña' },
                                                                { id: 'boy', label: 'Niño' },
                                                            ] as const
                                                        ).map((arch) => (
                                                            <TouchableOpacity
                                                                key={arch.id}
                                                                style={[
                                                                    panoStyles.segPill,
                                                                    inspectorDemographic === arch.id && panoStyles.segPillActive,
                                                                ]}
                                                                onPress={() => setInspectorDemographic(arch.id)}
                                                            >
                                                                <Text
                                                                    style={[
                                                                        panoStyles.segPillText,
                                                                        inspectorDemographic === arch.id && panoStyles.segPillTextActive,
                                                                    ]}
                                                                >
                                                                    {arch.label}
                                                                </Text>
                                                            </TouchableOpacity>
                                                        ))}
                                                    </View>

                                                    {/* Toggle Solo Registradas */}
                                                    <TouchableOpacity
                                                        style={[
                                                            panoStyles.onlyRegBtn,
                                                            inspectorOnlyRegistered && panoStyles.onlyRegBtnActive,
                                                        ]}
                                                        onPress={() => setInspectorOnlyRegistered((v) => !v)}
                                                        activeOpacity={0.85}
                                                    >
                                                        <Text
                                                            style={[
                                                                panoStyles.onlyRegBtnText,
                                                                inspectorOnlyRegistered && panoStyles.onlyRegBtnTextActive,
                                                            ]}
                                                        >
                                                            {inspectorOnlyRegistered ? '✓ ' : ''}Solo registradas ({registeredMeasureCount})
                                                        </Text>
                                                    </TouchableOpacity>
                                                </>
                                            )}
                                        </ScrollView>
                                    </View>

                                    {/* Notas de la Sesión si existen */}
                                    {selectedSessionForView.notes ? (
                                        <View style={panoStyles.notesStrip}>
                                            <Text style={panoStyles.notesStripLabel}>OBSERVACIONES:</Text>
                                            <Text style={panoStyles.notesStripText} numberOfLines={2}>
                                                «{selectedSessionForView.notes}»
                                            </Text>
                                        </View>
                                    ) : null}

                                    {/* 3. CUERPO PRINCIPAL (TABLA MODERNA 3-4 COLS O ESTUDIO PANORÁMICO 2 COLUMNAS) */}
                                    {inspectorViewMode === 'grid' ? (() => {
                                        const qGrid = inspectorSearchQuery.trim().toLowerCase();
                                        const visibleGridItems = filteredCatalog.filter((item) => {
                                            const valMm = selectedSessionForView.values?.[item.code]?.value_mm;
                                            const isFilled = typeof valMm === 'number' && valMm > 0;
                                            if (inspectorOnlyRegistered && !isFilled) return false;
                                            if (
                                                qGrid &&
                                                !item.name.toLowerCase().includes(qGrid) &&
                                                !item.code.toLowerCase().includes(qGrid)
                                            ) {
                                                return false;
                                            }
                                            return true;
                                        });
                                        const gridCols = windowWidth >= 1040 ? 4 : windowWidth >= 720 ? 3 : 2;

                                        return (
                                            <View style={{ flex: 1 }}>
                                                {/* Barra moderna de búsqueda + categorías + filtro Solo registradas */}
                                                <View style={panoStyles.gridToolbar}>
                                                    <View style={panoStyles.gridSearchAndToggleRow}>
                                                        <View style={panoStyles.gridSearchBox}>
                                                            <Text style={panoStyles.inspectorSearchIcon}>🔍</Text>
                                                            <TextInput
                                                                style={panoStyles.inspectorSearchInput}
                                                                placeholder="Buscar medida (ej. busto, cintura, cadera, hombro)..."
                                                                placeholderTextColor="#8B8075"
                                                                value={inspectorSearchQuery}
                                                                onChangeText={setInspectorSearchQuery}
                                                                autoCapitalize="none"
                                                            />
                                                            {inspectorSearchQuery.length > 0 && (
                                                                <TouchableOpacity
                                                                    onPress={() => setInspectorSearchQuery('')}
                                                                    style={panoStyles.inspectorSearchClear}
                                                                >
                                                                    <Text style={panoStyles.inspectorSearchClearText}>✕</Text>
                                                                </TouchableOpacity>
                                                            )}
                                                        </View>

                                                        <TouchableOpacity
                                                            style={[
                                                                panoStyles.gridOnlyRegBtn,
                                                                inspectorOnlyRegistered && panoStyles.gridOnlyRegBtnActive,
                                                            ]}
                                                            onPress={() => setInspectorOnlyRegistered((v) => !v)}
                                                            activeOpacity={0.85}
                                                        >
                                                            <Text
                                                                style={[
                                                                    panoStyles.gridOnlyRegText,
                                                                    inspectorOnlyRegistered && panoStyles.gridOnlyRegTextActive,
                                                                ]}
                                                            >
                                                                {inspectorOnlyRegistered ? '✓ ' : ''}Solo registradas ({registeredMeasureCount})
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>

                                                    <ScrollView
                                                        horizontal
                                                        showsHorizontalScrollIndicator={false}
                                                        contentContainerStyle={panoStyles.groupChipsRow}
                                                    >
                                                        {[
                                                            { id: 'all', label: 'Todas las medidas' },
                                                            { id: 'torso_body', label: 'Torso y Busto' },
                                                            { id: 'arms_sleeves', label: 'Brazos y Mangas' },
                                                            { id: 'legs_pants', label: 'Piernas y Falda' },
                                                            { id: 'fit_adjustment', label: 'Ajuste y Holguras' },
                                                            { id: 'garment_design', label: 'Diseño de Prenda' },
                                                        ].map((cat) => {
                                                            const active = inspectorCategoryFilter === cat.id;
                                                            return (
                                                                <TouchableOpacity
                                                                    key={cat.id}
                                                                    style={[panoStyles.groupChip, active && panoStyles.groupChipActive]}
                                                                    onPress={() => setInspectorCategoryFilter(cat.id)}
                                                                >
                                                                    <Text
                                                                        style={[
                                                                            panoStyles.groupChipText,
                                                                            active && panoStyles.groupChipTextActive,
                                                                        ]}
                                                                    >
                                                                        {cat.label}
                                                                    </Text>
                                                                </TouchableOpacity>
                                                            );
                                                        })}
                                                    </ScrollView>
                                                </View>

                                                <ScrollView style={{ flex: 1 }} contentContainerStyle={panoStyles.modernGridScrollBody}>
                                                    {visibleGridItems.length === 0 ? (
                                                        <View style={panoStyles.inspectorEmpty}>
                                                            <Text style={panoStyles.inspectorEmptyText}>
                                                                Sin medidas registradas para este filtro. Toca «Solo registradas» para ver el catálogo completo.
                                                            </Text>
                                                        </View>
                                                    ) : (
                                                        <View
                                                            style={[
                                                                panoStyles.modernMeasGrid,
                                                                Platform.OS === 'web' &&
                                                                    ({
                                                                        display: 'grid',
                                                                        gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
                                                                        gap: 10,
                                                                    } as any),
                                                            ]}
                                                        >
                                                            {visibleGridItems.map((item) => {
                                                                const valItem = selectedSessionForView.values?.[item.code];
                                                                const valMm = valItem?.value_mm;
                                                                const isFilled = typeof valMm === 'number' && valMm > 0;
                                                                const valDisplay = isFilled
                                                                    ? selectedSessionForView.unit_system === 'in'
                                                                        ? `${(valMm / 25.4).toFixed(2)} in`
                                                                        : `${Number((valMm / 10).toFixed(1))} cm`
                                                                    : 'Sin dato';
                                                                const mmText = isFilled ? `${Math.round(valMm)} mm` : '';
                                                                const hasSpecialMeta =
                                                                    isFilled &&
                                                                    valItem &&
                                                                    (valItem.source === 'calculated' ||
                                                                        (valItem.side && valItem.side !== 'none'));

                                                                return (
                                                                    <TouchableOpacity
                                                                        key={item.code}
                                                                        style={[
                                                                            panoStyles.modernMeasCard,
                                                                            isFilled && panoStyles.modernMeasCardFilled,
                                                                        ]}
                                                                        onPress={() => {
                                                                            handleSelectSidebarMeasure(item.code);
                                                                            setInspectorViewMode('mannequin');
                                                                        }}
                                                                        activeOpacity={0.82}
                                                                    >
                                                                        <Text style={panoStyles.modernMeasName} numberOfLines={2}>
                                                                            {item.name}
                                                                        </Text>
                                                                        <View style={panoStyles.modernMeasValRow}>
                                                                            <Text
                                                                                style={[
                                                                                    panoStyles.modernMeasVal,
                                                                                    !isFilled && panoStyles.modernMeasValEmpty,
                                                                                ]}
                                                                            >
                                                                                {valDisplay}
                                                                            </Text>
                                                                            {mmText ? (
                                                                                <Text style={panoStyles.modernMeasMm}>({mmText})</Text>
                                                                            ) : null}
                                                                        </View>
                                                                        <View style={panoStyles.modernMeasFooter}>
                                                                            {hasSpecialMeta ? (
                                                                                <View style={panoStyles.modernMetaBadge}>
                                                                                    <Text style={panoStyles.modernMetaBadgeText}>
                                                                                        {valItem.source === 'calculated' ? 'Calculada' : ''}
                                                                                        {valItem.side && valItem.side !== 'none'
                                                                                            ? ` · ${valItem.side === 'left' ? 'Izq' : 'Der'}`
                                                                                            : ''}
                                                                                    </Text>
                                                                                </View>
                                                                            ) : (
                                                                                <Text style={panoStyles.modernTapHint}>
                                                                                    Ver en maniquí →
                                                                                </Text>
                                                                            )}
                                                                        </View>
                                                                    </TouchableOpacity>
                                                                );
                                                            })}
                                                        </View>
                                                    )}
                                                </ScrollView>
                                            </View>
                                        );
                                    })() : isSideBySide ? (
                                        /* ESCRITORIO & TABLETA HORIZONTAL: 2 COLUMNAS SINCRONIZADAS (58% MANIQUÍ / 42% INSPECTOR) */
                                        <View style={panoStyles.splitBodyRow}>
                                            <View style={panoStyles.mannequinPaneSide}>
                                                <AtelierGrandAnatomicalMannequin
                                                    measurementsMm={inspectorMeasurementsMm}
                                                    session={selectedSessionForView}
                                                    clientName={sessionPerson?.full_name || client.full_name}
                                                    referenceProfileLabel={
                                                        sessionPerson ? `Alumno / Beneficiario: ${sessionPerson.full_name}` : 'Titular'
                                                    }
                                                    demographic={inspectorDemographic}
                                                    onDemographicChange={setInspectorDemographic}
                                                    perspective={inspectorPerspective}
                                                    onPerspectiveChange={setInspectorPerspective}
                                                    selectedMeasureCode={inspectorSelectedCode}
                                                    onSelectMeasureCode={(code: string | null) => setInspectorSelectedCode(code)}
                                                    viewMode={inspectorMannequinMode}
                                                    onViewModeChange={setInspectorMannequinMode}
                                                    densityMode={inspectorDensityMode}
                                                    onDensityModeChange={setInspectorDensityMode}
                                                    embeddedInModal={true}
                                                    onlyRegistered={inspectorOnlyRegistered}
                                                    selectedCategoryProp={mannequinGroupFilter}
                                                    onSelectedCategoryChange={setMannequinGroupFilter}
                                                    maxStageHeight={computedStageHeight}
                                                />
                                            </View>

                                            {inspectorSidebarContent}
                                        </View>
                                    ) : (
                                        /* TABLETA VERTICAL & MÓVIL: SCROLL INTERNO UNIFICADO CON CABECERA Y PIE FIJOS */
                                        <ScrollView style={{ flex: 1 }} contentContainerStyle={panoStyles.stackedBodyScroll}>
                                            <View style={panoStyles.mannequinPaneStacked}>
                                                <AtelierGrandAnatomicalMannequin
                                                    measurementsMm={inspectorMeasurementsMm}
                                                    session={selectedSessionForView}
                                                    clientName={sessionPerson?.full_name || client.full_name}
                                                    referenceProfileLabel={
                                                        sessionPerson ? `Alumno / Beneficiario: ${sessionPerson.full_name}` : 'Titular'
                                                    }
                                                    demographic={inspectorDemographic}
                                                    onDemographicChange={setInspectorDemographic}
                                                    perspective={inspectorPerspective}
                                                    onPerspectiveChange={setInspectorPerspective}
                                                    selectedMeasureCode={inspectorSelectedCode}
                                                    onSelectMeasureCode={(code: string | null) => setInspectorSelectedCode(code)}
                                                    viewMode={inspectorMannequinMode}
                                                    onViewModeChange={setInspectorMannequinMode}
                                                    densityMode={inspectorDensityMode}
                                                    onDensityModeChange={setInspectorDensityMode}
                                                    embeddedInModal={true}
                                                    onlyRegistered={inspectorOnlyRegistered}
                                                    selectedCategoryProp={mannequinGroupFilter}
                                                    onSelectedCategoryChange={setMannequinGroupFilter}
                                                    maxStageHeight={computedStageHeight}
                                                />
                                            </View>

                                            {inspectorSidebarContent}
                                        </ScrollView>
                                    )}

                                    {/* 4. PIE FIJO DE ACCIONES (SIEMPRE VISIBLE) */}
                                    <View style={panoStyles.stickyFooter}>
                                        <View style={panoStyles.footerLeftGroup}>
                                            <TouchableOpacity
                                                onPress={() => {
                                                    const targetSession = selectedSessionForView;
                                                    onCloseInspector();
                                                    onOpenCadWizard(targetSession);
                                                }}
                                                style={panoStyles.footerPrimaryBtn}
                                                activeOpacity={0.85}
                                            >
                                                <Text style={panoStyles.footerPrimaryBtnText}>
                                                    ✂️ Iniciar Creación CAD con esta Sesión
                                                </Text>
                                            </TouchableOpacity>

                                            {selectedSessionForView.status === 'draft' && (
                                                <TouchableOpacity
                                                    onPress={() => {
                                                        const draftSess = selectedSessionForView;
                                                        onCloseInspector();
                                                        const targetPerson = draftSess.person_id
                                                            ? personMap.get(draftSess.person_id) || null
                                                            : null;
                                                        onOpenFastCapture(targetPerson, draftSess);
                                                    }}
                                                    style={panoStyles.footerSecondaryBtn}
                                                    activeOpacity={0.85}
                                                >
                                                    <Text style={panoStyles.footerSecondaryBtnText}>✏️ Reanudar Captura</Text>
                                                </TouchableOpacity>
                                            )}

                                            {hasOtherSessions && (
                                                <TouchableOpacity
                                                    onPress={() => {
                                                        const s = selectedSessionForView;
                                                        onCloseInspector();
                                                        onStartComparison(s);
                                                    }}
                                                    style={panoStyles.footerSecondaryBtn}
                                                    activeOpacity={0.85}
                                                >
                                                    <Text style={panoStyles.footerSecondaryBtnText}>
                                                        ⚖️ Comparar con otra sesión
                                                    </Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>

                                        <TouchableOpacity
                                            onPress={onCloseInspector}
                                            style={panoStyles.footerCloseBtn}
                                            activeOpacity={0.82}
                                        >
                                            <Text style={panoStyles.footerCloseBtnText}>Cerrar Visor</Text>
                                        </TouchableOpacity>
                                    </View>
                                </>
                            );
                        })()}
                    </View>
                </View>
            </Modal>

            {/* MODAL 1B: COMPARADOR HISTÓRICO DE MEDIDAS (FASE B2 — B2-06, B2-11, B2-12, B2-13) */}
            <Modal visible={showComparisonModal && Boolean(compareBaseSession) && Boolean(compareTargetSession)} animationType="fade" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalCard, { maxWidth: 840 }]}>
                        {compareBaseSession && compareTargetSession && (() => {
                            const person = compareBaseSession.person_id
                                ? personMap.get(compareBaseSession.person_id)
                                : null;
                            const subjectName = person ? person.full_name : `${client.full_name} (Titular)`;

                            // Calcular medidas comparables
                            let comparableCount = 0;
                            const comparisonRows = MASTER_MEASUREMENT_CATALOG.map((item) => {
                                const baseValItem = compareBaseSession.values?.[item.code];
                                const targetValItem = compareTargetSession.values?.[item.code];
                                const baseMm = baseValItem?.value_mm;
                                const targetMm = targetValItem?.value_mm;
                                const hasBase = typeof baseMm === 'number' && baseMm > 0;
                                const hasTarget = typeof targetMm === 'number' && targetMm > 0;

                                if (!hasBase && !hasTarget) return null;

                                if (hasBase && hasTarget) {
                                    comparableCount++;
                                    const deltaMm = targetMm - baseMm;
                                    const deltaCm = (deltaMm / 10).toFixed(1);
                                    const sign = deltaMm > 0 ? `+${deltaCm}` : deltaMm < 0 ? `${deltaCm}` : '0.0';
                                    return {
                                        code: item.code,
                                        name: item.name,
                                        category: item.category,
                                        baseDisplay: `${(baseMm / 10).toFixed(1)} cm`,
                                        targetDisplay: `${(targetMm / 10).toFixed(1)} cm`,
                                        deltaDisplay: `${sign} cm`,
                                        deltaType: deltaMm > 0 ? 'pos' : deltaMm < 0 ? 'neg' : 'zero',
                                        isComparable: true,
                                    };
                                }

                                return {
                                    code: item.code,
                                    name: item.name,
                                    category: item.category,
                                    baseDisplay: hasBase ? `${(baseMm / 10).toFixed(1)} cm` : '—',
                                    targetDisplay: hasTarget ? `${(targetMm / 10).toFixed(1)} cm` : '—',
                                    deltaDisplay: hasBase ? '○ Ausente en comparada' : '○ Ausente en base',
                                    deltaType: 'missing',
                                    isComparable: false,
                                };
                            }).filter(Boolean);

                            return (
                                <>
                                    <View style={styles.modalHeader}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.modalSuper}>ANÁLISIS COMPARATIVO ANATÓMICO · ALTA COSTURA</Text>
                                            <Text style={styles.modalTitle}>Comparador Histórico: {subjectName}</Text>
                                            <Text style={styles.compModalNotice}>
                                                Comparación estricta entre sesiones inmutables de la misma persona.
                                                Diferencia: Δ = Comparada (v{compareTargetSession.version_number}) − Base (v{compareBaseSession.version_number}).
                                            </Text>
                                        </View>
                                        <TouchableOpacity
                                            onPress={onCloseComparison}
                                            style={styles.modalCloseBtn}
                                        >
                                            <Text style={styles.modalCloseBtnText}>✕</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {/* Selector de Sesión Objetivo a Comparar */}
                                    <View style={styles.compSelectorBar}>
                                        <Text style={styles.compSelectorLabel}>COMPARAR CONTRA SESIÓN:</Text>
                                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.compCandidateScroll}>
                                            {availableComparisonCandidates.map((cand) => {
                                                const isSelected = compareTargetSession.id === cand.id;
                                                return (
                                                    <TouchableOpacity
                                                        key={cand.id}
                                                        style={[styles.compCandidatePill, isSelected && styles.compCandidatePillActive]}
                                                        onPress={() => onSelectCompareTarget(cand)}
                                                    >
                                                        <Text style={[styles.compCandidateText, isSelected && styles.compCandidateTextActive]}>
                                                            v{cand.version_number} ({formatDate(cand.session_date)}) · {cand.status.toUpperCase()}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </ScrollView>
                                    </View>

                                    {/* Tabla Comparativa de Medidas */}
                                    <ScrollView style={{ maxHeight: 420, paddingHorizontal: 14, paddingTop: 10 }}>
                                        <View style={styles.compTableHeaderRow}>
                                            <Text style={[styles.compColHeader, { flex: 2.6 }]}>MEDIDA / PUNTO ANATÓMICO</Text>
                                            <Text style={[styles.compColHeader, { flex: 1.4, textAlign: 'center' }]}>
                                                BASE (v{compareBaseSession.version_number})
                                            </Text>
                                            <Text style={[styles.compColHeader, { flex: 1.4, textAlign: 'center' }]}>
                                                COMPARADA (v{compareTargetSession.version_number})
                                            </Text>
                                            <Text style={[styles.compColHeader, { flex: 1.8, textAlign: 'right' }]}>
                                                DIFERENCIA (Δ)
                                            </Text>
                                        </View>

                                        <View style={styles.compTableBody}>
                                            {comparisonRows.map((row: any) => (
                                                <View key={row.code} style={styles.compTableRow}>
                                                    <View style={[styles.compTableCell, { flex: 2.6 }]}>
                                                        <Text style={styles.compRowName}>{row.name}</Text>
                                                        <Text style={styles.compRowCode}>{row.code}</Text>
                                                    </View>

                                                    <View style={[styles.compTableCell, { flex: 1.4, alignItems: 'center' }]}>
                                                        <Text style={styles.compRowBaseVal}>{row.baseDisplay}</Text>
                                                    </View>

                                                    <View style={[styles.compTableCell, { flex: 1.4, alignItems: 'center' }]}>
                                                        <Text style={styles.compRowTargetVal}>{row.targetDisplay}</Text>
                                                    </View>

                                                    <View style={[styles.compTableCell, { flex: 1.8, alignItems: 'flex-end' }]}>
                                                        <View
                                                            style={[
                                                                styles.compDeltaBadge,
                                                                row.deltaType === 'pos'
                                                                    ? styles.compDeltaBadgePos
                                                                    : row.deltaType === 'neg'
                                                                    ? styles.compDeltaBadgeNeg
                                                                    : row.deltaType === 'zero'
                                                                    ? styles.compDeltaBadgeZero
                                                                    : styles.compDeltaBadgeMissing,
                                                            ]}
                                                        >
                                                            <Text
                                                                style={[
                                                                    styles.compDeltaText,
                                                                    row.deltaType === 'pos'
                                                                        ? styles.compDeltaTextPos
                                                                        : row.deltaType === 'neg'
                                                                        ? styles.compDeltaTextNeg
                                                                        : row.deltaType === 'zero'
                                                                        ? styles.compDeltaTextZero
                                                                        : styles.compDeltaTextMissing,
                                                                ]}
                                                            >
                                                                {row.deltaDisplay}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                </View>
                                            ))}
                                        </View>
                                    </ScrollView>

                                    <View style={styles.modalFooter}>
                                        <Text style={styles.compFooterSummary}>
                                            Total: <Text style={{ fontWeight: '700' }}>{comparableCount}</Text> medidas cotejadas entre versiones
                                        </Text>

                                        <TouchableOpacity
                                            onPress={onCloseComparison}
                                            style={styles.modalDoneBtn}
                                        >
                                            <Text style={styles.modalDoneBtnText}>Cerrar Comparador</Text>
                                        </TouchableOpacity>
                                    </View>
                                </>
                            );
                        })()}
                    </View>
                </View>
            </Modal>

            {/* MODAL FASE C: CAPTURA RÁPIDA DE MEDIDAS ANATÓMICAS */}
            {showFastCaptureModal && (
                <AtelierFastMeasurementCaptureModal
                    visible={showFastCaptureModal}
                    client={client}
                    person={captureSubjectPerson}
                    existingDraftSession={captureDraftSession}
                    onClose={onCloseFastCapture}
                    onSessionSaved={onSessionSaved}
                    onProceedToCad={onProceedToCadFromCapture}
                />
            )}

            {/* MODAL FASE C: PUENTE ENTRE MEDIDAS, CREACIÓN Y PATRONAJE CAD */}
            {showCadWizardModal && (
                <PersonCreationCadWizardModal
                    visible={showCadWizardModal}
                    client={client}
                    person={cadWizardPerson}
                    initialSessionId={cadWizardSessionId}
                    onClose={onCloseCadWizard}
                    onCadExecutionGenerated={onCadExecutionGenerated}
                />
            )}
        </>
    );
};

// ==============================================================================
// ESTILOS PANORÁMICOS RESPONSIVE (ESCRITORIO, TABLETA HORIZONTAL/VERTICAL Y MÓVIL)
// ==============================================================================

const panoStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.72)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 12,
    },
    modalShell: {
        backgroundColor: '#FAF7F2',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.45)',
        flexDirection: 'column',
        ...Platform.select({
            web: { boxShadow: '0 24px 64px rgba(0, 0, 0, 0.42)' },
            default: { elevation: 12 },
        }),
    },
    stickyHeader: {
        backgroundColor: '#171411',
        paddingHorizontal: 20,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(201, 164, 108, 0.25)',
    },
    headerLeftCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    headerAvatarWrap: {
        width: 44,
        height: 44,
        borderRadius: 999,
        overflow: 'hidden',
        borderWidth: 1.5,
        borderColor: '#C9A46C',
        backgroundColor: '#25201B',
    },
    headerAvatarImg: {
        width: '100%',
        height: '100%',
    },
    headerEyebrow: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 1.5,
        color: '#DFBD83',
        marginBottom: 2,
    },
    headerTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    headerTitle: {
        fontFamily: typography.serif,
        fontSize: 19,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    headerVersionPill: {
        backgroundColor: 'rgba(223, 189, 131, 0.16)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.4)',
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    headerVersionText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#FCF6BA',
    },
    headerStatusPill: {
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    headerStatusDone: {
        backgroundColor: 'rgba(52, 211, 153, 0.2)',
    },
    headerStatusVerified: {
        backgroundColor: 'rgba(96, 165, 250, 0.22)',
    },
    headerStatusDraft: {
        backgroundColor: 'rgba(217, 155, 67, 0.24)',
    },
    headerStatusText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.7,
        color: '#FAF7F2',
    },
    headerMeta: {
        fontSize: 11.5,
        color: '#AFA498',
        marginTop: 3,
    },
    headerRightCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    headerA4Btn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
    },
    headerA4BtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    headerCloseBtn: {
        width: 34,
        height: 34,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.3)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerCloseBtnText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FAF7F2',
    },
    controlStripWrap: {
        backgroundColor: '#1E1A16',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(201, 164, 108, 0.22)',
    },
    controlStripRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 18,
        paddingVertical: 10,
    },
    modeTabsGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    modeTabBtn: {
        paddingVertical: 6,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    modeTabBtnActive: {
        borderBottomColor: '#DFBD83',
    },
    modeTabText: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#A59A8E',
    },
    modeTabTextActive: {
        color: '#FCF6BA',
        fontWeight: '700',
    },
    stripDivider: {
        width: 1,
        height: 20,
        backgroundColor: 'rgba(255,255,255,0.12)',
        marginHorizontal: 2,
    },
    segPillGroup: {
        flexDirection: 'row',
        backgroundColor: '#13100E',
        borderRadius: 8,
        padding: 3,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        gap: 2,
    },
    segPill: {
        paddingVertical: 5,
        paddingHorizontal: 9,
        borderRadius: 6,
    },
    segPillActive: {
        backgroundColor: '#DFBD83',
    },
    segPillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#C2B7AA',
    },
    segPillTextActive: {
        color: '#171411',
    },
    onlyRegBtn: {
        paddingVertical: 6,
        paddingHorizontal: 11,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
    },
    onlyRegBtnActive: {
        backgroundColor: 'rgba(52, 211, 153, 0.16)',
        borderColor: 'rgba(52, 211, 153, 0.45)',
    },
    onlyRegBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#C2B7AA',
    },
    onlyRegBtnTextActive: {
        color: '#6EE7B7',
    },
    notesStrip: {
        backgroundColor: '#F3ECE0',
        borderBottomWidth: 1,
        borderBottomColor: '#E5D8C5',
        paddingHorizontal: 18,
        paddingVertical: 7,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    notesStripLabel: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#8A6A4A',
    },
    notesStripText: {
        flex: 1,
        fontSize: 12,
        fontStyle: 'italic',
        color: '#3B332B',
    },
    splitBodyRow: {
        flex: 1,
        flexDirection: 'row',
        minHeight: 0,
    },
    mannequinPaneSide: {
        flex: 1.38,
        backgroundColor: '#111014',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    stackedBodyScroll: {
        flexGrow: 1,
    },
    mannequinPaneStacked: {
        backgroundColor: '#111014',
        paddingVertical: 8,
    },
    inspectorPanel: {
        flex: 1,
        backgroundColor: '#FAF7F2',
        borderLeftWidth: 1,
        borderLeftColor: '#E5DAC8',
        padding: 16,
        minHeight: 0,
    },
    inspectorPanelStacked: {
        flex: 0,
        borderLeftWidth: 0,
        borderTopWidth: 1,
        borderTopColor: '#E5DAC8',
    },
    inspectorPanelHead: {
        marginBottom: 10,
    },
    inspectorPanelTitle: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#5C4B38',
    },
    inspectorPanelSub: {
        fontSize: 11.5,
        color: '#82776C',
        marginTop: 2,
    },
    inspectorSearchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 9,
        borderWidth: 1,
        borderColor: '#E2D6C3',
        paddingHorizontal: 10,
        height: 38,
        marginBottom: 10,
    },
    inspectorSearchIcon: {
        fontSize: 13,
        marginRight: 6,
    },
    inspectorSearchInput: {
        flex: 1,
        fontSize: 13,
        color: '#171411',
    },
    inspectorSearchClear: {
        padding: 4,
    },
    inspectorSearchClearText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#82776C',
    },
    groupChipsScroll: {
        maxHeight: 36,
        marginBottom: 10,
    },
    groupChipsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    groupChip: {
        paddingVertical: 5,
        paddingHorizontal: 11,
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2D6C3',
    },
    groupChipActive: {
        backgroundColor: '#171411',
        borderColor: '#C9A46C',
    },
    groupChipText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#5A4F44',
    },
    groupChipTextActive: {
        color: '#FCF6BA',
    },
    inspectorListFlex: {
        flex: 1,
    },
    inspectorListStacked: {
        maxHeight: 340,
    },
    inspectorEmpty: {
        padding: 24,
        alignItems: 'center',
    },
    inspectorEmptyText: {
        fontSize: 12.5,
        color: '#82776C',
        textAlign: 'center',
    },
    measureRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 9,
        borderBottomWidth: 1,
        borderBottomColor: '#EFE7DB',
        gap: 10,
    },
    measureRowSelected: {
        backgroundColor: '#171411',
        borderBottomColor: 'transparent',
        borderWidth: 1,
        borderColor: '#DFBD83',
        marginVertical: 2,
    },
    measureRowName: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        color: '#171411',
    },
    measureRowNameSelected: {
        color: '#FAF7F2',
        fontWeight: '700',
    },
    measureRowNameMissing: {
        color: '#9C9288',
        fontWeight: '500',
    },
    measureRowValWrap: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 5,
    },
    measureRowVal: {
        fontSize: 13.5,
        fontWeight: '800',
        color: '#171411',
    },
    measureRowValSelected: {
        color: '#FCF6BA',
    },
    measureRowValMissing: {
        color: '#A89F95',
        fontSize: 11.5,
        fontWeight: '500',
    },
    measureRowMm: {
        fontSize: 11,
        color: '#82776C',
    },
    measureRowMmSelected: {
        color: '#DFBD83',
    },
    stickyFooter: {
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#E5DAC8',
        paddingHorizontal: 18,
        paddingVertical: 12,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    footerLeftGroup: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    footerPrimaryBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C9A46C',
        paddingVertical: 9,
        paddingHorizontal: 15,
        borderRadius: 9,
    },
    footerPrimaryBtnText: {
        color: '#FCF6BA',
        fontSize: 12.5,
        fontWeight: '700',
    },
    footerSecondaryBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#DDD0BC',
        paddingVertical: 9,
        paddingHorizontal: 13,
        borderRadius: 9,
    },
    footerSecondaryBtnText: {
        color: '#2B241D',
        fontSize: 12.5,
        fontWeight: '700',
    },
    footerCloseBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#D6C8B3',
        paddingVertical: 9,
        paddingHorizontal: 15,
        borderRadius: 9,
    },
    footerCloseBtnText: {
        color: '#5C5248',
        fontSize: 12.5,
        fontWeight: '700',
    },

    // Tabla de Cotas Moderna (3-4 columnas responsive + tap-to-mannequin)
    gridToolbar: {
        backgroundColor: '#FAF7F2',
        borderBottomWidth: 1,
        borderBottomColor: '#E5DAC8',
        paddingHorizontal: 18,
        paddingVertical: 12,
        gap: 10,
    },
    gridSearchAndToggleRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    gridSearchBox: {
        flex: 1,
        minWidth: 220,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 9,
        borderWidth: 1,
        borderColor: '#E2D6C3',
        paddingHorizontal: 10,
        height: 38,
    },
    gridOnlyRegBtn: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D6C8B3',
    },
    gridOnlyRegBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#C9A46C',
    },
    gridOnlyRegText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#5A4F44',
    },
    gridOnlyRegTextActive: {
        color: '#FCF6BA',
    },
    modernGridScrollBody: {
        padding: 16,
    },
    modernMeasGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    modernMeasCard: {
        flexGrow: 1,
        minWidth: 165,
        backgroundColor: '#FFFFFF',
        borderRadius: 11,
        borderWidth: 1,
        borderColor: '#EAE1D4',
        padding: 13,
        gap: 5,
    },
    modernMeasCardFilled: {
        borderColor: '#DECBA8',
        borderLeftWidth: 3,
        borderLeftColor: '#C9A46C',
    },
    modernMeasName: {
        fontSize: 12,
        fontWeight: '600',
        color: '#5C5248',
        lineHeight: 16,
    },
    modernMeasValRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 5,
        marginTop: 2,
    },
    modernMeasVal: {
        fontSize: 17,
        fontWeight: '800',
        color: '#171411',
    },
    modernMeasValEmpty: {
        fontSize: 13,
        fontWeight: '500',
        color: '#A59A8E',
    },
    modernMeasMm: {
        fontSize: 11,
        color: '#8A7E72',
        fontWeight: '600',
    },
    modernMeasFooter: {
        marginTop: 2,
        flexDirection: 'row',
        alignItems: 'center',
    },
    modernMetaBadge: {
        backgroundColor: '#FAF3E6',
        borderWidth: 1,
        borderColor: '#E2D0B0',
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    modernMetaBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    modernTapHint: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#9A7643',
    },
});
