// ==============================================================================
// ATELIER DIGITAL — SUBCOMPONENTE MODULAR: FLUJO DE MEDIDAS Y MANIQUÍ ANATÓMICO
// Archivo: src/components/pattern/PatternStudioMeasuresFlow.tsx
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { Client } from '../../types/client';
import { MeasuredPerson, DEMOGRAPHIC_LABELS } from '../../types/personGroup';
import { Creation } from '../../types/creation';
import { MeasurementSession } from '../../types/pattern/measurement';
import { PatternExecution, PatternTemplate } from '../../types/pattern/pattern';
import { AnatomicalPerspective, BodyDemographicType } from '../../engine/pattern/catalog/anatomicalMapping';
import {
    MEASUREMENT_MAP,
    analyzeSessionMeasurements,
    WORKSHOP_PARAMETER_DEFINITIONS,
    WORKSHOP_PARAMETER_CODES,
    TOTAL_MANNEQUIN_COTAS,
} from '../../engine/pattern/catalog/masterCatalog';
import {
    MEASURE_CATEGORIES_DEFINITION,
    MeasureCategoryDefinition,
} from '../../engine/pattern/catalog/measurementCategories';
import { roundTo } from '../../engine/pattern/geometry/geometry2d';
import {
    getMeasurementCoverageDetail,
} from '../../engine/pattern/catalog/anatomicalCoverageMatrix';
import {
    printAnatomicalDossier,
    generateStandaloneMannequinSvg,
    generateMeasurementsXlsx,
    generateCoverageMatrixXlsx,
    downloadFileInBrowser,
    downloadBinaryFileInBrowser,
} from '../../engine/pattern/export/measurementSessionExporter';
import { styles } from './patternModuleStyles';
import { colors } from '../../theme/colors';
import { AtelierClientSelector } from './AtelierClientSelector';
import { AtelierGrandAnatomicalMannequin } from './AtelierGrandAnatomicalMannequin';
import { getCategoryCoutureIcon, IconBodyRuler, IconInfoGuide } from './AtelierCoutureIcons';

const formatDate = (dateStr?: string | null): string => {
    if (!dateStr) return '—';
    try {
        const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
        const parts = clean.split('-');
        if (parts.length === 3) {
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        return clean;
    } catch {
        return dateStr;
    }
};

export interface PatternStudioMeasuresFlowProps {
    clients: Client[];
    selectedClient: Client | null;
    setSelectedClient: (c: Client | null) => void;
    clientPersons?: MeasuredPerson[];
    loadingClientPersons?: boolean;
    selectedPerson?: MeasuredPerson | null;
    setSelectedPerson?: (p: MeasuredPerson | null) => void;
    loadingClients: boolean;
    sessions: MeasurementSession[];
    selectedSession: MeasurementSession | null;
    setSelectedSession: (s: MeasurementSession | null) => void;
    clientCreations: Creation[];
    associatedCreationName?: string | null;
    setViewingDerivedSessionId: (id: string | null) => void;
    setModalPreviousSession: (s: MeasurementSession | null) => void;
    setIsMeasurementModalOpen: (open: boolean) => void;
    selectedTemplate: PatternTemplate | null;
    isMannequinCollapsed: boolean;
    setIsMannequinCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
    mannequinViewMode: 'full_body' | 'torso';
    setMannequinViewMode: (mode: 'full_body' | 'torso') => void;
    mannequinPerspective: AnatomicalPerspective;
    setMannequinPerspective: (persp: AnatomicalPerspective) => void;
    selectedMeasureCode: string | null;
    setSelectedMeasureCode: (code: string | null) => void;
    isExportMenuOpen: boolean;
    setIsExportMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isMeasuresTableCollapsed: boolean;
    setIsMeasuresTableCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
    showMmEquivalencies: boolean;
    setShowMmEquivalencies: React.Dispatch<React.SetStateAction<boolean>>;
    handleOpenMeasureGuide: (code: string) => void;
    expandedMeasureCategories: Record<string, boolean>;
    toggleMeasureCategory: (cat: string) => void;
    executionHistory: PatternExecution[];
    activeMeasurementsMm: Record<string, number>;
    templateRequirementsCheck: any;
    onNavigateDirectPattern?: () => void;
}

const TEST_CLIENT_NAME_REGEX = /^\s*\[(E2E|PILOTO|TEST)/i;

function formatClientStatusEs(status?: string | null): string {
    const clean = (status || 'active').trim().toLowerCase();
    if (clean === 'active') return 'ACTIVA';
    if (clean === 'inactive') return 'INACTIVA';
    if (clean === 'archived') return 'ARCHIVADA';
    return clean.toUpperCase();
}

export const PatternStudioMeasuresFlow: React.FC<PatternStudioMeasuresFlowProps> = ({
    clients,
    selectedClient,
    setSelectedClient,
    clientPersons = [],
    loadingClientPersons = false,
    selectedPerson = null,
    setSelectedPerson,
    loadingClients,
    sessions,
    selectedSession,
    setSelectedSession,
    clientCreations,
    associatedCreationName,
    setViewingDerivedSessionId,
    setModalPreviousSession,
    setIsMeasurementModalOpen,
    selectedTemplate,
    isMannequinCollapsed,
    setIsMannequinCollapsed,
    mannequinViewMode,
    setMannequinViewMode,
    mannequinPerspective,
    setMannequinPerspective,
    selectedMeasureCode,
    setSelectedMeasureCode,
    isExportMenuOpen,
    setIsExportMenuOpen,
    isMeasuresTableCollapsed,
    setIsMeasuresTableCollapsed,
    showMmEquivalencies,
    setShowMmEquivalencies,
    handleOpenMeasureGuide,
    expandedMeasureCategories,
    toggleMeasureCategory,
    executionHistory,
    activeMeasurementsMm,
    templateRequirementsCheck,
    onNavigateDirectPattern,
}) => {
    const { role } = useAuth();
    const isAdmin = role === 'admin';
    const { width: windowWidth } = useWindowDimensions();
    const [showTestClients, setShowTestClients] = useState<boolean>(false);
    const [measureSearch, setMeasureSearch] = useState<string>('');
    const [measureFilter, setMeasureFilter] = useState<'all' | 'registered' | 'missing'>('all');
    const [isClientPickerExpanded, setIsClientPickerExpanded] = useState<boolean>(false);
    const [personSearch, setPersonSearch] = useState<string>('');
    const [personStatusFilter, setPersonStatusFilter] = useState<'all' | 'measured' | 'pending'>('all');
    const [personDemoFilter, setPersonDemoFilter] = useState<string>('all');
    const [personPage, setPersonPage] = useState<number>(1);
    const [isPersonPickerCollapsed, setIsPersonPickerCollapsed] = useState<boolean>(false);
    const [exportIncludeMannequin, setExportIncludeMannequin] = useState<boolean>(true);
    const [exportMeasuresScope, setExportMeasuresScope] = useState<'existing' | 'all'>('existing');

    const isGroupClient = clientPersons.length > 0;
    const personSessionCounts = useMemo(() => {
        let measured = 0;
        const demos = new Set<string>();
        clientPersons.forEach((p) => {
            if (sessions.some((s) => s.person_id === p.id)) measured += 1;
            if (p.demographic_category) demos.add(p.demographic_category);
        });
        return {
            total: clientPersons.length,
            measured,
            pending: Math.max(0, clientPersons.length - measured),
            demos: Array.from(demos),
        };
    }, [clientPersons, sessions]);

    const filteredPersons = useMemo(() => {
        const q = personSearch.trim().toLowerCase();
        return clientPersons.filter((p) => {
            if (q && !(p.full_name || '').toLowerCase().includes(q)) return false;
            const hasSess = sessions.some((s) => s.person_id === p.id);
            if (personStatusFilter === 'measured' && !hasSess) return false;
            if (personStatusFilter === 'pending' && hasSess) return false;
            if (personDemoFilter !== 'all' && p.demographic_category !== personDemoFilter) return false;
            return true;
        });
    }, [clientPersons, personSearch, personStatusFilter, personDemoFilter, sessions]);

    const PERSONS_PAGE_SIZE = 6;
    const totalPersonPages = Math.max(1, Math.ceil(filteredPersons.length / PERSONS_PAGE_SIZE));
    const safePersonPage = Math.min(personPage, totalPersonPages);
    const pagedPersons = useMemo(() => {
        const start = (safePersonPage - 1) * PERSONS_PAGE_SIZE;
        return filteredPersons.slice(start, start + PERSONS_PAGE_SIZE);
    }, [filteredPersons, safePersonPage]);

    const visibleSessions = useMemo(() => {
        if (isGroupClient && selectedPerson) {
            return sessions.filter((s) => s.person_id === selectedPerson.id);
        }
        return sessions;
    }, [isGroupClient, selectedPerson, sessions]);

    useEffect(() => {
        if (isGroupClient && selectedPerson) {
            if (!selectedSession || selectedSession.person_id !== selectedPerson.id) {
                setSelectedSession(visibleSessions[0] || null);
            }
        }
    }, [isGroupClient, selectedPerson, visibleSessions, selectedSession, setSelectedSession]);

    const personDemographic: BodyDemographicType = useMemo(() => {
        const cat = selectedPerson?.demographic_category;
        if (cat === 'man' || cat === 'girl' || cat === 'boy' || cat === 'woman') {
            return cat;
        }
        return 'woman';
    }, [selectedPerson]);

    const testClientsCount = useMemo(
        () => clients.filter((c) => TEST_CLIENT_NAME_REGEX.test(c.full_name || '')).length,
        [clients]
    );

    const visibleClients = useMemo(() => {
        if (showTestClients) return clients;
        return clients.filter(
            (c) =>
                !TEST_CLIENT_NAME_REGEX.test(c.full_name || '') ||
                (selectedClient && c.id === selectedClient.id)
        );
    }, [clients, showTestClients, selectedClient]);

    const isNarrowViewport = windowWidth < 920;
    const cardColStyle = useMemo(() => {
        if (windowWidth >= 1120) {
            return { flexBasis: '32%' as const, maxWidth: '32.6%' as const, minWidth: 230, flexGrow: 0 };
        }
        if (windowWidth >= 680) {
            return { flexBasis: '48.5%' as const, maxWidth: '49%' as const, minWidth: 210, flexGrow: 0 };
        }
        return { flexBasis: '100%' as const, maxWidth: '100%' as const, minWidth: 200, flexGrow: 1 };
    }, [windowWidth]);

    return (
<View style={[styles.measurementsWorkflowContainer, { paddingHorizontal: windowWidth < 680 ? 8 : 16 }]}>
                        {/* 1. ÁREA SUPERIOR: CLIENTA/SESIONES (IZQ) Y MANIQUÍ ANATÓMICO (DER) */}
                        <View style={[styles.measurementsTopLayout, isNarrowViewport && { flexDirection: 'column' }]}>
                            {/* COLUMNA IZQUIERDA: CLIENTA Y SESIONES */}
                            <View
                                style={[
                                    styles.measurementsLeftCol,
                                    isNarrowViewport && { maxWidth: '100%', width: '100%', minWidth: 0 },
                                ]}
                            >
                            {/* SECCIÓN A: Selector de Clientas (Compacto/colapsable en móvil y tableta) */}
                            {isNarrowViewport && (
                                <TouchableOpacity
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        backgroundColor: '#171411',
                                        borderRadius: 12,
                                        paddingVertical: 11,
                                        paddingHorizontal: 14,
                                        marginBottom: 8,
                                        borderWidth: 1,
                                        borderColor: '#362D24',
                                    }}
                                    onPress={() => setIsClientPickerExpanded((v) => !v)}
                                    activeOpacity={0.85}
                                >
                                    <View style={{ flex: 1, paddingRight: 8 }}>
                                        <Text style={{ fontSize: 9.5, fontWeight: '800', letterSpacing: 1, color: '#C8A870' }}>
                                            PASO 1 · CLIENTA ACTIVA
                                        </Text>
                                        <Text style={{ fontSize: 15, fontWeight: '700', color: '#FAF6EE', fontFamily: 'serif' }} numberOfLines={1}>
                                            {selectedClient ? selectedClient.full_name : 'Seleccionar clienta...'}
                                        </Text>
                                    </View>
                                    <View
                                        style={{
                                            paddingHorizontal: 10,
                                            paddingVertical: 6,
                                            borderRadius: 999,
                                            backgroundColor: 'rgba(200, 168, 112, 0.16)',
                                            borderWidth: 1,
                                            borderColor: 'rgba(200, 168, 112, 0.45)',
                                        }}
                                    >
                                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#EFE1C6' }}>
                                            {isClientPickerExpanded ? 'Ocultar ⌃' : 'Cambiar ⌄'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            )}
                            {(!isNarrowViewport || isClientPickerExpanded) && (
                                <>
                                    <AtelierClientSelector
                                        clients={visibleClients}
                                        selectedClient={selectedClient}
                                        onSelectClient={(c) => {
                                            setSelectedClient(c);
                                            if (isNarrowViewport) setIsClientPickerExpanded(false);
                                        }}
                                        loading={loadingClients}
                                        showSelectedSummary={false}
                                    />
                                    {testClientsCount > 0 && (
                                        <TouchableOpacity
                                            style={{
                                                alignSelf: 'flex-start',
                                                paddingHorizontal: 10,
                                                paddingVertical: 5,
                                                borderRadius: 6,
                                                backgroundColor: '#FAF7F2',
                                                borderWidth: 1,
                                                borderColor: '#E5DCCB',
                                            }}
                                            onPress={() => setShowTestClients((prev) => !prev)}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={{ fontSize: 11, color: '#6E6359', fontWeight: '600' }}>
                                                {showTestClients
                                                    ? `Ocultar registros técnicos de prueba (${testClientsCount})`
                                                    : `Mostrar registros de prueba (${testClientsCount})`}
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </>
                            )}

                            {/* SECCIÓN A.2 (PASO 1B): SUJETO MEDIDO / ALUMNOS CUANDO ES CLIENTE GRUPAL O INSTITUCIONAL */}
                            {selectedClient && (loadingClientPersons || isGroupClient) && (
                                <View
                                    style={{
                                        backgroundColor: '#FFFFFF',
                                        borderRadius: 14,
                                        borderWidth: 1,
                                        borderColor: '#D6C2A3',
                                        padding: 12,
                                        marginTop: 10,
                                        gap: 8,
                                    }}
                                >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                        <View style={{ flex: 1, minWidth: 0 }}>
                                            <Text style={{ fontSize: 9.5, fontWeight: '800', letterSpacing: 1, color: '#996B1F' }}>
                                                PASO 1B · SUJETO MEDIDO / ALUMNO ({clientPersons.length})
                                            </Text>
                                            <Text style={{ fontSize: 12, color: '#6E6359', marginTop: 1 }} numberOfLines={1}>
                                                {isPersonPickerCollapsed && selectedPerson
                                                    ? `Activo: ${selectedPerson.full_name}`
                                                    : `${personSessionCounts.measured} medidos · ${personSessionCounts.pending} pendientes`}
                                            </Text>
                                        </View>
                                        {isGroupClient && (
                                            <TouchableOpacity
                                                onPress={() => setIsPersonPickerCollapsed((v) => !v)}
                                                style={{
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 5,
                                                    borderRadius: 999,
                                                    backgroundColor: '#FAF7F2',
                                                    borderWidth: 1,
                                                    borderColor: '#D6C2A3',
                                                }}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#171411' }}>
                                                    {isPersonPickerCollapsed ? 'Cambiar ⌄' : 'Ocultar ⌃'}
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>

                                    {loadingClientPersons ? (
                                        <Text style={{ fontSize: 12, color: '#6E6359', fontStyle: 'italic' }}>
                                            Cargando integrantes / alumnos...
                                        </Text>
                                    ) : isPersonPickerCollapsed ? null : (
                                        <>
                                            {clientPersons.length > 4 && (
                                                <TextInput
                                                    style={{
                                                        backgroundColor: '#FAF7F2',
                                                        borderWidth: 1,
                                                        borderColor: '#E5DCCB',
                                                        borderRadius: 8,
                                                        paddingHorizontal: 10,
                                                        paddingVertical: 7,
                                                        fontSize: 12.5,
                                                        color: '#171411',
                                                    }}
                                                    placeholder="Buscar alumno o integrante..."
                                                    placeholderTextColor="#8C827A"
                                                    value={personSearch}
                                                    onChangeText={(txt) => {
                                                        setPersonSearch(txt);
                                                        setPersonPage(1);
                                                    }}
                                                />
                                            )}

                                            {/* Filtros rápidos de estado y arquetipo */}
                                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                                                {([
                                                    { id: 'all', label: `Todos (${personSessionCounts.total})` },
                                                    { id: 'measured', label: `✓ Medidos (${personSessionCounts.measured})` },
                                                    { id: 'pending', label: `Pendientes (${personSessionCounts.pending})` },
                                                ] as const).map((f) => {
                                                    const active = personStatusFilter === f.id;
                                                    return (
                                                        <TouchableOpacity
                                                            key={f.id}
                                                            onPress={() => {
                                                                setPersonStatusFilter(f.id);
                                                                setPersonPage(1);
                                                            }}
                                                            style={{
                                                                paddingHorizontal: 8,
                                                                paddingVertical: 4,
                                                                borderRadius: 999,
                                                                backgroundColor: active ? '#171411' : '#FAF7F2',
                                                                borderWidth: 1,
                                                                borderColor: active ? '#171411' : '#E5DCCB',
                                                            }}
                                                        >
                                                            <Text style={{ fontSize: 10.5, fontWeight: '700', color: active ? '#FAF6EE' : '#5B5147' }}>
                                                                {f.label}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                                {personSessionCounts.demos.length > 1 &&
                                                    personSessionCounts.demos.map((d) => {
                                                        const active = personDemoFilter === d;
                                                        return (
                                                            <TouchableOpacity
                                                                key={d}
                                                                onPress={() => {
                                                                    setPersonDemoFilter(active ? 'all' : d);
                                                                    setPersonPage(1);
                                                                }}
                                                                style={{
                                                                    paddingHorizontal: 8,
                                                                    paddingVertical: 4,
                                                                    borderRadius: 999,
                                                                    backgroundColor: active ? '#C8A870' : '#FAF7F2',
                                                                    borderWidth: 1,
                                                                    borderColor: active ? '#996B1F' : '#E5DCCB',
                                                                }}
                                                            >
                                                                <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#171411' }}>
                                                                    {(DEMOGRAPHIC_LABELS as Record<string, string>)[d] || d}
                                                                </Text>
                                                            </TouchableOpacity>
                                                        );
                                                    })}
                                            </View>

                                            {pagedPersons.length === 0 ? (
                                                <Text style={{ fontSize: 12, color: '#6E6359', fontStyle: 'italic', paddingVertical: 6 }}>
                                                    No hay alumnos que coincidan con el filtro actual.
                                                </Text>
                                            ) : (
                                                <View style={{ gap: 6 }}>
                                                    {pagedPersons.map((p) => {
                                                        const isActive = selectedPerson?.id === p.id;
                                                        const personHasSessions = sessions.some((s) => s.person_id === p.id);
                                                        const demoLabel = DEMOGRAPHIC_LABELS[p.demographic_category] || p.demographic_category;
                                                        return (
                                                            <TouchableOpacity
                                                                key={p.id}
                                                                onPress={() => setSelectedPerson?.(p)}
                                                                activeOpacity={0.85}
                                                                style={{
                                                                    paddingHorizontal: 10,
                                                                    paddingVertical: 7,
                                                                    borderRadius: 10,
                                                                    backgroundColor: isActive ? '#171411' : '#FAF7F2',
                                                                    borderWidth: 1,
                                                                    borderColor: isActive ? '#C8A870' : '#E5DCCB',
                                                                    gap: 2,
                                                                }}
                                                            >
                                                                <Text
                                                                    style={{
                                                                        fontSize: 12,
                                                                        fontWeight: '700',
                                                                        color: isActive ? '#FAF6EE' : '#171411',
                                                                    }}
                                                                    numberOfLines={1}
                                                                >
                                                                    👤 {p.full_name}
                                                                </Text>
                                                                <Text
                                                                    style={{
                                                                        fontSize: 10,
                                                                        fontWeight: '600',
                                                                        color: isActive ? '#C8A870' : '#6E6359',
                                                                    }}
                                                                    numberOfLines={1}
                                                                >
                                                                    {demoLabel} · {personHasSessions ? '✓ Con medidas' : 'Sin medidas'}
                                                                </Text>
                                                            </TouchableOpacity>
                                                        );
                                                    })}
                                                </View>
                                            )}

                                            {/* Paginación compacta de Paso 1B */}
                                            {totalPersonPages > 1 && (
                                                <View
                                                    style={{
                                                        flexDirection: 'row',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        paddingTop: 6,
                                                        borderTopWidth: 1,
                                                        borderTopColor: '#EFECE6',
                                                        gap: 6,
                                                    }}
                                                >
                                                    <TouchableOpacity
                                                        onPress={() => setPersonPage((p) => Math.max(1, p - 1))}
                                                        disabled={safePersonPage <= 1}
                                                        style={{
                                                            paddingHorizontal: 9,
                                                            paddingVertical: 5,
                                                            borderRadius: 7,
                                                            backgroundColor: '#171411',
                                                            opacity: safePersonPage <= 1 ? 0.35 : 1,
                                                        }}
                                                    >
                                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#FAF6EE' }}>← Ant.</Text>
                                                    </TouchableOpacity>

                                                    <Text style={{ fontSize: 11, fontWeight: '600', color: '#6E6359' }}>
                                                        Pág. {safePersonPage} / {totalPersonPages} ({filteredPersons.length})
                                                    </Text>

                                                    <TouchableOpacity
                                                        onPress={() => setPersonPage((p) => Math.min(totalPersonPages, p + 1))}
                                                        disabled={safePersonPage >= totalPersonPages}
                                                        style={{
                                                            paddingHorizontal: 9,
                                                            paddingVertical: 5,
                                                            borderRadius: 7,
                                                            backgroundColor: '#171411',
                                                            opacity: safePersonPage >= totalPersonPages ? 0.35 : 1,
                                                        }}
                                                    >
                                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#FAF6EE' }}>Sig. →</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            )}
                                        </>
                                    )}
                                </View>
                            )}

                            {/* SECCIÓN B: Resumen de la Clienta Seleccionada (UNA SOLA VEZ) */}
                            {selectedClient && (
                                <View style={styles.clientSingleSummaryCard}>
                                    <View style={styles.clientSingleSummaryHeader}>
                                        <View style={styles.clientSummaryAvatar}>
                                            <Text style={styles.clientSummaryAvatarText}>
                                                {selectedClient.full_name.slice(0, 2).toUpperCase()}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 1, marginLeft: 12 }}>
                                            <Text style={styles.clientSingleSummaryEyebrow}>
                                                {isGroupClient ? 'CUENTA INSTITUCIONAL · SUJETO ACTIVO' : 'ANATOMÍA DE LA SESIÓN'}
                                            </Text>
                                            <Text style={styles.clientSingleSummaryName}>
                                                {isGroupClient && selectedPerson
                                                    ? selectedPerson.full_name.toUpperCase()
                                                    : selectedClient.full_name.toUpperCase()}
                                            </Text>
                                            {isGroupClient && selectedPerson && (
                                                <Text style={{ fontSize: 11.5, color: '#6E6359', marginBottom: 4 }}>
                                                    Cuenta: {selectedClient.full_name} · {DEMOGRAPHIC_LABELS[selectedPerson.demographic_category] || selectedPerson.demographic_category}
                                                </Text>
                                            )}
                                            <View style={styles.clientSingleStatusBadge}>
                                                <Text style={styles.clientSingleStatusText}>
                                                    {formatClientStatusEs(selectedClient.status)}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>

                                    {(() => {
                                        const latestSessionStats = analyzeSessionMeasurements(visibleSessions[0]?.values);
                                        return (
                                            <View style={styles.clientSingleDataGrid}>
                                                <View style={styles.clientSingleDataRow}>
                                                    <Text style={styles.clientSingleDataLabel}>Sesiones de medidas:</Text>
                                                    <Text style={styles.clientSingleDataValue}>
                                                        {visibleSessions.length}
                                                        {isGroupClient ? ` (${clientPersons.length} alumnos)` : ''}
                                                    </Text>
                                                </View>
                                                <View style={styles.clientSingleDataRow}>
                                                    <Text style={styles.clientSingleDataLabel}>Última sesión:</Text>
                                                    <Text style={styles.clientSingleDataValue}>
                                                        {visibleSessions[0]?.session_date ? formatDate(visibleSessions[0].session_date) : 'Sin registro'}
                                                    </Text>
                                                </View>
                                                <View style={styles.clientSingleDataRow}>
                                                    <Text style={styles.clientSingleDataLabel}>Medidas corporales registradas:</Text>
                                                    <Text style={styles.clientSingleDataValue}>
                                                        {latestSessionStats.bodyCount} de {latestSessionStats.totalApplicableBody}
                                                    </Text>
                                                </View>
                                                <View style={styles.clientSingleDataRow}>
                                                    <Text style={styles.clientSingleDataLabel}>Medidas de diseño registradas:</Text>
                                                    <Text style={styles.clientSingleDataValue}>
                                                        {latestSessionStats.designCount}
                                                    </Text>
                                                </View>
                                                <View style={styles.clientSingleDataRow}>
                                                    <Text style={styles.clientSingleDataLabel}>Completitud de la sesión:</Text>
                                                    <Text style={styles.clientSingleDataValue}>
                                                        {latestSessionStats.bodyCompletionPct}%
                                                    </Text>
                                                </View>
                                            </View>
                                        );
                                    })()}

                                    <View style={styles.clientSingleActionsRow}>
                                        <TouchableOpacity
                                            style={styles.clientSingleActionBtn}
                                            onPress={() => {
                                                if (sessions[0]) setSelectedSession(sessions[0]);
                                                setIsMeasuresTableCollapsed(false);
                                                setIsMannequinCollapsed(false);
                                            }}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.clientSingleActionBtnText}>👁️ Ver medidas</Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={styles.clientSingleActionBtnExport}
                                            onPress={() => {
                                                if (sessions[0]) setSelectedSession(sessions[0]);
                                                setIsMeasuresTableCollapsed(false);
                                                setIsExportMenuOpen(true);
                                            }}
                                            activeOpacity={0.8}
                                            accessibilityRole="button"
                                            accessibilityLabel="Exportar expediente de medidas"
                                        >
                                            <Text style={styles.clientSingleActionBtnExportText}>✦ Exportar</Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[styles.clientSingleActionBtn, styles.clientSingleActionBtnPrimary]}
                                            onPress={() => {
                                                setModalPreviousSession(null);
                                                setIsMeasurementModalOpen(true);
                                            }}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.clientSingleActionBtnText, styles.clientSingleActionBtnPrimaryText]}>
                                                + Nueva sesión
                                            </Text>
                                        </TouchableOpacity>
                                    </View>

                                    {/* Accesos directos conectados al ecosistema */}
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            flexWrap: 'wrap',
                                            gap: 6,
                                            marginTop: 10,
                                            paddingTop: 10,
                                            borderTopWidth: 1,
                                            borderTopColor: '#EFECE6',
                                        }}
                                    >
                                        {onNavigateDirectPattern && (
                                            <TouchableOpacity
                                                style={{
                                                    backgroundColor: '#C5A880',
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 6,
                                                    borderRadius: 5,
                                                }}
                                                onPress={onNavigateDirectPattern}
                                                activeOpacity={0.85}
                                            >
                                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#171411' }}>
                                                    Trazar en Patronaje Directo →
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                        <TouchableOpacity
                                            style={{
                                                backgroundColor: '#FAF7F2',
                                                borderWidth: 1,
                                                borderColor: '#DFD4C3',
                                                paddingHorizontal: 10,
                                                paddingVertical: 6,
                                                borderRadius: 5,
                                            }}
                                            onPress={() => {
                                                const measuresReturnTo = `${
                                                    isAdmin ? '/(admin)/patterns' : '/(designer)/patterns'
                                                }?workflow=measurements&client_id=${encodeURIComponent(selectedClient.id)}`;
                                                router.push({
                                                    pathname: '/mannequin-preview',
                                                    params: {
                                                        returnTo: measuresReturnTo,
                                                        returnLabel: '← Volver a Medidas M02',
                                                    },
                                                });
                                            }}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={{ fontSize: 11, fontWeight: '600', color: '#171411' }}>
                                                Maniquí 3D
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={{
                                                backgroundColor: '#FAF7F2',
                                                borderWidth: 1,
                                                borderColor: '#DFD4C3',
                                                paddingHorizontal: 10,
                                                paddingVertical: 6,
                                                borderRadius: 5,
                                            }}
                                            onPress={() => {
                                                const measuresReturnTo = `${
                                                    isAdmin ? '/(admin)/patterns' : '/(designer)/patterns'
                                                }?workflow=measurements&client_id=${encodeURIComponent(selectedClient.id)}`;
                                                router.push({
                                                    pathname: isAdmin ? '/(admin)/clients' : '/(designer)/clients',
                                                    params: {
                                                        client_id: selectedClient.id,
                                                        returnTo: measuresReturnTo,
                                                        returnLabel: '← Volver a Medidas M02',
                                                    },
                                                });
                                            }}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={{ fontSize: 11, fontWeight: '600', color: '#171411' }}>
                                                Ficha Clienta (M01)
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}

                            {/* SECCIÓN C: Historial de Sesiones (TARJETAS COMPACTAS) */}
                            {selectedClient && (
                                <View style={styles.sessionsHistorySection}>
                                    <View style={styles.sessionsHistoryHeaderRow}>
                                        <Text style={styles.sessionsHistoryTitle}>
                                            SESIONES DE MEDIDAS · {visibleSessions.length}
                                        </Text>
                                    </View>

                                    {visibleSessions.length === 0 ? (
                                        <View style={styles.emptySessionsCard}>
                                            <Text style={styles.emptySessionsText}>
                                                {isGroupClient && selectedPerson
                                                    ? `${selectedPerson.full_name} aún no tiene sesiones anatómicas registradas.`
                                                    : 'Esta clienta aún no tiene sesiones anatómicas registradas.'}
                                            </Text>
                                            <TouchableOpacity
                                                style={styles.createFirstSessionBtn}
                                                onPress={() => {
                                                    setModalPreviousSession(null);
                                                    setIsMeasurementModalOpen(true);
                                                }}
                                            >
                                                <Text style={styles.createFirstSessionBtnText}>+ Tomar Primera Sesión</Text>
                                            </TouchableOpacity>
                                        </View>
                                    ) : (
                                        visibleSessions.map((s) => {
                                            const isSelected = selectedSession?.id === s.id;
                                            const derivedCount = executionHistory.filter((e) => e.session_id === s.id).length;
                                            const sStats = analyzeSessionMeasurements(s.values);

                                            return (
                                                <View
                                                    key={s.id}
                                                    style={[
                                                        styles.workflowSessionCardCompact,
                                                        isSelected && styles.sessionCardActive,
                                                    ]}
                                                >
                                                    <View style={styles.sessionCardTop}>
                                                        <Text style={styles.sessionCompactTitle}>
                                                            Sesión v{s.version_number} · {formatDate(s.session_date)}
                                                        </Text>
                                                        <View
                                                            style={[
                                                                styles.sessionStatusPill,
                                                                s.status === 'completed'
                                                                    ? styles.sessionStatusCompleted
                                                                    : s.status === 'verified'
                                                                    ? styles.sessionStatusCompleted
                                                                    : styles.sessionStatusDraft,
                                                            ]}
                                                        >
                                                            <Text style={styles.sessionStatusPillText}>
                                                                {s.status === 'completed'
                                                                    ? 'FINALIZADA'
                                                                    : s.status === 'verified'
                                                                    ? 'VERIFICADA'
                                                                    : s.status === 'archived'
                                                                    ? 'ARCHIVADA'
                                                                    : 'BORRADOR'}
                                                            </Text>
                                                        </View>
                                                    </View>

                                                    <Text style={styles.sessionCompactSubtitle}>
                                                        {sStats.totalRegistered} medidas registradas ({sStats.bodyCount}/{sStats.totalApplicableBody} corporales · {sStats.bodyCompletionPct}% completitud)
                                                    </Text>

                                                    <View style={styles.sessionCompactActionsRow}>
                                                        <TouchableOpacity
                                                            style={[styles.sessionActionBtnCompact, isSelected && styles.sessionActionBtnActive]}
                                                            onPress={() => {
                                                                setSelectedSession(s);
                                                                setIsMeasuresTableCollapsed(false);
                                                            }}
                                                            activeOpacity={0.8}
                                                        >
                                                            <Text style={[styles.sessionActionBtnText, isSelected && styles.sessionActionBtnTextActive]}>
                                                                Ver medidas
                                                            </Text>
                                                        </TouchableOpacity>

                                                        <TouchableOpacity
                                                            style={styles.sessionActionBtnCompact}
                                                            onPress={() => {
                                                                setModalPreviousSession(s);
                                                                setIsMeasurementModalOpen(true);
                                                            }}
                                                            activeOpacity={0.8}
                                                        >
                                                            <Text style={styles.sessionActionBtnText}>
                                                                Rectificar
                                                            </Text>
                                                        </TouchableOpacity>

                                                        <TouchableOpacity
                                                            style={styles.sessionActionBtnCompact}
                                                            onPress={() => setViewingDerivedSessionId(s.id)}
                                                            activeOpacity={0.8}
                                                        >
                                                            <Text style={styles.sessionActionBtnText}>
                                                                Ver patrones derivados ({derivedCount})
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            );
                                        })
                                    )}
                                </View>
                            )}
                        </View>

                        {/* COLUMNA DERECHA: MANIQUÍ ANATÓMICO MAESTRO */}
                        <View
                            style={[
                                styles.measurementsRightCol,
                                isNarrowViewport ? { width: '100%', minWidth: 0 } : { minWidth: 420 },
                            ]}
                        >
                            {/* 2. MANIQUÍ ANATÓMICO MAESTRO DE ALTA COSTURA */}
                            <AtelierGrandAnatomicalMannequin
                                clientName={
                                    isGroupClient && selectedPerson
                                        ? `${selectedPerson.full_name} (${selectedClient?.full_name || ''})`
                                        : selectedClient?.full_name
                                }
                                measurementsMm={activeMeasurementsMm}
                                session={selectedSession}
                                demographic={personDemographic}
                                associatedCreationName={
                                    selectedSession?.creation_id
                                        ? clientCreations.find((c) => c.id === selectedSession.creation_id)?.name
                                        : undefined
                                }
                                isCollapsed={isMannequinCollapsed}
                                onToggleCollapse={() => setIsMannequinCollapsed(!isMannequinCollapsed)}
                                onRectify={() => {
                                    if (selectedSession) {
                                        setModalPreviousSession(selectedSession);
                                        setIsMeasurementModalOpen(true);
                                    }
                                }}
                                onNewSession={() => {
                                    setModalPreviousSession(null);
                                    setIsMeasurementModalOpen(true);
                                }}
                                selectedMeasureCode={selectedMeasureCode}
                                onSelectMeasureCode={setSelectedMeasureCode}
                                viewMode={mannequinViewMode}
                                onViewModeChange={setMannequinViewMode}
                                perspective={mannequinPerspective}
                                onPerspectiveChange={setMannequinPerspective}
                                onOpenExport={() => setIsExportMenuOpen(!isExportMenuOpen)}
                            />

                            {/* Cuando el Maniquí está oculto, MEDIDAS DE LA SESIÓN sube a ocupar la columna derecha */}
                            {isMannequinCollapsed && (
                                <View style={{ marginTop: 12 }}>
                                    {renderSessionMeasuresSection()}
                                </View>
                            )}

                            {/* Cuando AMBOS (Maniquí y Medidas) están ocultos, mostrar Resumen Ejecutivo sin espacio vacío */}
                            {isMannequinCollapsed && isMeasuresTableCollapsed && (
                                <View
                                    style={{
                                        marginTop: 12,
                                        backgroundColor: '#171411',
                                        borderRadius: 16,
                                        padding: 20,
                                        borderWidth: 1,
                                        borderColor: '#362D24',
                                        gap: 14,
                                    }}
                                >
                                    <View>
                                        <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 1.5, color: '#C8A870' }}>
                                            VISTA MINIMIZADA · RESUMEN EJECUTIVO
                                        </Text>
                                        <Text style={{ fontSize: 20, fontWeight: '700', color: '#FAF6EE', fontFamily: 'serif', marginTop: 4 }}>
                                            {selectedClient ? selectedClient.full_name : 'Clienta del Atelier'}
                                        </Text>
                                        <Text style={{ fontSize: 12.5, color: '#D7CBB8', marginTop: 2 }}>
                                            Maniquí y tabla de medidas colapsados. Reactiva cualquiera en un clic o continúa directo a patronaje.
                                        </Text>
                                    </View>

                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                                        {[
                                            { label: 'BUSTO', val: activeMeasurementsMm.contorno_busto },
                                            { label: 'CINTURA', val: activeMeasurementsMm.contorno_cintura },
                                            { label: 'CADERA', val: activeMeasurementsMm.contorno_cadera },
                                        ].map((item) => (
                                            <View
                                                key={item.label}
                                                style={{
                                                    flex: 1,
                                                    minWidth: 110,
                                                    backgroundColor: 'rgba(255,255,255,0.06)',
                                                    borderRadius: 12,
                                                    borderWidth: 1,
                                                    borderColor: 'rgba(200,168,112,0.28)',
                                                    padding: 12,
                                                }}
                                            >
                                                <Text style={{ fontSize: 10, fontWeight: '800', color: '#C8A870', letterSpacing: 0.8 }}>
                                                    {item.label}
                                                </Text>
                                                <Text style={{ fontSize: 20, fontWeight: '800', color: '#FAF6EE', fontFamily: 'serif', marginTop: 2 }}>
                                                    {item.val ? `${roundTo(item.val / 10, 1)} cm` : '—'}
                                                </Text>
                                            </View>
                                        ))}
                                    </View>

                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        <TouchableOpacity
                                            style={{
                                                paddingVertical: 9,
                                                paddingHorizontal: 14,
                                                borderRadius: 999,
                                                backgroundColor: '#C8A870',
                                            }}
                                            onPress={() => setIsMannequinCollapsed(false)}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#171411' }}>
                                                ✦ Mostrar Maniquí
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={{
                                                paddingVertical: 9,
                                                paddingHorizontal: 14,
                                                borderRadius: 999,
                                                backgroundColor: 'rgba(255,255,255,0.09)',
                                                borderWidth: 1,
                                                borderColor: 'rgba(200,168,112,0.45)',
                                            }}
                                            onPress={() => setIsMeasuresTableCollapsed(false)}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#FAF6EE' }}>
                                                📏 Mostrar Medidas
                                            </Text>
                                        </TouchableOpacity>
                                        {onNavigateDirectPattern && (
                                            <TouchableOpacity
                                                style={{
                                                    paddingVertical: 9,
                                                    paddingHorizontal: 14,
                                                    borderRadius: 999,
                                                    backgroundColor: 'rgba(200,168,112,0.16)',
                                                    borderWidth: 1,
                                                    borderColor: '#C8A870',
                                                }}
                                                onPress={onNavigateDirectPattern}
                                                activeOpacity={0.85}
                                            >
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#F3D299' }}>
                                                    Trazar en Patronaje Directo →
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>
                            )}
                        </View>
                    </View>

                    {/* 2. ÁREA INFERIOR: MEDIDAS DE LA SESIÓN EN ANCHO COMPLETO CUANDO EL MANIQUÍ ESTÁ EXPANDIDO */}
                    {!isMannequinCollapsed && (
                        <View style={styles.measurementsFullWidthSection}>
                            {renderSessionMeasuresSection()}
                        </View>
                    )}
                </View>
            );

    function renderSessionMeasuresSection() {
        return (() => {
                            const activeSessionStats = analyzeSessionMeasurements(activeMeasurementsMm);
                            return (
                                <View style={styles.detailedMeasuresTableCard}>
                                    {/* 4.A Encabezado compacto */}
                                    <View style={styles.detailedMeasuresHeaderRow}>
                                        <View style={{ flex: 1, minWidth: 260 }}>
                                            <Text style={styles.detailedMeasuresTitle}>
                                                MEDIDAS DE LA SESIÓN
                                            </Text>
                                            <Text style={styles.detailedMeasuresSub}>
                                                {selectedClient ? selectedClient.full_name : 'Clienta'} · Sesión v{selectedSession?.version_number || 1} · {selectedSession?.session_date ? formatDate(selectedSession.session_date) : 'Sin fecha'}
                                            </Text>
                                            <Text style={styles.detailedMeasuresCount}>
                                                {activeSessionStats.totalRegistered} medidas registradas en total
                                            </Text>
                                        </View>

                                        <View style={styles.detailedMeasuresControlsRow}>
                                            {/* MENÚ DESPLEGABLE DE EXPORTACIÓN EDITORIAL */}
                                            <View style={{ position: 'relative', zIndex: 1002 }}>
                                                <TouchableOpacity
                                                    style={[styles.detailedMeasuresBtn, styles.exportMenuBtn]}
                                                    onPress={() => setIsExportMenuOpen(!isExportMenuOpen)}
                                                    activeOpacity={0.8}
                                                    accessibilityRole="button"
                                                    accessibilityLabel="Exportar medidas, maniquíes y cobertura"
                                                >
                                                    <Text style={styles.exportMenuBtnText}>✦ Exportar ⌄</Text>
                                                </TouchableOpacity>

                                                <Modal
                                                    visible={isExportMenuOpen}
                                                    transparent
                                                    animationType="fade"
                                                    onRequestClose={() => setIsExportMenuOpen(false)}
                                                >
                                                    <Pressable
                                                        style={{
                                                            flex: 1,
                                                            backgroundColor: 'rgba(23, 20, 17, 0.55)',
                                                            justifyContent: 'center',
                                                            alignItems: 'center',
                                                            padding: 16,
                                                        }}
                                                        onPress={() => setIsExportMenuOpen(false)}
                                                    >
                                                        <Pressable
                                                            style={{
                                                                width: '94%',
                                                                maxWidth: 460,
                                                                backgroundColor: '#FFFFFF',
                                                                borderRadius: 16,
                                                                borderWidth: 1,
                                                                borderColor: '#D6C2A3',
                                                                overflow: 'hidden',
                                                            }}
                                                            onPress={(e) => e.stopPropagation?.()}
                                                        >
                                                            <View
                                                                style={{
                                                                    flexDirection: 'row',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'space-between',
                                                                    paddingHorizontal: 18,
                                                                    paddingVertical: 14,
                                                                    backgroundColor: '#171411',
                                                                }}
                                                            >
                                                                <View>
                                                                    <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 1.2, color: '#C8A870' }}>
                                                                        DOCUMENTACIÓN & TRAZABILIDAD · M02
                                                                    </Text>
                                                                    <Text style={{ fontSize: 17, fontWeight: '700', color: '#FAF6EE', fontFamily: 'serif', marginTop: 2 }}>
                                                                        Exportar Expediente Anatómico
                                                                    </Text>
                                                                </View>
                                                                <TouchableOpacity
                                                                    onPress={() => setIsExportMenuOpen(false)}
                                                                    style={{
                                                                        width: 30,
                                                                        height: 30,
                                                                        borderRadius: 15,
                                                                        backgroundColor: 'rgba(255,255,255,0.1)',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                    }}
                                                                    accessibilityLabel="Cerrar modal de exportación"
                                                                >
                                                                    <Text style={{ fontSize: 15, color: '#FAF6EE', fontWeight: '700' }}>✕</Text>
                                                                </TouchableOpacity>
                                                            </View>

                                                            <View style={{ padding: 16, gap: 10 }}>
                                                                {/* Opciones configurables para PDF y Excel */}
                                                                <View
                                                                    style={{
                                                                        backgroundColor: '#FAF7F2',
                                                                        borderRadius: 10,
                                                                        borderWidth: 1,
                                                                        borderColor: '#E5DCCB',
                                                                        padding: 12,
                                                                        gap: 10,
                                                                    }}
                                                                >
                                                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#171411' }}>
                                                                            Incluir Maniquí en PDF
                                                                        </Text>
                                                                        <View style={{ flexDirection: 'row', gap: 6 }}>
                                                                            {([
                                                                                { id: true, label: 'Sí' },
                                                                                { id: false, label: 'No' },
                                                                            ] as const).map((opt) => (
                                                                                <TouchableOpacity
                                                                                    key={String(opt.id)}
                                                                                    onPress={() => setExportIncludeMannequin(opt.id)}
                                                                                    style={{
                                                                                        paddingHorizontal: 12,
                                                                                        paddingVertical: 5,
                                                                                        borderRadius: 8,
                                                                                        backgroundColor: exportIncludeMannequin === opt.id ? '#171411' : '#FFFFFF',
                                                                                        borderWidth: 1,
                                                                                        borderColor: exportIncludeMannequin === opt.id ? '#171411' : '#D6C2A3',
                                                                                    }}
                                                                                >
                                                                                    <Text
                                                                                        style={{
                                                                                            fontSize: 11.5,
                                                                                            fontWeight: '700',
                                                                                            color: exportIncludeMannequin === opt.id ? '#FAF6EE' : '#5B5147',
                                                                                        }}
                                                                                    >
                                                                                        {opt.label}
                                                                                    </Text>
                                                                                </TouchableOpacity>
                                                                            ))}
                                                                        </View>
                                                                    </View>

                                                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#171411' }}>
                                                                            Medidas a exportar
                                                                        </Text>
                                                                        <View style={{ flexDirection: 'row', gap: 6 }}>
                                                                            {([
                                                                                { id: 'existing', label: 'Solo existentes' },
                                                                                { id: 'all', label: 'Catálogo completo' },
                                                                            ] as const).map((opt) => (
                                                                                <TouchableOpacity
                                                                                    key={opt.id}
                                                                                    onPress={() => setExportMeasuresScope(opt.id)}
                                                                                    style={{
                                                                                        paddingHorizontal: 10,
                                                                                        paddingVertical: 5,
                                                                                        borderRadius: 8,
                                                                                        backgroundColor: exportMeasuresScope === opt.id ? '#171411' : '#FFFFFF',
                                                                                        borderWidth: 1,
                                                                                        borderColor: exportMeasuresScope === opt.id ? '#171411' : '#D6C2A3',
                                                                                    }}
                                                                                >
                                                                                    <Text
                                                                                        style={{
                                                                                            fontSize: 11.5,
                                                                                            fontWeight: '700',
                                                                                            color: exportMeasuresScope === opt.id ? '#FAF6EE' : '#5B5147',
                                                                                        }}
                                                                                    >
                                                                                        {opt.label}
                                                                                    </Text>
                                                                                </TouchableOpacity>
                                                                            ))}
                                                                        </View>
                                                                    </View>
                                                                </View>

                                                            <TouchableOpacity
                                                                style={styles.exportDropdownItem}
                                                                onPress={() => {
                                                                    setIsExportMenuOpen(false);
                                                                    printAnatomicalDossier({
                                                                        clientName: selectedClient?.full_name,
                                                                        session: selectedSession,
                                                                        measurementsMm: activeMeasurementsMm,
                                                                        viewMode: mannequinViewMode,
                                                                        perspective: mannequinPerspective,
                                                                        demographic: 'woman',
                                                                        includeMannequin: exportIncludeMannequin,
                                                                        measuresScope: exportMeasuresScope,
                                                                    });
                                                                }}
                                                            >
                                                                <Text style={styles.exportItemIcon}>📄</Text>
                                                                <View style={{ flex: 1 }}>
                                                                    <Text style={styles.exportItemTitle}>Ficha Anatómica (PDF)</Text>
                                                                    <Text style={styles.exportItemSub}>
                                                                        {exportIncludeMannequin ? 'Con maniquí' : 'Sin maniquí'} ·{' '}
                                                                        {exportMeasuresScope === 'existing' ? 'solo medidas existentes' : 'catálogo completo'}
                                                                    </Text>
                                                                </View>
                                                            </TouchableOpacity>

                                                            <TouchableOpacity
                                                                style={styles.exportDropdownItem}
                                                                onPress={() => {
                                                                    setIsExportMenuOpen(false);
                                                                    const svg = generateStandaloneMannequinSvg({
                                                                        clientName: selectedClient?.full_name,
                                                                        session: selectedSession,
                                                                        measurementsMm: activeMeasurementsMm,
                                                                        viewMode: mannequinViewMode,
                                                                        perspective: mannequinPerspective,
                                                                        demographic: 'woman',
                                                                    });
                                                                    const filename = `Maniqui_${selectedClient?.full_name || 'Clienta'}_v${selectedSession?.version_number || 1}_${mannequinViewMode}_${mannequinPerspective}.svg`.replace(/\s+/g, '_');
                                                                    downloadFileInBrowser(svg, filename, 'image/svg+xml');
                                                                }}
                                                            >
                                                                <Text style={styles.exportItemIcon}>📐</Text>
                                                                <View style={{ flex: 1 }}>
                                                                    <Text style={styles.exportItemTitle}>Maniquí Anotado (SVG)</Text>
                                                                    <Text style={styles.exportItemSub}>Gráfico vectorial 1:1 de la vista activa</Text>
                                                                </View>
                                                            </TouchableOpacity>

                                                            <TouchableOpacity
                                                                style={styles.exportDropdownItem}
                                                                onPress={() => {
                                                                    setIsExportMenuOpen(false);
                                                                    const xlsxBytes = generateMeasurementsXlsx({
                                                                        clientName: selectedClient?.full_name,
                                                                        session: selectedSession,
                                                                        measurementsMm: activeMeasurementsMm,
                                                                        viewMode: mannequinViewMode,
                                                                        perspective: mannequinPerspective,
                                                                        measuresScope: exportMeasuresScope,
                                                                    });
                                                                    const filename = `Medidas_${selectedClient?.full_name || 'Clienta'}_v${selectedSession?.version_number || 1}.xlsx`.replace(/\s+/g, '_');
                                                                    downloadBinaryFileInBrowser(xlsxBytes, filename);
                                                                }}
                                                            >
                                                                <Text style={styles.exportItemIcon}>📊</Text>
                                                                <View style={{ flex: 1 }}>
                                                                    <Text style={styles.exportItemTitle}>Listado de Medidas (Excel .xlsx)</Text>
                                                                    <Text style={styles.exportItemSub}>3 hojas organizadas (Resumen, Corporales y Taller)</Text>
                                                                </View>
                                                            </TouchableOpacity>

                                                            <TouchableOpacity
                                                                style={styles.exportDropdownItem}
                                                                onPress={() => {
                                                                    setIsExportMenuOpen(false);
                                                                    const xlsxBytes = generateCoverageMatrixXlsx(
                                                                        activeMeasurementsMm,
                                                                        mannequinViewMode,
                                                                        mannequinPerspective
                                                                    );
                                                                    downloadBinaryFileInBrowser(
                                                                        xlsxBytes,
                                                                        'Matriz_Cobertura_Catalogo_Antropometrico.xlsx'
                                                                    );
                                                                }}
                                                            >
                                                                <Text style={styles.exportItemIcon}>🗺️</Text>
                                                                <View style={{ flex: 1 }}>
                                                                    <Text style={styles.exportItemTitle}>Matriz de Cobertura (Excel .xlsx)</Text>
                                                                    <Text style={styles.exportItemSub}>Diagnóstico completo + resumen % por categoría</Text>
                                                                </View>
                                                            </TouchableOpacity>
                                                            </View>
                                                        </Pressable>
                                                    </Pressable>
                                                </Modal>
                                            </View>

                                            <TouchableOpacity
                                                style={styles.detailedMeasuresBtn}
                                                onPress={() => setShowMmEquivalencies(!showMmEquivalencies)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.detailedMeasuresBtnText}>
                                                    {showMmEquivalencies ? 'Ocultar equivalencias en mm' : 'Mostrar equivalencias en mm'}
                                                </Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={styles.detailedMeasuresBtn}
                                                onPress={() => setIsMeasuresTableCollapsed(!isMeasuresTableCollapsed)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.detailedMeasuresBtnText}>
                                                    {isMeasuresTableCollapsed ? 'Mostrar medidas' : 'Ocultar medidas'}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>

                                    {/* 4.A.2 Métricas de clasificación del catálogo (6 Indicadores Diferenciados) */}
                                    <View style={styles.catalogMetricsStrip}>
                                        <View style={styles.catalogMetricCell}>
                                            <Text style={styles.catalogMetricLabel}>Medidas corporales registradas</Text>
                                            <Text style={styles.catalogMetricValue}>
                                                {activeSessionStats.bodyCount} de {activeSessionStats.totalApplicableBody}
                                            </Text>
                                        </View>

                                        <View style={styles.catalogMetricDivider} />

                                        <View style={styles.catalogMetricCell}>
                                            <Text style={styles.catalogMetricLabel}>Medidas de diseño registradas</Text>
                                            <Text style={styles.catalogMetricValue}>
                                                {activeSessionStats.designCount}
                                            </Text>
                                        </View>

                                        <View style={styles.catalogMetricDivider} />

                                        <View style={styles.catalogMetricCell}>
                                            <Text style={styles.catalogMetricLabel}>Parámetros de taller</Text>
                                            <Text style={styles.catalogMetricValue}>
                                                {activeSessionStats.workshopCount > 0 ? `${activeSessionStats.workshopCount} registrados` : `${WORKSHOP_PARAMETER_CODES.length} predeterminados`}
                                            </Text>
                                        </View>

                                        <View style={styles.catalogMetricDivider} />

                                        <View style={styles.catalogMetricCell}>
                                            <Text style={styles.catalogMetricLabel}>Cotas representadas en el maniquí</Text>
                                            <Text style={styles.catalogMetricValue}>
                                                {TOTAL_MANNEQUIN_COTAS} cotas
                                            </Text>
                                        </View>

                                        <View style={styles.catalogMetricDivider} />

                                        <View style={styles.catalogMetricCell}>
                                            <Text style={styles.catalogMetricLabel}>Completitud de la sesión</Text>
                                            <Text style={styles.catalogMetricValue}>
                                                {activeSessionStats.bodyCompletionPct}%
                                            </Text>
                                        </View>

                                        <View style={styles.catalogMetricDivider} />

                                        <View style={styles.catalogMetricCell}>
                                            <Text style={styles.catalogMetricLabel}>Medidas requeridas para esta plantilla</Text>
                                            <Text style={styles.catalogMetricValue}>
                                                {selectedTemplate
                                                    ? `${templateRequirementsCheck.present.length}/${selectedTemplate.required_measurements.length} cubiertas`
                                                    : 'Sin plantilla asignada'}
                                            </Text>
                                        </View>
                                    </View>

                            {!isMeasuresTableCollapsed && (
                                <>
                                    {/* 4.B Resumen visual de medidas principales (Hero Metrics) */}
                                    <View style={styles.measuresHeroContainer}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                            <IconBodyRuler size={13} color="#996B1F" />
                                            <Text style={styles.measuresHeroEyebrow}>MEDIDAS PRINCIPALES DEL CUERPO (CLIC PARA ABRIR GUÍA)</Text>
                                        </View>
                                        <View style={styles.measuresHeroRow}>
                                            <TouchableOpacity
                                                style={[
                                                    styles.measuresHeroCard,
                                                    selectedMeasureCode === 'contorno_busto' && styles.measuresHeroCardSelected,
                                                ]}
                                                onPress={() => handleOpenMeasureGuide('contorno_busto')}
                                                activeOpacity={0.8}
                                                accessibilityRole="button"
                                                accessibilityLabel="Ver guía de Contorno de Busto"
                                            >
                                                <Text style={styles.measuresHeroLabel}>BUSTO</Text>
                                                <Text style={styles.measuresHeroVal}>
                                                    {activeMeasurementsMm.contorno_busto ? `${roundTo(activeMeasurementsMm.contorno_busto / 10, 1)} cm` : '—'}
                                                </Text>
                                                {showMmEquivalencies && activeMeasurementsMm.contorno_busto ? (
                                                    <Text style={styles.measuresHeroSubVal}>{Math.round(activeMeasurementsMm.contorno_busto)} mm</Text>
                                                ) : null}
                                                <View style={styles.measuresHeroActionRow}>
                                                    <IconInfoGuide size={11} color="#A78350" />
                                                    <Text style={styles.measuresHeroActionText}>Ver guía ↗</Text>
                                                </View>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[
                                                    styles.measuresHeroCard,
                                                    selectedMeasureCode === 'contorno_cintura' && styles.measuresHeroCardSelected,
                                                ]}
                                                onPress={() => handleOpenMeasureGuide('contorno_cintura')}
                                                activeOpacity={0.8}
                                                accessibilityRole="button"
                                                accessibilityLabel="Ver guía de Contorno de Cintura"
                                            >
                                                <Text style={styles.measuresHeroLabel}>CINTURA</Text>
                                                <Text style={styles.measuresHeroVal}>
                                                    {activeMeasurementsMm.contorno_cintura ? `${roundTo(activeMeasurementsMm.contorno_cintura / 10, 1)} cm` : '—'}
                                                </Text>
                                                {showMmEquivalencies && activeMeasurementsMm.contorno_cintura ? (
                                                    <Text style={styles.measuresHeroSubVal}>{Math.round(activeMeasurementsMm.contorno_cintura)} mm</Text>
                                                ) : null}
                                                <View style={styles.measuresHeroActionRow}>
                                                    <IconInfoGuide size={11} color="#A78350" />
                                                    <Text style={styles.measuresHeroActionText}>Ver guía ↗</Text>
                                                </View>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[
                                                    styles.measuresHeroCard,
                                                    selectedMeasureCode === 'contorno_cadera' && styles.measuresHeroCardSelected,
                                                ]}
                                                onPress={() => handleOpenMeasureGuide('contorno_cadera')}
                                                activeOpacity={0.8}
                                                accessibilityRole="button"
                                                accessibilityLabel="Ver guía de Contorno de Cadera"
                                            >
                                                <Text style={styles.measuresHeroLabel}>CADERA</Text>
                                                <Text style={styles.measuresHeroVal}>
                                                    {activeMeasurementsMm.contorno_cadera ? `${roundTo(activeMeasurementsMm.contorno_cadera / 10, 1)} cm` : '—'}
                                                </Text>
                                                {showMmEquivalencies && activeMeasurementsMm.contorno_cadera ? (
                                                    <Text style={styles.measuresHeroSubVal}>{Math.round(activeMeasurementsMm.contorno_cadera)} mm</Text>
                                                ) : null}
                                                <View style={styles.measuresHeroActionRow}>
                                                    <IconInfoGuide size={11} color="#A78350" />
                                                    <Text style={styles.measuresHeroActionText}>Ver guía ↗</Text>
                                                </View>
                                            </TouchableOpacity>
                                        </View>

                                        {/* Medidas secundarias de referencia anatómica */}
                                        <View style={styles.measuresSecondaryGrid}>
                                            {[
                                                { label: 'Alto de busto', code: 'contorno_alto_busto' },
                                                { label: 'Bajo busto', code: 'contorno_bajo_busto' },
                                                { label: 'Ancho de hombros', code: 'ancho_hombros' },
                                                { label: 'Ancho de espalda', code: 'ancho_espalda' },
                                                { label: 'Largo talle delantero', code: 'largo_talle_delantero' },
                                                { label: 'Largo talle espalda', code: 'largo_talle_espalda' },
                                            ].map((item) => {
                                                const val = activeMeasurementsMm[item.code];
                                                const hasVal = typeof val === 'number' && Number.isFinite(val) && val > 0;
                                                const isSelected = selectedMeasureCode === item.code;
                                                return (
                                                    <TouchableOpacity
                                                        key={item.code}
                                                        style={[
                                                            styles.measuresSecondaryItem,
                                                            isSelected && styles.measuresSecondaryItemSelected,
                                                        ]}
                                                        onPress={() => {
                                                            const cov = getMeasurementCoverageDetail(item.code, mannequinViewMode, mannequinPerspective);
                                                            if (cov.status === 'other_view' && cov.switchAction) {
                                                                if (cov.switchAction.targetView) setMannequinViewMode(cov.switchAction.targetView);
                                                                if (cov.switchAction.targetPerspective) setMannequinPerspective(cov.switchAction.targetPerspective);
                                                                setSelectedMeasureCode(item.code);
                                                            } else {
                                                                handleOpenMeasureGuide(item.code);
                                                            }
                                                        }}
                                                        activeOpacity={0.8}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Ver guía de ${item.label}`}
                                                    >
                                                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <Text style={styles.measuresSecondaryLabel}>{item.label}</Text>
                                                            <Text style={{ fontSize: 9, color: '#A78350' }}>↗</Text>
                                                        </View>
                                                        {(() => {
                                                            const cov = getMeasurementCoverageDetail(item.code, mannequinViewMode, mannequinPerspective);
                                                            return (
                                                                <View style={[styles.coveragePill, { backgroundColor: cov.badgeBg, borderColor: cov.badgeColor + '55', marginTop: 3, marginBottom: 3 }]}>
                                                                    <Text style={[styles.coveragePillText, { color: cov.badgeColor }]}>{cov.badgeLabel}</Text>
                                                                </View>
                                                            );
                                                        })()}
                                                        <Text style={[styles.measuresSecondaryVal, !hasVal && styles.measuresSecondaryValMissing]}>
                                                            {hasVal ? `${roundTo(val / 10, 1)} cm${showMmEquivalencies ? ` (${Math.round(val)} mm)` : ''}` : 'No registrada'}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>

                                    {/* Barra de búsqueda y filtros rápidos de cotas */}
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            flexWrap: 'wrap',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 10,
                                            marginTop: 12,
                                            marginBottom: 4,
                                        }}
                                    >
                                        <TextInput
                                            style={{
                                                flex: 1,
                                                minWidth: 210,
                                                backgroundColor: '#FAF8F4',
                                                borderWidth: 1,
                                                borderColor: '#E5DCCB',
                                                borderRadius: 6,
                                                paddingHorizontal: 12,
                                                paddingVertical: 7,
                                                fontSize: 12,
                                                color: '#171411',
                                            }}
                                            placeholder="Buscar medida (ej: busto, cintura, hombro, tiro...)"
                                            placeholderTextColor="#8A7E72"
                                            value={measureSearch}
                                            onChangeText={setMeasureSearch}
                                        />
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                            {(
                                                [
                                                    { id: 'all', label: 'Todas' },
                                                    { id: 'registered', label: 'Registradas' },
                                                    { id: 'missing', label: 'Sin registrar' },
                                                ] as const
                                            ).map((chip) => {
                                                const active = measureFilter === chip.id;
                                                return (
                                                    <TouchableOpacity
                                                        key={chip.id}
                                                        style={{
                                                            paddingHorizontal: 11,
                                                            paddingVertical: 6,
                                                            borderRadius: 16,
                                                            backgroundColor: active ? '#171411' : '#FAF7F2',
                                                            borderWidth: 1,
                                                            borderColor: active ? '#171411' : '#E5DCCB',
                                                        }}
                                                        onPress={() => setMeasureFilter(chip.id)}
                                                    >
                                                        <Text
                                                            style={{
                                                                fontSize: 11,
                                                                fontWeight: '700',
                                                                color: active ? '#FAF8F4' : '#6E6359',
                                                            }}
                                                        >
                                                            {chip.label}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>

                                    {/* 4.C Secciones Desplegables con Jerarquía Editorial y Separación por Grupos */}
                                    <View style={styles.measureAccordionsContainer}>
                                        {MEASURE_CATEGORIES_DEFINITION.map((cat, idx) => {
                                            const prevCat = idx > 0 ? MEASURE_CATEGORIES_DEFINITION[idx - 1] : null;
                                            const isNewSection = !prevCat || prevCat.groupSection !== cat.groupSection;
                                            const isWorkshop = cat.groupSection === 'Parámetros de taller';
                                            const cleanSearch = measureSearch.trim().toLowerCase();

                                            const filteredCodes = cat.codes.filter((code) => {
                                                const workshopDef = WORKSHOP_PARAMETER_DEFINITIONS[code];
                                                const def = MEASUREMENT_MAP[code] || workshopDef;
                                                const name = (def?.name || code).toLowerCase();
                                                if (cleanSearch && !name.includes(cleanSearch) && !code.toLowerCase().includes(cleanSearch)) {
                                                    return false;
                                                }
                                                const rawVal = activeMeasurementsMm[code];
                                                const valMm = rawVal ?? (workshopDef ? workshopDef.defaultValMm : undefined);
                                                const hasVal = typeof valMm === 'number' && Number.isFinite(valMm) && valMm > 0;
                                                if (measureFilter === 'registered' && !hasVal) return false;
                                                if (measureFilter === 'missing' && hasVal) return false;
                                                return true;
                                            });

                                            if ((cleanSearch || measureFilter !== 'all') && filteredCodes.length === 0) {
                                                return null;
                                            }

                                            const isExpanded =
                                                Boolean(cleanSearch) ||
                                                measureFilter !== 'all' ||
                                                (expandedMeasureCategories[cat.id] ?? false);
                                            const registeredCount = cat.codes.filter(c => {
                                                const val = activeMeasurementsMm[c];
                                                return (typeof val === 'number' && Number.isFinite(val) && val > 0) || (isWorkshop && WORKSHOP_PARAMETER_DEFINITIONS[c] !== undefined);
                                            }).length;

                                            return (
                                                <View key={cat.id}>
                                                    {isNewSection && (
                                                        <View style={styles.measureCategorySectionBanner}>
                                                            <Text style={styles.measureCategorySectionBadge}>
                                                                {cat.groupSection.toUpperCase()}
                                                            </Text>
                                                        </View>
                                                    )}
                                                    <View style={styles.measureAccordionCard}>
                                                        <TouchableOpacity
                                                            style={styles.measureAccordionHeader}
                                                            onPress={() => toggleMeasureCategory(cat.id)}
                                                            activeOpacity={0.8}
                                                        >
                                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                                                {getCategoryCoutureIcon(cat.id, { size: 16, color: colors.champagneGold })}
                                                                <Text style={styles.measureAccordionTitle}>{cat.title}</Text>
                                                                <View style={styles.measureAccordionCountBadge}>
                                                                    <Text style={styles.measureAccordionCountText}>
                                                                        {registeredCount} / {cat.codes.length}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text style={styles.measureAccordionChevron}>
                                                                {isExpanded ? '⌃' : '⌄'}
                                                            </Text>
                                                        </TouchableOpacity>

                                                        {isExpanded && (
                                                            <View style={styles.measureAccordionBody}>
                                                                {filteredCodes.map((code) => {
                                                                    const workshopDef = WORKSHOP_PARAMETER_DEFINITIONS[code];
                                                                    const def = MEASUREMENT_MAP[code] || workshopDef;
                                                                    const rawVal = activeMeasurementsMm[code];
                                                                    const valMm = rawVal ?? (workshopDef ? workshopDef.defaultValMm : undefined);
                                                                    const hasVal = typeof valMm === 'number' && Number.isFinite(valMm) && valMm > 0;
                                                                    const isSmallMm = code.includes('holgura') || code.includes('margen') || code.includes('inclinacion');
                                                                    const cmVal = roundTo((valMm || 0) / 10, 1);
                                                                    const name = def?.name || code;

                                                                    const isSelected = selectedMeasureCode === code;
                                                                    return (
                                                                        <TouchableOpacity
                                                                            key={code}
                                                                            style={[
                                                                                styles.measureCardCell,
                                                                                cardColStyle,
                                                                                !hasVal && styles.measureCardCellEmpty,
                                                                                isSelected && styles.measureCardCellSelected,
                                                                            ]}
                                                                            onPress={() => {
                                                                                const cov = getMeasurementCoverageDetail(code, mannequinViewMode, mannequinPerspective);
                                                                                if (cov.status === 'other_view' && cov.switchAction) {
                                                                                    if (cov.switchAction.targetView) setMannequinViewMode(cov.switchAction.targetView);
                                                                                    if (cov.switchAction.targetPerspective) setMannequinPerspective(cov.switchAction.targetPerspective);
                                                                                    setSelectedMeasureCode(code);
                                                                                } else {
                                                                                    handleOpenMeasureGuide(code);
                                                                                }
                                                                            }}
                                                                            activeOpacity={0.8}
                                                                            accessibilityRole="button"
                                                                            accessibilityLabel={`Ver guía de ${name}`}
                                                                        >
                                                                            <View style={{ flex: 1, paddingRight: 8 }}>
                                                                                <Text style={styles.measureCardName}>{name}</Text>
                                                                                {workshopDef && rawVal === undefined && (
                                                                                    <Text style={styles.measureCardCode}>
                                                                                        Base de taller
                                                                                    </Text>
                                                                                )}
                                                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                                                                    <View style={styles.measureCardCellAction}>
                                                                                        <IconInfoGuide size={10} color="#A78350" />
                                                                                        <Text style={styles.measureCardActionText}>Ver guía ↗</Text>
                                                                                    </View>
                                                                                    {(() => {
                                                                                        const cov = getMeasurementCoverageDetail(code, mannequinViewMode, mannequinPerspective);
                                                                                        return (
                                                                                            <View style={[styles.coveragePill, { backgroundColor: cov.badgeBg, borderColor: cov.badgeColor + '55' }]}>
                                                                                                <Text style={[styles.coveragePillText, { color: cov.badgeColor }]}>{cov.badgeLabel}</Text>
                                                                                            </View>
                                                                                        );
                                                                                    })()}
                                                                                </View>
                                                                            </View>
                                                                            <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                                                                                {hasVal ? (
                                                                                    <>
                                                                                        <Text style={styles.measureCardValCm}>
                                                                                            {isSmallMm ? `${Math.round(valMm)} mm` : `${cmVal} cm`}
                                                                                        </Text>
                                                                                        {showMmEquivalencies && (
                                                                                            <Text style={styles.measureCardValMm}>
                                                                                                {isSmallMm ? `(${cmVal} cm)` : `(${Math.round(valMm)} mm)`}
                                                                                            </Text>
                                                                                        )}
                                                                                    </>
                                                                                ) : (
                                                                                    <Text style={styles.measureCardValMissing}>No registrada</Text>
                                                                                )}
                                                                            </View>
                                                                        </TouchableOpacity>
                                                                    );
                                                                })}
                                                            </View>
                                                        )}
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>
                                </>
                            )}
                        </View>
                    );
                })();
    }
};
