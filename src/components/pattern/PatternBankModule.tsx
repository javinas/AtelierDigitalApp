// ==============================================================================
// ATELIER DIGITAL — MÓDULO 02: BANCO GLOBAL DE PATRONES CAD
// Archivo: src/components/pattern/PatternBankModule.tsx
// ==============================================================================
// Biblioteca visual de alta costura, linajes paramétricos y ejecuciones 1:1.
// Características:
//   · Estética editorial Obsidian (#171411) + Champagne Gold (#C8A870) + Ivory (#F8F2E9)
//   · Deep-links exactos a Clienta (M01), Creación (M03) y Mesa CAD (M02) con retorno
//   · Conversión precisa mm → cm + etiquetas humanas desde MEASUREMENT_MAP
//   · Vista dual (Tarjetas Visuales 1/2 col · Archivo Compacto) + Modal 4 pestañas
//   · Filtros 100% responsivos con flexWrap (sin recorte horizontal en móvil/tableta)
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { typography } from '../../theme/typography';
import { isTestOrDemoClientRecord } from '../../data/clientDirectoryCatalog';
import {
    fetchAllPatternExecutions,
    fetchPatternAdjustments,
} from '../../services/patternService';
import { fetchCreations } from '../../services/creationService';
import {
    GarmentType,
    PatternAdjustment,
    PatternExecution,
    PatternStatus,
} from '../../types/pattern/pattern';
import { Creation } from '../../types/creation';
import {
    calculateGlobalPatternStats,
    GlobalPatternCadGroup,
    groupGlobalPatternsByLineage,
    resolveCanonicalGarmentTitle,
} from '../../utils/clientPatternLineageHelper';
import {
    formatSnapshotMeasurementCm,
    PatternBankInspectorModal,
    resolveMeasurementDisplayName,
} from './PatternBankInspectorModal';

// ------------------------------------------------------------------------------
// CATÁLOGO COMPLETO DE IMÁGENES EDITORIALES (21 TIPOS DE PRENDA)
// ------------------------------------------------------------------------------
const PATTERN_GARMENT_IMAGES: Record<GarmentType, any> = {
    bodice: require('../../../assets/garments/bodice.jpg'),
    sleeve: require('../../../assets/garments/sleeve.jpg'),
    skirt: require('../../../assets/garments/skirt.jpg'),
    pants: require('../../../assets/garments/pants.jpg'),
    dress: require('../../../assets/garments/dress.jpg'),
    blouse: require('../../../assets/garments/blouse.jpg'),
    shirt: require('../../../assets/garments/shirt.jpg'),
    corset: require('../../../assets/garments/corset.jpg'),
    jacket: require('../../../assets/garments/jacket.jpg'),
    coat: require('../../../assets/garments/coat.jpg'),
    shirt_dress: require('../../../assets/garments/shirt_dress.jpg'),
    tailored_vest: require('../../../assets/garments/tailored_vest.jpg'),
    short: require('../../../assets/garments/short.jpg'),
    cargo_pants: require('../../../assets/garments/cargo_pants.jpg'),
    trench_coat: require('../../../assets/garments/trench_coat.jpg'),
    atelier_robe: require('../../../assets/garments/atelier_robe.jpg'),
    evening_gown: require('../../../assets/garments/evening_gown.jpg'),
    bridal_gown: require('../../../assets/garments/bridal_gown.jpg'),
    draped_asymmetric_dress: require('../../../assets/garments/draped_asymmetric_dress.jpg'),
    bomber_jacket: require('../../../assets/garments/bomber_jacket.jpg'),
    denim_couture_jacket: require('../../../assets/garments/denim_couture_jacket.jpg'),
};

export function getPatternPhoto(
    garmentType: GarmentType,
    creationPhotoUrl?: string | null
): any {
    if (creationPhotoUrl && creationPhotoUrl.trim().length > 0) {
        return { uri: creationPhotoUrl };
    }
    return PATTERN_GARMENT_IMAGES[garmentType] || PATTERN_GARMENT_IMAGES.dress;
}

const ALL_GARMENT_TYPES: GarmentType[] = Object.keys(
    PATTERN_GARMENT_IMAGES
) as GarmentType[];

// ------------------------------------------------------------------------------
// PROPS Y TIPOS INTERNOS
// ------------------------------------------------------------------------------
interface PatternBankModuleProps {
    onBack: () => void;
    titleBack?: string;
    onOpenCad?: (params: {
        clientId?: string | null;
        sessionId?: string | null;
        creationId?: string | null;
        garmentType?: GarmentType | null;
        executionId?: string | null;
    }) => void;
    onOpenClientDossier?: (clientId: string) => void;
    onOpenCreation?: (creationId: string) => void;
}

type OriginFilter = 'all' | 'creation' | 'direct' | 'free' | 'derived';
type StatusFilter = 'all' | 'approved_by_designer' | 'pending_fitting' | 'draft';
type SortOrder = 'newest' | 'oldest';
type ViewMode = 'cards' | 'compact';

function formatShortDate(isoDate?: string | null): string {
    if (!isoDate) return '—';
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

function getStatusPillMeta(status: PatternStatus): {
    label: string;
    shortLabel: string;
    bg: string;
    text: string;
    border: string;
    dot: string;
} {
    switch (status) {
        case 'approved_by_designer':
            return {
                label: 'APROBADO · VIGENTE',
                shortLabel: 'APROBADO',
                bg: 'rgba(34, 84, 48, 0.92)',
                text: '#E6F7EA',
                border: 'rgba(134, 219, 157, 0.55)',
                dot: '#6EE794',
            };
        case 'pending_fitting':
            return {
                label: 'EN FITTING',
                shortLabel: 'EN FITTING',
                bg: 'rgba(148, 106, 38, 0.94)',
                text: '#FFF5E1',
                border: 'rgba(235, 198, 130, 0.65)',
                dot: '#F5C469',
            };
        case 'needs_revision':
            return {
                label: 'EN REVISIÓN',
                shortLabel: 'REVISIÓN',
                bg: 'rgba(165, 34, 44, 0.92)',
                text: '#FFE6E8',
                border: 'rgba(255, 155, 165, 0.6)',
                dot: '#FF8A96',
            };
        case 'generated':
            return {
                label: 'GENERADO',
                shortLabel: 'GENERADO',
                bg: 'rgba(36, 70, 102, 0.92)',
                text: '#E3F0FB',
                border: 'rgba(138, 189, 232, 0.55)',
                dot: '#8AC5F5',
            };
        default:
            return {
                label: 'BORRADOR',
                shortLabel: 'BORRADOR',
                bg: 'rgba(40, 34, 28, 0.92)',
                text: '#F2E7D8',
                border: 'rgba(200, 168, 112, 0.45)',
                dot: '#C8A870',
            };
    }
}

function getCompactStatusBadge(status: PatternStatus): {
    label: string;
    bg: string;
    text: string;
    border: string;
} {
    switch (status) {
        case 'approved_by_designer':
            return {
                label: 'Aprobado',
                bg: '#EEF7F0',
                text: '#215B32',
                border: '#B9DEC2',
            };
        case 'pending_fitting':
            return {
                label: 'En Fitting',
                bg: '#FDF6E9',
                text: '#8D611E',
                border: '#E5CFA2',
            };
        case 'needs_revision':
            return {
                label: 'Revisión',
                bg: '#FDF0F1',
                text: '#A81E2B',
                border: '#EFC2C6',
            };
        case 'generated':
            return {
                label: 'Generado',
                bg: '#EEF4FA',
                text: '#244E78',
                border: '#C1D8EC',
            };
        default:
            return {
                label: 'Borrador',
                bg: '#F4F1EB',
                text: '#5A4D3E',
                border: '#DDD3C4',
            };
    }
}

function isTestPatternGroup(group: GlobalPatternCadGroup): boolean {
    if (
        isTestOrDemoClientRecord({
            full_name: group.clientName,
            email: group.clientEmail,
        })
    ) {
        return true;
    }
    const haystack = `${group.creationName || ''} ${group.activeExecution.notes || ''}`.toLowerCase();
    return /\bprueba\b|\bdemo\b|\btest\b/.test(haystack);
}

// ------------------------------------------------------------------------------
// COMPONENTE PRINCIPAL
// ------------------------------------------------------------------------------
export function PatternBankModule({
    onBack,
    titleBack = '← Volver al Atelier Diseñadora',
    onOpenCad,
    onOpenClientDossier,
    onOpenCreation,
}: PatternBankModuleProps) {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 1080;
    const isTablet = width >= 680 && width < 1080;
    const isMobile = width < 680;
    const isTwoColGrid = width >= 880;

    // Datos reales desde Supabase
    const [rawExecutions, setRawExecutions] = useState<PatternExecution[]>([]);
    const [creations, setCreations] = useState<Creation[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Controles de visualización y filtros
    const [searchQuery, setSearchQuery] = useState('');
    const [originFilter, setOriginFilter] = useState<OriginFilter>('all');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [garmentFilter, setGarmentFilter] = useState<string>('all');
    const [clientFilter, setClientFilter] = useState<string>('all');
    const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
    const [viewMode, setViewMode] = useState<ViewMode>('cards');
    const [hideTestPatterns, setHideTestPatterns] = useState(false);
    const [showOntologyGuide, setShowOntologyGuide] = useState(false);
    const [showAllFeatured, setShowAllFeatured] = useState(false);
    const [showFiltersPanel, setShowFiltersPanel] = useState<boolean>(width >= 900);
    const [showAllCatalogGarments, setShowAllCatalogGarments] = useState(false);

    // Acordeón inline de linaje en tarjetas
    const [expandedLineageIds, setExpandedLineageIds] = useState<Record<string, boolean>>({});

    // Modal inspector de 4 pestañas
    const [inspectingExecution, setInspectingExecution] =
        useState<PatternExecution | null>(null);
    const [inspectingAdjustments, setInspectingAdjustments] = useState<PatternAdjustment[]>([]);
    const [loadingAdjustments, setLoadingAdjustments] = useState(false);

    // --------------------------------------------------------------------------
    // CARGA DE DATOS
    // --------------------------------------------------------------------------
    const fetchBankPayload = useCallback(async () => {
        const [execResult, creationsResult] = await Promise.all([
            fetchAllPatternExecutions(),
            fetchCreations(),
        ]);
        return { execResult, creationsResult };
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const { execResult, creationsResult } = await fetchBankPayload();
            if (execResult.error) {
                setErrorMsg(execResult.error);
            }
            setRawExecutions(execResult.data || []);
            setCreations(creationsResult.data || []);
        } catch (err: any) {
            setErrorMsg(
                err?.message || 'Error al cargar el Banco Global de Patrones CAD.'
            );
        } finally {
            setLoading(false);
        }
    }, [fetchBankPayload]);

    useEffect(() => {
        let isMounted = true;
        fetchBankPayload()
            .then(({ execResult, creationsResult }) => {
                if (!isMounted) return;
                setErrorMsg(execResult.error || null);
                setRawExecutions(execResult.data || []);
                setCreations(creationsResult.data || []);
                setLoading(false);
            })
            .catch((err: any) => {
                if (!isMounted) return;
                setErrorMsg(
                    err?.message || 'Error al cargar el Banco Global de Patrones CAD.'
                );
                setLoading(false);
            });
        return () => {
            isMounted = false;
        };
    }, [fetchBankPayload]);

    // --------------------------------------------------------------------------
    // AGRUPACIÓN ONTOLÓGICA Y ESTADÍSTICAS
    // --------------------------------------------------------------------------
    const allGroupedPatterns = useMemo<GlobalPatternCadGroup[]>(() => {
        return groupGlobalPatternsByLineage(rawExecutions, creations);
    }, [rawExecutions, creations]);

    const testPatternsCount = useMemo(() => {
        return allGroupedPatterns.filter((g) => isTestPatternGroup(g)).length;
    }, [allGroupedPatterns]);

    const visibleBasePatterns = useMemo(() => {
        if (!hideTestPatterns) return allGroupedPatterns;
        return allGroupedPatterns.filter((g) => !isTestPatternGroup(g));
    }, [allGroupedPatterns, hideTestPatterns]);

    const baseStats = useMemo(() => {
        const execCount = hideTestPatterns
            ? visibleBasePatterns.reduce((acc, g) => acc + g.totalExecutions, 0)
            : rawExecutions.length;
        return calculateGlobalPatternStats(visibleBasePatterns, execCount);
    }, [visibleBasePatterns, rawExecutions.length, hideTestPatterns]);

    const distinctClients = useMemo(() => {
        const map = new Map<string, string>();
        visibleBasePatterns.forEach((g) => {
            if (g.clientId && g.clientName) {
                map.set(g.clientId, g.clientName);
            }
        });
        return Array.from(map.entries())
            .map(([id, name]) => ({ id, name }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [visibleBasePatterns]);

    const presentGarmentTypes = useMemo(() => {
        const set = new Set<GarmentType>();
        visibleBasePatterns.forEach((g) => set.add(g.garmentType));
        if (garmentFilter !== 'all') {
            set.add(garmentFilter as GarmentType);
        }
        return Array.from(set);
    }, [visibleBasePatterns, garmentFilter]);

    const garmentChipsToDisplay = useMemo(() => {
        if (showAllCatalogGarments || presentGarmentTypes.length === 0) {
            return ALL_GARMENT_TYPES;
        }
        return presentGarmentTypes;
    }, [showAllCatalogGarments, presentGarmentTypes]);

    const derivedCount = useMemo(() => {
        return visibleBasePatterns.filter((g) => g.isDerived).length;
    }, [visibleBasePatterns]);

    const activeFiltersCount = useMemo(() => {
        let count = 0;
        if (originFilter !== 'all') count += 1;
        if (statusFilter !== 'all') count += 1;
        if (clientFilter !== 'all') count += 1;
        if (garmentFilter !== 'all') count += 1;
        if (searchQuery.trim().length > 0) count += 1;
        return count;
    }, [originFilter, statusFilter, clientFilter, garmentFilter, searchQuery]);

    // --------------------------------------------------------------------------
    // APLICACIÓN DE FILTROS Y ORDENAMIENTO
    // --------------------------------------------------------------------------
    const filteredPatterns = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        const list = visibleBasePatterns.filter((g) => {
            if (originFilter === 'creation' && !g.isCreation) return false;
            if (originFilter === 'direct' && !g.isDirect) return false;
            if (originFilter === 'free' && !g.isFree) return false;
            if (originFilter === 'derived' && !g.isDerived) return false;

            if (statusFilter === 'approved_by_designer' && g.status !== 'approved_by_designer') {
                return false;
            }
            if (
                statusFilter === 'pending_fitting' &&
                g.status !== 'pending_fitting' &&
                g.status !== 'needs_revision'
            ) {
                return false;
            }
            if (
                statusFilter === 'draft' &&
                g.status !== 'draft' &&
                g.status !== 'generated'
            ) {
                return false;
            }

            if (garmentFilter !== 'all' && g.garmentType !== garmentFilter) return false;
            if (clientFilter !== 'all' && g.clientId !== clientFilter) return false;

            if (q.length > 0) {
                const haystack = [
                    g.patternTitle,
                    g.garmentType,
                    g.clientName || '',
                    g.creationName || '',
                    g.activeExecution.version_label || '',
                    g.activeExecution.notes || '',
                    g.badgeText || '',
                ]
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }

            return true;
        });

        return [...list].sort((a, b) => {
            const ta = new Date(a.updatedAt).getTime();
            const tb = new Date(b.updatedAt).getTime();
            return sortOrder === 'newest' ? tb - ta : ta - tb;
        });
    }, [
        visibleBasePatterns,
        originFilter,
        statusFilter,
        garmentFilter,
        clientFilter,
        searchQuery,
        sortOrder,
    ]);

    const featuredPatterns = useMemo(() => {
        if (showAllFeatured) return visibleBasePatterns;
        return visibleBasePatterns.slice(0, isMobile && width < 430 ? 3 : 4);
    }, [visibleBasePatterns, showAllFeatured, isMobile, width]);

    // --------------------------------------------------------------------------
    // ACCIONES DE NAVEGACIÓN Y DEEP-LINKS CONTEXTUALES
    // --------------------------------------------------------------------------
    const handleClearFilters = () => {
        setSearchQuery('');
        setOriginFilter('all');
        setStatusFilter('all');
        setGarmentFilter('all');
        setClientFilter('all');
    };

    const handleInspectExecution = async (execution: PatternExecution) => {
        setInspectingExecution(execution);
        setLoadingAdjustments(true);
        try {
            const adjs = await fetchPatternAdjustments(execution.id);
            setInspectingAdjustments(adjs);
        } catch {
            setInspectingAdjustments([]);
        } finally {
            setLoadingAdjustments(false);
        }
    };

    const handleJumpToClient = (clientId?: string | null) => {
        if (!clientId) return;
        setInspectingExecution(null);
        if (onOpenClientDossier) {
            onOpenClientDossier(clientId);
            return;
        }
        router.push({
            pathname: '/(designer)/clients',
            params: {
                client_id: clientId,
                returnTo: '/(designer)/pattern-bank',
                returnLabel: '← Volver a Banco CAD M02',
            },
        });
    };

    const handleJumpToCreation = (creationId?: string | null) => {
        if (!creationId) return;
        setInspectingExecution(null);
        if (onOpenCreation) {
            onOpenCreation(creationId);
            return;
        }
        router.push({
            pathname: '/(designer)/creations',
            params: {
                creation_id: creationId,
                returnTo: '/(designer)/pattern-bank',
                returnLabel: '← Volver a Banco CAD M02',
            },
        });
    };

    const handleJumpToCad = (exec?: PatternExecution | null) => {
        setInspectingExecution(null);
        if (!exec) {
            if (onOpenCad) {
                onOpenCad({});
                return;
            }
            router.push({
                pathname: '/(designer)/patterns',
                params: {
                    returnTo: '/(designer)/pattern-bank',
                    returnLabel: '← Volver a Banco CAD M02',
                },
            });
            return;
        }

        if (onOpenCad) {
            onOpenCad({
                clientId: exec.client_id ?? null,
                sessionId: exec.session_id ?? null,
                creationId: exec.creation_id ?? null,
                garmentType: exec.garment_type,
                executionId: exec.id,
            });
            return;
        }

        const workflow = exec.creation_id
            ? 'creation_pattern'
            : exec.client_id
                ? 'direct_pattern'
                : 'free_pattern';

        router.push({
            pathname: '/(designer)/patterns',
            params: {
                workflow,
                client_id: exec.client_id ?? '',
                session_id: exec.session_id ?? '',
                creation_id: exec.creation_id ?? '',
                garment_type: exec.garment_type,
                execution_id: exec.id,
                tab: 'cad',
                returnTo: '/(designer)/pattern-bank',
                returnLabel: '← Volver a Banco CAD M02',
            },
        });
    };

    const toggleLineageAccordion = (groupId: string) => {
        setExpandedLineageIds((prev) => ({
            ...prev,
            [groupId]: !prev[groupId],
        }));
    };

    // Calcular dimensiones de tarjetas según viewport
    const kpiTileWidthPercent = isDesktop ? '15.6%' : isTablet ? '31.8%' : '48.2%';
    const featuredCardWidthPercent = isDesktop
        ? '23.8%'
        : width >= 430
            ? '48.0%'
            : '100%';
    const featuredLimit = isMobile && width < 430 ? 3 : 4;

    // --------------------------------------------------------------------------
    // RENDER: ESTADO DE CARGA
    // --------------------------------------------------------------------------
    if (loading && rawExecutions.length === 0) {
        return (
            <View style={styles.loadingScreen}>
                <ActivityIndicator size="large" color="#A78350" />
                <Text style={styles.loadingTitle}>
                    Sincronizando Archivo Maestro CAD...
                </Text>
                <Text style={styles.loadingSub}>
                    Reconstruyendo linajes, versiones y snapshots paramétricos 1:1.
                </Text>
            </View>
        );
    }

    // --------------------------------------------------------------------------
    // RENDER PRINCIPAL
    // --------------------------------------------------------------------------
    return (
        <View style={styles.root}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={[
                    styles.scrollContent,
                    isMobile && styles.scrollContentMobile,
                ]}
                showsVerticalScrollIndicator={false}
            >
                {/* ==============================================================
                    1. CABECERA EDITORIAL OBSIDIAN (#171411) + CHAMPAGNE GOLD
                   ============================================================== */}
                <View style={[styles.heroCard, isMobile && styles.heroCardMobile]}>
                    {/* Barra de navegación y utilidades */}
                    <View style={styles.heroTopRow}>
                        <TouchableOpacity
                            style={styles.backBtn}
                            onPress={onBack}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.backBtnText}>{titleBack}</Text>
                        </TouchableOpacity>

                        <View
                            style={[
                                styles.heroTopActions,
                                width < 960 && styles.heroTopActionsStacked,
                            ]}
                        >
                            {/* Selector de Vista: Tarjetas vs Archivo Compacto */}
                            <View style={styles.viewSwitchPill}>
                                <TouchableOpacity
                                    style={[
                                        styles.viewSwitchOption,
                                        viewMode === 'cards' && styles.viewSwitchOptionActive,
                                    ]}
                                    onPress={() => setViewMode('cards')}
                                >
                                    <Text
                                        style={[
                                            styles.viewSwitchText,
                                            viewMode === 'cards' && styles.viewSwitchTextActive,
                                        ]}
                                    >
                                        ◫ Tarjetas
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        styles.viewSwitchOption,
                                        viewMode === 'compact' && styles.viewSwitchOptionActive,
                                    ]}
                                    onPress={() => setViewMode('compact')}
                                >
                                    <Text
                                        style={[
                                            styles.viewSwitchText,
                                            viewMode === 'compact' && styles.viewSwitchTextActive,
                                        ]}
                                    >
                                        ≣ Archivo
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {/* Toggle Ocultar Pruebas (solo si existen registros de prueba) */}
                            {testPatternsCount > 0 && (
                                <TouchableOpacity
                                    style={[
                                        styles.heroGhostBtn,
                                        hideTestPatterns && styles.heroGhostBtnActive,
                                    ]}
                                    onPress={() => setHideTestPatterns((prev) => !prev)}
                                >
                                    <Text
                                        style={[
                                            styles.heroGhostBtnText,
                                            hideTestPatterns && styles.heroGhostBtnTextActive,
                                        ]}
                                    >
                                        {hideTestPatterns
                                            ? `✦ Solo Reales (${testPatternsCount} pruebas ocultas)`
                                            : `🧪 Ocultar pruebas (${testPatternsCount})`}
                                    </Text>
                                </TouchableOpacity>
                            )}

                            {/* Toggle Arquitectura Ontológica */}
                            <TouchableOpacity
                                style={[
                                    styles.heroGhostBtn,
                                    showOntologyGuide && styles.heroGhostBtnActive,
                                ]}
                                onPress={() => setShowOntologyGuide((prev) => !prev)}
                            >
                                <Text
                                    style={[
                                        styles.heroGhostBtnText,
                                        showOntologyGuide && styles.heroGhostBtnTextActive,
                                    ]}
                                >
                                    {showOntologyGuide
                                        ? '▲ Ocultar Arquitectura'
                                        : '✦ Arquitectura CAD'}
                                </Text>
                            </TouchableOpacity>

                            {/* CTA Nuevo Patronaje */}
                            <TouchableOpacity
                                style={styles.newCadBtn}
                                onPress={() => handleJumpToCad(null)}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.newCadBtnText}>
                                    {isMobile
                                        ? '+ Nuevo Patrón CAD'
                                        : '+ Nuevo Patronaje en Mesa CAD'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Identidad Editorial del Módulo */}
                    <View style={styles.heroBody}>
                        <View style={styles.heroEyebrowRow}>
                            <Text style={styles.heroEyebrow}>
                                ATELIER DIGITAL · BY KATHERINE CARROLL · MÓDULO 02
                            </Text>
                            <View style={styles.heroLivePill}>
                                <View style={styles.heroLiveDot} />
                                <Text style={styles.heroLiveText}>
                                    MOTOR PARAMÉTRICO 1:1
                                </Text>
                            </View>
                        </View>

                        <Text style={[styles.heroTitle, isMobile && styles.heroTitleMobile]}>
                            Banco Global de Patrones CAD
                        </Text>
                        <Text style={styles.heroSubtitle}>
                            Archivo técnico y creativo del Atelier. Explora trazados de alta
                            costura, compara linajes de fitting en centímetros reales y abre
                            cada patrón directo en su Mesa CAD.
                        </Text>
                    </View>
                </View>

                {/* Banner de Error si aplica */}
                {errorMsg && (
                    <View style={styles.errorBanner}>
                        <Text style={styles.errorBannerText}>
                            ⚠ {errorMsg}
                        </Text>
                        <TouchableOpacity
                            style={styles.errorRetryBtn}
                            onPress={loadData}
                        >
                            <Text style={styles.errorRetryText}>Reintentar</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* ==============================================================
                    2. ARQUITECTURA ONTOLÓGICA (COLAPSABLE)
                   ============================================================== */}
                {showOntologyGuide && (
                    <View style={styles.ontologyCard}>
                        <View style={styles.ontologyHeaderRow}>
                            <View style={styles.ontologyBadge}>
                                <Text style={styles.ontologyBadgeText}>
                                    JERARQUÍA CANÓNICA CERTIFICADA
                                </Text>
                            </View>
                            <Text style={styles.ontologyTitle}>
                                Cómo organiza el Atelier cada Patrón CAD
                            </Text>
                        </View>

                        <View
                            style={[
                                styles.ontologyGrid,
                                isMobile && styles.ontologyGridMobile,
                            ]}
                        >
                            <View style={styles.ontologyCol}>
                                <Text style={styles.ontologyStep}>
                                    1. CREACIÓN & PATRÓN LÓGICO
                                </Text>
                                <Text style={styles.ontologyHeading}>
                                    Unidad Conceptual de Diseño
                                </Text>
                                <Text style={styles.ontologyCopy}>
                                    Representa una prenda vinculada a una Creación, a una
                                    Clienta (Patronaje Directo) o al Banco Libre. Mantiene una
                                    sola versión vigente activa.
                                </Text>
                            </View>

                            <View style={styles.ontologyCol}>
                                <Text style={styles.ontologyStep}>
                                    2. VERSIÓN / REVISIÓN
                                </Text>
                                <Text style={styles.ontologyHeading}>
                                    Evolución Inmutable del Fitting
                                </Text>
                                <Text style={styles.ontologyCopy}>
                                    Cada prueba de calce engendra una nueva versión (v1.0 →
                                    v1.1) sin alterar el snapshot anatómico original,
                                    permitiendo comparar deltas exactos en cm.
                                </Text>
                            </View>

                            <View style={styles.ontologyCol}>
                                <Text style={styles.ontologyStep}>
                                    3. EJECUCIONES TÉCNICAS
                                </Text>
                                <Text style={styles.ontologyHeading}>
                                    Trazados Geométricos 1:1
                                </Text>
                                <Text style={styles.ontologyCopy}>
                                    Corridas matemáticas registradas por el motor CAD con su
                                    despiece completo en milímetros, piquetes y tolerancias.
                                </Text>
                            </View>
                        </View>
                    </View>
                )}

                {/* ==============================================================
                    3. VITRINA DESTACADA DEL ARCHIVO (GRID RESPONSIVE SIN RECORTES)
                   ============================================================== */}
                {featuredPatterns.length > 0 && (
                    <View style={styles.sectionBlock}>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionEyebrow}>
                                ✦ PATRONES DESTACADOS DEL ARCHIVO
                            </Text>
                            <View style={styles.sectionHeaderRight}>
                                <Text style={styles.sectionCountText}>
                                    {visibleBasePatterns.length}{' '}
                                    {visibleBasePatterns.length === 1
                                        ? 'diseño de alta costura'
                                        : 'diseños de alta costura'}
                                </Text>
                                {visibleBasePatterns.length > featuredLimit && (
                                    <TouchableOpacity
                                        style={styles.featuredMoreBtn}
                                        onPress={() => setShowAllFeatured((prev) => !prev)}
                                    >
                                        <Text style={styles.featuredMoreBtnText}>
                                            {showAllFeatured
                                                ? 'Mostrar 4'
                                                : `Ver todos (${visibleBasePatterns.length})`}
                                        </Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>

                        <View style={styles.featuredGrid}>
                            {featuredPatterns.map((group) => {
                                const statusMeta = getStatusPillMeta(group.status);
                                const execLabel =
                                    group.totalExecutions === 1
                                        ? '1 ejecución'
                                        : `${group.totalExecutions} ejecuciones`;
                                const versionCountLabel =
                                    group.totalVersions === 1
                                        ? '1 versión'
                                        : `${group.totalVersions} versiones`;
                                return (
                                    <TouchableOpacity
                                        key={`feat_${group.id}`}
                                        style={[
                                            styles.featuredCard,
                                            { width: featuredCardWidthPercent },
                                            isMobile && styles.featuredCardMobile,
                                        ]}
                                        activeOpacity={0.9}
                                        onPress={() =>
                                            handleInspectExecution(group.activeExecution)
                                        }
                                    >
                                        <Image
                                            source={getPatternPhoto(
                                                group.garmentType,
                                                group.creationPhotoUrl
                                            )}
                                            style={styles.featuredImg}
                                            resizeMode="cover"
                                        />
                                        <View style={styles.featuredOverlay} />

                                        {/* Top Badges */}
                                        <View style={styles.featuredTopBadges}>
                                            <View
                                                style={[
                                                    styles.featuredStatusBadge,
                                                    {
                                                        backgroundColor: 'rgba(23,20,17,0.88)',
                                                        borderColor: statusMeta.border,
                                                    },
                                                ]}
                                            >
                                                <View
                                                    style={[
                                                        styles.dotSmall,
                                                        { backgroundColor: statusMeta.dot },
                                                    ]}
                                                />
                                                <Text
                                                    style={styles.featuredBadgeText}
                                                    numberOfLines={1}
                                                >
                                                    {group.activeExecution.version_label} ·{' '}
                                                    {isMobile
                                                        ? statusMeta.shortLabel
                                                        : statusMeta.label}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Bottom Info */}
                                        <View style={styles.featuredBottom}>
                                            <Text
                                                style={styles.featuredOriginTag}
                                                numberOfLines={1}
                                            >
                                                {group.badgeText}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.featuredTitle,
                                                    isMobile && styles.featuredTitleMobile,
                                                ]}
                                                numberOfLines={2}
                                            >
                                                {group.patternTitle}
                                            </Text>
                                            <Text
                                                style={styles.featuredClient}
                                                numberOfLines={1}
                                            >
                                                {group.clientName || 'Banco Experimental del Atelier'}
                                            </Text>
                                            <Text
                                                style={styles.featuredMeta}
                                                numberOfLines={1}
                                            >
                                                📐 {group.piecesCount} piezas · {versionCountLabel} ·{' '}
                                                {execLabel}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                )}

                {/* ==============================================================
                    4. 6 TARJETAS KPI INTERACTIVAS (CLICK -> FILTRA)
                   ============================================================== */}
                <View style={styles.kpiGrid}>
                    {/* KPI 1: Patrones CAD */}
                    <TouchableOpacity
                        style={[
                            styles.kpiCard,
                            { width: kpiTileWidthPercent },
                            originFilter === 'all' &&
                            statusFilter === 'all' &&
                            styles.kpiCardActive,
                        ]}
                        onPress={handleClearFilters}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.kpiValue}>{baseStats.logicalPatternsCount}</Text>
                        <Text style={styles.kpiLabel}>PATRONES CAD</Text>
                        <Text style={styles.kpiCaption} numberOfLines={2}>
                            Diseños lógicos únicos
                        </Text>
                    </TouchableOpacity>

                    {/* KPI 2: Ejecuciones Técnicas */}
                    <TouchableOpacity
                        style={[styles.kpiCard, { width: kpiTileWidthPercent }]}
                        onPress={() => {
                            setOriginFilter('all');
                            setStatusFilter('all');
                        }}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.kpiValue}>{baseStats.totalExecutionsCount}</Text>
                        <Text style={styles.kpiLabel}>EJECUCIONES</Text>
                        <Text style={styles.kpiCaption} numberOfLines={2}>
                            Corridas motor 1:1
                        </Text>
                    </TouchableOpacity>

                    {/* KPI 3: Aprobados */}
                    <TouchableOpacity
                        style={[
                            styles.kpiCard,
                            { width: kpiTileWidthPercent },
                            statusFilter === 'approved_by_designer' && styles.kpiCardActive,
                        ]}
                        onPress={() =>
                            setStatusFilter((prev) =>
                                prev === 'approved_by_designer'
                                    ? 'all'
                                    : 'approved_by_designer'
                            )
                        }
                        activeOpacity={0.85}
                    >
                        <Text style={[styles.kpiValue, { color: '#215B32' }]}>
                            {baseStats.approvedCount}
                        </Text>
                        <Text style={styles.kpiLabel}>APROBADOS</Text>
                        <Text style={styles.kpiCaption} numberOfLines={2}>
                            Validados vigentes
                        </Text>
                    </TouchableOpacity>

                    {/* KPI 4: En Fitting */}
                    <TouchableOpacity
                        style={[
                            styles.kpiCard,
                            { width: kpiTileWidthPercent },
                            statusFilter === 'pending_fitting' && styles.kpiCardActive,
                        ]}
                        onPress={() =>
                            setStatusFilter((prev) =>
                                prev === 'pending_fitting' ? 'all' : 'pending_fitting'
                            )
                        }
                        activeOpacity={0.85}
                    >
                        <Text style={[styles.kpiValue, { color: '#9D6D22' }]}>
                            {baseStats.fittingCount}
                        </Text>
                        <Text style={styles.kpiLabel}>EN FITTING</Text>
                        <Text style={styles.kpiCaption} numberOfLines={2}>
                            En prueba de calce
                        </Text>
                    </TouchableOpacity>

                    {/* KPI 5: Con Creación */}
                    <TouchableOpacity
                        style={[
                            styles.kpiCard,
                            { width: kpiTileWidthPercent },
                            originFilter === 'creation' && styles.kpiCardActive,
                        ]}
                        onPress={() =>
                            setOriginFilter((prev) =>
                                prev === 'creation' ? 'all' : 'creation'
                            )
                        }
                        activeOpacity={0.85}
                    >
                        <Text style={[styles.kpiValue, { color: '#1F4B73' }]}>
                            {baseStats.withCreationCount}
                        </Text>
                        <Text style={styles.kpiLabel}>CON CREACIÓN</Text>
                        <Text style={styles.kpiCaption} numberOfLines={2}>
                            Encargos vinculados
                        </Text>
                    </TouchableOpacity>

                    {/* KPI 6: Patrón Libre */}
                    <TouchableOpacity
                        style={[
                            styles.kpiCard,
                            { width: kpiTileWidthPercent },
                            originFilter === 'free' && styles.kpiCardActive,
                        ]}
                        onPress={() =>
                            setOriginFilter((prev) => (prev === 'free' ? 'all' : 'free'))
                        }
                        activeOpacity={0.85}
                    >
                        <Text style={[styles.kpiValue, { color: '#693B7D' }]}>
                            {baseStats.freeCount}
                        </Text>
                        <Text style={styles.kpiLabel}>PATRÓN LIBRE</Text>
                        <Text style={styles.kpiCaption} numberOfLines={2}>
                            Laboratorio sin clienta
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* ==============================================================
                    5. CONSOLA MODERNA DE BÚSQUEDA Y FILTROS (FLEXWRAP RESPONSIVE)
                   ============================================================== */}
                <View style={styles.filterConsoleCard}>
                    <View
                        style={[
                            styles.searchAndSortRow,
                            isMobile && styles.searchAndSortRowMobile,
                        ]}
                    >
                        <View style={[styles.searchBox, isMobile && styles.searchBoxMobile]}>
                            <Text style={styles.searchIcon}>🔍</Text>
                            <TextInput
                                style={styles.searchInput}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                placeholder="Buscar patrón, prenda, clienta o creación..."
                                placeholderTextColor="#8B7E6F"
                            />
                            {searchQuery.length > 0 && (
                                <TouchableOpacity
                                    style={styles.clearSearchBtn}
                                    onPress={() => setSearchQuery('')}
                                >
                                    <Text style={styles.clearSearchText}>✕</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        <View style={styles.sortAndToggleRow}>
                            <TouchableOpacity
                                style={[
                                    styles.sortPill,
                                    sortOrder === 'newest' && styles.sortPillActive,
                                ]}
                                onPress={() => setSortOrder('newest')}
                            >
                                <Text
                                    style={[
                                        styles.sortPillText,
                                        sortOrder === 'newest' && styles.sortPillTextActive,
                                    ]}
                                >
                                    ↓ Recientes
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[
                                    styles.sortPill,
                                    sortOrder === 'oldest' && styles.sortPillActive,
                                ]}
                                onPress={() => setSortOrder('oldest')}
                            >
                                <Text
                                    style={[
                                        styles.sortPillText,
                                        sortOrder === 'oldest' && styles.sortPillTextActive,
                                    ]}
                                >
                                    ↑ Antiguos
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[
                                    styles.filterDrawerBtn,
                                    (showFiltersPanel || activeFiltersCount > 0) &&
                                    styles.filterDrawerBtnActive,
                                ]}
                                onPress={() => setShowFiltersPanel((prev) => !prev)}
                            >
                                <Text
                                    style={[
                                        styles.filterDrawerBtnText,
                                        (showFiltersPanel || activeFiltersCount > 0) &&
                                        styles.filterDrawerBtnTextActive,
                                    ]}
                                >
                                    ⚙ Filtros
                                    {activeFiltersCount > 0
                                        ? ` (${activeFiltersCount})`
                                        : ''}
                                    {showFiltersPanel ? ' ▲' : ' ▼'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Chips de Filtros en flexWrap (nunca se recortan horizontalmente) */}
                    {showFiltersPanel && (
                        <View style={styles.filtersExpandedArea}>
                            {/* Origen */}
                            <View style={styles.filterGroup}>
                                <Text style={styles.filterGroupLabel}>
                                    ORIGEN DEL PATRÓN
                                </Text>
                                <View style={styles.chipsWrap}>
                                    {[
                                        {
                                            key: 'all' as OriginFilter,
                                            label: `Todos (${visibleBasePatterns.length})`,
                                        },
                                        {
                                            key: 'creation' as OriginFilter,
                                            label: `💎 Con Creación (${baseStats.withCreationCount})`,
                                        },
                                        {
                                            key: 'direct' as OriginFilter,
                                            label: `✂ Patronaje Directo (${baseStats.directCount})`,
                                        },
                                        {
                                            key: 'free' as OriginFilter,
                                            label: `🧪 Patrón Libre (${baseStats.freeCount})`,
                                        },
                                        {
                                            key: 'derived' as OriginFilter,
                                            label: `📐 Derivado de Fitting (${derivedCount})`,
                                        },
                                    ].map((opt) => {
                                        const active = originFilter === opt.key;
                                        return (
                                            <TouchableOpacity
                                                key={opt.key}
                                                style={[
                                                    styles.chipBtn,
                                                    active && styles.chipBtnDarkActive,
                                                ]}
                                                onPress={() => setOriginFilter(opt.key)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        active && styles.chipTextActive,
                                                    ]}
                                                >
                                                    {opt.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>

                            {/* Estado */}
                            <View style={styles.filterGroup}>
                                <Text style={styles.filterGroupLabel}>ESTADO VIGENTE</Text>
                                <View style={styles.chipsWrap}>
                                    {[
                                        { key: 'all' as StatusFilter, label: 'Todos los Estados' },
                                        {
                                            key: 'approved_by_designer' as StatusFilter,
                                            label: '✓ Aprobados / Vigentes',
                                        },
                                        {
                                            key: 'pending_fitting' as StatusFilter,
                                            label: '⏳ En Fitting / Revisión',
                                        },
                                        {
                                            key: 'draft' as StatusFilter,
                                            label: '✎ Borrador / Generado',
                                        },
                                    ].map((opt) => {
                                        const active = statusFilter === opt.key;
                                        return (
                                            <TouchableOpacity
                                                key={opt.key}
                                                style={[
                                                    styles.chipBtn,
                                                    active && styles.chipBtnDarkActive,
                                                ]}
                                                onPress={() => setStatusFilter(opt.key)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        active && styles.chipTextActive,
                                                    ]}
                                                >
                                                    {opt.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>

                            {/* Clientas */}
                            {distinctClients.length > 0 && (
                                <View style={styles.filterGroup}>
                                    <Text style={styles.filterGroupLabel}>CLIENTA</Text>
                                    <View style={styles.chipsWrap}>
                                        <TouchableOpacity
                                            style={[
                                                styles.chipBtn,
                                                clientFilter === 'all' && styles.chipBtnGoldActive,
                                            ]}
                                            onPress={() => setClientFilter('all')}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    clientFilter === 'all' &&
                                                    styles.chipTextActive,
                                                ]}
                                            >
                                                Todas las Clientas
                                            </Text>
                                        </TouchableOpacity>

                                        {distinctClients.map((c) => {
                                            const active = clientFilter === c.id;
                                            return (
                                                <TouchableOpacity
                                                    key={c.id}
                                                    style={[
                                                        styles.chipBtn,
                                                        active && styles.chipBtnGoldActive,
                                                    ]}
                                                    onPress={() => setClientFilter(c.id)}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.chipText,
                                                            active && styles.chipTextActive,
                                                        ]}
                                                    >
                                                        👤 {c.name}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>
                            )}

                            {/* Tipo de Prenda (solo las existentes + toggle para las 21) */}
                            <View style={styles.filterGroup}>
                                <View style={styles.filterLabelWithAction}>
                                    <Text style={styles.filterGroupLabel}>TIPO DE PRENDA</Text>
                                    <TouchableOpacity
                                        onPress={() =>
                                            setShowAllCatalogGarments((prev) => !prev)
                                        }
                                    >
                                        <Text style={styles.filterInlineLink}>
                                            {showAllCatalogGarments
                                                ? 'Mostrar solo activas en archivo'
                                                : `Ver catálogo completo (${ALL_GARMENT_TYPES.length})`}
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                <View style={styles.chipsWrap}>
                                    <TouchableOpacity
                                        style={[
                                            styles.chipBtn,
                                            garmentFilter === 'all' && styles.chipBtnGoldActive,
                                        ]}
                                        onPress={() => setGarmentFilter('all')}
                                    >
                                        <Text
                                            style={[
                                                styles.chipText,
                                                garmentFilter === 'all' &&
                                                styles.chipTextActive,
                                            ]}
                                        >
                                            Todas las Prendas
                                        </Text>
                                    </TouchableOpacity>

                                    {garmentChipsToDisplay.map((gType) => {
                                        const active = garmentFilter === gType;
                                        return (
                                            <TouchableOpacity
                                                key={gType}
                                                style={[
                                                    styles.chipBtn,
                                                    active && styles.chipBtnGoldActive,
                                                ]}
                                                onPress={() => setGarmentFilter(gType)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        active && styles.chipTextActive,
                                                    ]}
                                                >
                                                    {resolveCanonicalGarmentTitle(gType)}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>
                        </View>
                    )}

                    {/* Barra resumen de resultados */}
                    <View style={styles.resultsBar}>
                        <Text style={styles.resultsBarText}>
                            Mostrando{' '}
                            <Text style={styles.resultsBarStrong}>
                                {filteredPatterns.length}
                            </Text>{' '}
                            de {visibleBasePatterns.length} patrones CAD lógicos
                        </Text>

                        {activeFiltersCount > 0 && (
                            <TouchableOpacity
                                style={styles.clearFiltersBtn}
                                onPress={handleClearFilters}
                            >
                                <Text style={styles.clearFiltersBtnText}>
                                    Limpiar filtros ✕
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* ==============================================================
                    6. LISTADO PRINCIPAL (TARJETAS VISUALES o ARCHIVO COMPACTO)
                   ============================================================== */}
                {filteredPatterns.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyEmoji}>📐</Text>
                        <Text style={styles.emptyTitle}>
                            No hay patrones con estos filtros
                        </Text>
                        <Text style={styles.emptySub}>
                            Ajusta los criterios de búsqueda o inicia un nuevo trazado
                            paramétrico en la Mesa CAD.
                        </Text>
                        <View style={styles.emptyActions}>
                            {activeFiltersCount > 0 && (
                                <TouchableOpacity
                                    style={styles.emptySecondaryBtn}
                                    onPress={handleClearFilters}
                                >
                                    <Text style={styles.emptySecondaryText}>
                                        Mostrar todos los patrones
                                    </Text>
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity
                                style={styles.emptyPrimaryBtn}
                                onPress={() => handleJumpToCad(null)}
                            >
                                <Text style={styles.emptyPrimaryText}>
                                    + Ir a Mesa CAD
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : viewMode === 'cards' ? (
                    /* ----------------- VISTA 1: TARJETAS VISUALES ----------------- */
                    <View
                        style={[
                            styles.cardsGrid,
                            isTwoColGrid && styles.cardsGridTwoCols,
                        ]}
                    >
                        {filteredPatterns.map((group) => {
                            const statusMeta = getStatusPillMeta(group.status);
                            const exec = group.activeExecution;
                            const isLineageOpen = Boolean(expandedLineageIds[group.id]);
                            const snapshotEntries = Object.entries(
                                exec.measurement_snapshot || {}
                            ).slice(0, 4);

                            const execWord =
                                group.totalExecutions === 1
                                    ? 'ejecución técnica'
                                    : 'ejecuciones técnicas';
                            const verWord =
                                group.totalVersions === 1 ? 'versión' : 'versiones';

                            return (
                                <View
                                    key={group.id}
                                    style={[
                                        styles.patternCard,
                                        isTwoColGrid && styles.patternCardHalf,
                                    ]}
                                >
                                    {/* Banner Visual Editorial */}
                                    <TouchableOpacity
                                        style={styles.cardBannerWrap}
                                        activeOpacity={0.92}
                                        onPress={() => handleInspectExecution(exec)}
                                    >
                                        <Image
                                            source={getPatternPhoto(
                                                group.garmentType,
                                                group.creationPhotoUrl
                                            )}
                                            style={styles.cardBannerImg}
                                            resizeMode="cover"
                                        />
                                        <View style={styles.cardBannerScrim} />

                                        {/* Badges Superiores */}
                                        <View style={styles.cardBannerTopRow}>
                                            <View
                                                style={[
                                                    styles.originPill,
                                                    {
                                                        backgroundColor:
                                                            'rgba(248, 242, 233, 0.94)',
                                                        borderColor: group.badgeColor,
                                                    },
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.originPillText,
                                                        { color: group.badgeColor },
                                                    ]}
                                                >
                                                    {group.badgeText}
                                                </Text>
                                            </View>

                                            <View
                                                style={[
                                                    styles.statusPill,
                                                    {
                                                        backgroundColor: statusMeta.bg,
                                                        borderColor: statusMeta.border,
                                                    },
                                                ]}
                                            >
                                                <View
                                                    style={[
                                                        styles.dotSmall,
                                                        { backgroundColor: statusMeta.dot },
                                                    ]}
                                                />
                                                <Text
                                                    style={[
                                                        styles.statusPillText,
                                                        { color: statusMeta.text },
                                                    ]}
                                                >
                                                    {statusMeta.label}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Pie del Banner */}
                                        <View style={styles.cardBannerBottomRow}>
                                            <View style={styles.piecesOverlayTag}>
                                                <Text style={styles.piecesOverlayText}>
                                                    📐 {group.piecesCount} PIEZAS CAD
                                                </Text>
                                            </View>
                                            <Text style={styles.scaleOverlayText}>
                                                ESCALA 1:1 · ALTA COSTURA
                                            </Text>
                                        </View>
                                    </TouchableOpacity>

                                    {/* Cuerpo de la Tarjeta */}
                                    <View style={styles.cardBody}>
                                        <Text style={styles.cardTitle}>
                                            {group.patternTitle}
                                        </Text>

                                        {/* Vínculos Directos: Clienta y Creación */}
                                        <View style={styles.relationsBox}>
                                            <View style={styles.relationRow}>
                                                <Text style={styles.relationLabel}>
                                                    CLIENTA:
                                                </Text>
                                                {group.clientId && group.clientName ? (
                                                    <TouchableOpacity
                                                        style={styles.clientJumpChip}
                                                        onPress={() =>
                                                            handleJumpToClient(group.clientId)
                                                        }
                                                    >
                                                        <View style={styles.clientInitialDot}>
                                                            <Text style={styles.clientInitialText}>
                                                                {group.clientName
                                                                    .charAt(0)
                                                                    .toUpperCase()}
                                                            </Text>
                                                        </View>
                                                        <Text
                                                            style={styles.clientJumpText}
                                                            numberOfLines={1}
                                                        >
                                                            {group.clientName} →
                                                        </Text>
                                                    </TouchableOpacity>
                                                ) : (
                                                    <Text style={styles.relationMuted}>
                                                        Sin clienta (Banco Experimental del Atelier)
                                                    </Text>
                                                )}
                                            </View>

                                            <View style={styles.relationRow}>
                                                <Text style={styles.relationLabel}>
                                                    CREACIÓN:
                                                </Text>
                                                {group.creationId && group.creationName ? (
                                                    <TouchableOpacity
                                                        style={styles.creationJumpChip}
                                                        onPress={() =>
                                                            handleJumpToCreation(
                                                                group.creationId
                                                            )
                                                        }
                                                    >
                                                        <Text
                                                            style={styles.creationJumpText}
                                                            numberOfLines={1}
                                                        >
                                                            💎 {group.creationName} →
                                                        </Text>
                                                    </TouchableOpacity>
                                                ) : (
                                                    <Text style={styles.relationMuted}>
                                                        {group.isDirect
                                                            ? 'Patronaje Directo (Sin Creación)'
                                                            : 'Sin creación (Patrón Libre Flujo D)'}
                                                    </Text>
                                                )}
                                            </View>
                                        </View>

                                        {/* Banda de Versión Vigente */}
                                        <View style={styles.versionBanner}>
                                            <View>
                                                <Text style={styles.versionEyebrow}>
                                                    VERSIÓN VIGENTE
                                                </Text>
                                                <Text style={styles.versionValue}>
                                                    {exec.version_label} · {statusMeta.label}
                                                </Text>
                                            </View>
                                            <View style={styles.versionDateCol}>
                                                <Text style={styles.versionEyebrow}>
                                                    ÚLTIMA REVISIÓN
                                                </Text>
                                                <Text style={styles.versionDate}>
                                                    {formatShortDate(group.updatedAt)}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Métricas CAD */}
                                        <View style={styles.metricsStrip}>
                                            <View style={styles.metricCell}>
                                                <Text style={styles.metricNumber}>
                                                    {group.totalExecutions}
                                                </Text>
                                                <Text style={styles.metricName}>
                                                    {execWord}
                                                </Text>
                                            </View>
                                            <View style={styles.metricDivider} />
                                            <View style={styles.metricCell}>
                                                <Text style={styles.metricNumber}>
                                                    {group.totalVersions}
                                                </Text>
                                                <Text style={styles.metricName}>
                                                    {verWord}
                                                </Text>
                                            </View>
                                            <View style={styles.metricDivider} />
                                            <View style={styles.metricCell}>
                                                <Text style={styles.metricNumber}>
                                                    {group.piecesCount}
                                                </Text>
                                                <Text style={styles.metricName}>
                                                    piezas CAD
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Acordeón Linaje Inline */}
                                        <TouchableOpacity
                                            style={styles.lineageToggleRow}
                                            onPress={() => toggleLineageAccordion(group.id)}
                                        >
                                            <Text style={styles.lineageToggleText}>
                                                {isLineageOpen ? '▼' : '▶'} Ver Linaje e
                                                Historial ({group.totalVersions}{' '}
                                                {verWord} · {group.totalExecutions}{' '}
                                                {execWord})
                                            </Text>
                                        </TouchableOpacity>

                                        {isLineageOpen && (
                                            <View style={styles.lineageDropdown}>
                                                {group.versionNodes.map((node, idx) => (
                                                    <TouchableOpacity
                                                        key={`${group.id}_node_${idx}`}
                                                        style={[
                                                            styles.lineageNodeRow,
                                                            node.isCurrent &&
                                                            styles.lineageNodeRowCurrent,
                                                        ]}
                                                        onPress={() =>
                                                            handleInspectExecution(
                                                                node.execution
                                                            )
                                                        }
                                                    >
                                                        <View style={styles.lineageNodeLeft}>
                                                            <Text
                                                                style={
                                                                    styles.lineageNodeVersion
                                                                }
                                                            >
                                                                {node.versionLabel}
                                                                {node.isCurrent
                                                                    ? ' · Vigente'
                                                                    : ''}
                                                            </Text>
                                                            <Text style={styles.lineageNodeMeta}>
                                                                {formatShortDate(node.date)} ·{' '}
                                                                {node.description}
                                                            </Text>
                                                        </View>
                                                        <Text style={styles.lineageNodeInspect}>
                                                            Inspeccionar →
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        )}

                                        {/* Medidas Base (en cm reales + nombres humanos) */}
                                        {snapshotEntries.length > 0 && (
                                            <View style={styles.snapshotPreviewBox}>
                                                <Text style={styles.snapshotPreviewTitle}>
                                                    MEDIDAS BASE DEL PATRÓN VIGENTE (CM REALES)
                                                </Text>
                                                <View style={styles.snapshotPreviewPills}>
                                                    {snapshotEntries.map(([mKey, mVal]) => (
                                                        <View
                                                            key={mKey}
                                                            style={styles.snapshotPreviewChip}
                                                        >
                                                            <Text
                                                                style={
                                                                    styles.snapshotPreviewLabel
                                                                }
                                                            >
                                                                {resolveMeasurementDisplayName(
                                                                    mKey
                                                                )}
                                                                :{' '}
                                                            </Text>
                                                            <Text
                                                                style={
                                                                    styles.snapshotPreviewVal
                                                                }
                                                            >
                                                                {formatSnapshotMeasurementCm(
                                                                    mVal
                                                                )}
                                                            </Text>
                                                        </View>
                                                    ))}
                                                </View>
                                            </View>
                                        )}

                                        {/* Acciones del Pie */}
                                        <View style={styles.cardFooter}>
                                            <TouchableOpacity
                                                style={styles.cardSecondaryBtn}
                                                onPress={() => handleInspectExecution(exec)}
                                            >
                                                <Text style={styles.cardSecondaryBtnText}>
                                                    🔍 Ficha Técnica & Linaje
                                                </Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={styles.cardPrimaryBtn}
                                                onPress={() => handleJumpToCad(exec)}
                                            >
                                                <Text style={styles.cardPrimaryBtnText}>
                                                    Abrir patrón en Mesa CAD →
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                ) : (
                    /* ----------------- VISTA 2: ARCHIVO COMPACTO (PLM) ----------------- */
                    <View style={styles.compactList}>
                        {filteredPatterns.map((group) => {
                            const exec = group.activeExecution;
                            const badge = getCompactStatusBadge(group.status);
                            return (
                                <View key={`cmp_${group.id}`} style={styles.compactRowCard}>
                                    <TouchableOpacity
                                        style={styles.compactMainClickable}
                                        activeOpacity={0.88}
                                        onPress={() => handleInspectExecution(exec)}
                                    >
                                        <Image
                                            source={getPatternPhoto(
                                                group.garmentType,
                                                group.creationPhotoUrl
                                            )}
                                            style={styles.compactThumb}
                                            resizeMode="cover"
                                        />

                                        <View style={styles.compactInfo}>
                                            <View style={styles.compactTitleRow}>
                                                <Text
                                                    style={styles.compactTitle}
                                                    numberOfLines={1}
                                                >
                                                    {group.patternTitle}
                                                </Text>
                                                <View
                                                    style={[
                                                        styles.compactStatusBadge,
                                                        {
                                                            backgroundColor: badge.bg,
                                                            borderColor: badge.border,
                                                        },
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.compactStatusText,
                                                            { color: badge.text },
                                                        ]}
                                                    >
                                                        {exec.version_label} · {badge.label}
                                                    </Text>
                                                </View>
                                            </View>

                                            <Text style={styles.compactMetaLine} numberOfLines={2}>
                                                {group.badgeText}
                                                {' · '}
                                                {group.clientName || 'Banco Experimental'}
                                                {group.creationName
                                                    ? ` · 💎 ${group.creationName}`
                                                    : ''}
                                            </Text>

                                            <Text style={styles.compactStatsLine}>
                                                📐 {group.piecesCount} piezas · {group.totalVersions}{' '}
                                                {group.totalVersions === 1
                                                    ? 'versión'
                                                    : 'versiones'}{' '}
                                                · {group.totalExecutions}{' '}
                                                {group.totalExecutions === 1
                                                    ? 'ejecución'
                                                    : 'ejecuciones'}{' '}
                                                · Act. {formatShortDate(group.updatedAt)}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>

                                    <View style={styles.compactActions}>
                                        {group.clientId && (
                                            <TouchableOpacity
                                                style={styles.compactActionGhost}
                                                onPress={() =>
                                                    handleJumpToClient(group.clientId)
                                                }
                                            >
                                                <Text style={styles.compactActionGhostText}>
                                                    👤 Clienta
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                        {group.creationId && (
                                            <TouchableOpacity
                                                style={styles.compactActionGhost}
                                                onPress={() =>
                                                    handleJumpToCreation(group.creationId)
                                                }
                                            >
                                                <Text style={styles.compactActionGhostText}>
                                                    💎 Creación
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                        <TouchableOpacity
                                            style={styles.compactActionGhost}
                                            onPress={() => handleInspectExecution(exec)}
                                        >
                                            <Text style={styles.compactActionGhostText}>
                                                🔍 Ficha
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.compactActionPrimary}
                                            onPress={() => handleJumpToCad(exec)}
                                        >
                                            <Text style={styles.compactActionPrimaryText}>
                                                Mesa CAD →
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                )}
            </ScrollView>

            {/* ==============================================================
                MODAL MODERNO DE 4 PESTAÑAS (FICHA, LINAJE + DIFF, PIEZAS, MEDIDAS)
               ============================================================== */}
            <PatternBankInspectorModal
                execution={inspectingExecution}
                allExecutions={rawExecutions}
                adjustments={inspectingAdjustments}
                loadingAdjustments={loadingAdjustments}
                photoSource={
                    inspectingExecution
                        ? getPatternPhoto(
                            inspectingExecution.garment_type,
                            allGroupedPatterns.find((g) =>
                                g.executions.some((e) => e.id === inspectingExecution.id)
                            )?.creationPhotoUrl
                        )
                        : null
                }
                onSelectExecution={(nextExec) => handleInspectExecution(nextExec)}
                onClose={() => setInspectingExecution(null)}
                onOpenCad={(exec) => handleJumpToCad(exec)}
                onOpenClientDossier={(clientId) => handleJumpToClient(clientId)}
                onOpenCreation={(creationId) => handleJumpToCreation(creationId)}
            />
        </View>
    );
}

// ------------------------------------------------------------------------------
// ESTILOS EDITORIALES BY KATHERINE CARROLL (OBSIDIAN + CHAMPAGNE + IVORY)
// ------------------------------------------------------------------------------
const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#F8F2E9',
        ...(Platform.OS === 'web' ? ({ overflowX: 'hidden' } as any) : {}),
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 60,
        maxWidth: 1380,
        width: '100%',
        alignSelf: 'center',
        gap: 18,
    },
    scrollContentMobile: {
        padding: 12,
        paddingBottom: 48,
        gap: 14,
    },

    // Loading
    loadingScreen: {
        flex: 1,
        backgroundColor: '#F8F2E9',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        gap: 10,
    },
    loadingTitle: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: '#171411',
        marginTop: 8,
    },
    loadingSub: {
        fontSize: 13,
        color: '#6E6254',
        textAlign: 'center',
    },

    // 1. Hero Obsidian
    heroCard: {
        width: '100%',
        overflow: 'hidden',
        backgroundColor: '#171411',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.35)',
        padding: 20,
        gap: 16,
        ...(Platform.OS === 'web'
            ? { boxShadow: '0 14px 34px rgba(23, 20, 17, 0.22)' }
            : {}),
    },
    heroCardMobile: {
        padding: 14,
        borderRadius: 12,
        gap: 12,
    },
    heroTopRow: {
        width: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    backBtn: {
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.32)',
        maxWidth: '100%',
    },
    backBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F5EFE6',
    },
    heroTopActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        maxWidth: '100%',
        flexShrink: 1,
    },
    heroTopActionsStacked: {
        width: '100%',
    },
    viewSwitchPill: {
        flexDirection: 'row',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderRadius: 8,
        padding: 3,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.24)',
    },
    viewSwitchOption: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
    },
    viewSwitchOptionActive: {
        backgroundColor: '#C8A870',
    },
    viewSwitchText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#D5C7B2',
    },
    viewSwitchTextActive: {
        color: '#171411',
    },
    heroGhostBtn: {
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.28)',
    },
    heroGhostBtnActive: {
        backgroundColor: 'rgba(200, 168, 112, 0.22)',
        borderColor: '#C8A870',
    },
    heroGhostBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#E5D8C5',
    },
    heroGhostBtnTextActive: {
        color: '#F7DFB2',
    },
    newCadBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#C8A870',
    },
    newCadBtnText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#171411',
    },
    heroBody: {
        gap: 6,
    },
    heroEyebrowRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    heroEyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.5,
        color: '#C8A870',
    },
    heroLivePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 20,
        backgroundColor: 'rgba(200, 168, 112, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.35)',
    },
    heroLiveDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#6EE794',
    },
    heroLiveText: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#EAD6B2',
    },
    heroTitle: {
        fontFamily: typography.serif,
        fontSize: 30,
        color: '#FBF8F3',
        lineHeight: 36,
    },
    heroTitleMobile: {
        fontSize: 24,
        lineHeight: 30,
    },
    heroSubtitle: {
        fontSize: 13,
        color: '#C9BCAE',
        lineHeight: 19,
        maxWidth: 820,
    },

    // Error Banner
    errorBanner: {
        backgroundColor: '#FDF0F1',
        borderWidth: 1,
        borderColor: '#EFC2C6',
        borderRadius: 10,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    errorBannerText: {
        flex: 1,
        fontSize: 12,
        fontWeight: '600',
        color: '#9C1C28',
    },
    errorRetryBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
        backgroundColor: '#9C1C28',
    },
    errorRetryText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#FFFFFF',
    },

    // 2. Ontology Card
    ontologyCard: {
        backgroundColor: '#FFFDF9',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#DECBA8',
        padding: 16,
        gap: 12,
    },
    ontologyHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    ontologyBadge: {
        backgroundColor: '#171411',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
    },
    ontologyBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#C8A870',
    },
    ontologyTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        color: '#171411',
    },
    ontologyGrid: {
        flexDirection: 'row',
        gap: 14,
    },
    ontologyGridMobile: {
        flexDirection: 'column',
    },
    ontologyCol: {
        flex: 1,
        backgroundColor: '#FBF7F0',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: '#EAE0D0',
        gap: 4,
    },
    ontologyStep: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#9D763D',
    },
    ontologyHeading: {
        fontSize: 13,
        fontWeight: '800',
        color: '#171411',
    },
    ontologyCopy: {
        fontSize: 11,
        color: '#5B4E41',
        lineHeight: 16,
    },

    // 3. Featured Responsive Showcase
    sectionBlock: {
        gap: 10,
        width: '100%',
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    sectionHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    sectionEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#8D6A35',
    },
    sectionCountText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6E6254',
    },
    featuredMoreBtn: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: '#F3EBDD',
        borderWidth: 1,
        borderColor: '#D6C4A7',
    },
    featuredMoreBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#5C4320',
    },
    featuredGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-start',
        gap: 10,
        width: '100%',
    },
    featuredCard: {
        height: 174,
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#D5C4A7',
        position: 'relative',
        backgroundColor: '#171411',
    },
    featuredCardMobile: {
        height: 162,
    },
    featuredImg: {
        width: '100%',
        height: '100%',
    },
    featuredOverlay: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(18, 15, 12, 0.48)',
    },
    featuredTopBadges: {
        position: 'absolute',
        top: 10,
        left: 10,
        right: 10,
        flexDirection: 'row',
    },
    featuredStatusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
        maxWidth: '100%',
        flexShrink: 1,
    },
    dotSmall: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    featuredBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.6,
        color: '#F7EFE2',
        flexShrink: 1,
    },
    featuredBottom: {
        position: 'absolute',
        left: 12,
        right: 12,
        bottom: 11,
        gap: 2,
    },
    featuredOriginTag: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#E5C68D',
    },
    featuredTitle: {
        fontFamily: typography.serif,
        fontSize: 15,
        lineHeight: 19,
        color: '#FFFFFF',
    },
    featuredTitleMobile: {
        fontSize: 14,
        lineHeight: 18,
    },
    featuredClient: {
        fontSize: 11,
        fontWeight: '600',
        color: '#EADFD0',
    },
    featuredMeta: {
        fontSize: 10,
        color: '#D5C6B2',
        marginTop: 2,
    },

    // 4. KPI Grid
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 10,
    },
    kpiCard: {
        backgroundColor: '#FFFDF9',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E3D7C3',
        padding: 13,
        gap: 3,
        minHeight: 96,
        justifyContent: 'space-between',
    },
    kpiCardActive: {
        borderColor: '#A78350',
        borderWidth: 2,
        backgroundColor: '#FBF5EA',
    },
    kpiValue: {
        fontFamily: typography.serif,
        fontSize: 26,
        color: '#171411',
    },
    kpiLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#6E6254',
    },
    kpiCaption: {
        fontSize: 10,
        color: '#8D7E6B',
    },

    // 5. Filter Console
    filterConsoleCard: {
        backgroundColor: '#FFFDF9',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E0D4BF',
        padding: 14,
        gap: 12,
    },
    searchAndSortRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap',
    },
    searchAndSortRowMobile: {
        flexDirection: 'column',
        alignItems: 'stretch',
    },
    searchBox: {
        flex: 1,
        minWidth: 200,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8F3EB',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#DDD0BC',
        paddingHorizontal: 11,
        height: 40,
        gap: 8,
    },
    searchBoxMobile: {
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto',
        width: '100%',
        minWidth: 0,
    },
    searchIcon: {
        fontSize: 14,
    },
    searchInput: {
        flex: 1,
        fontSize: 13,
        color: '#171411',
        paddingVertical: 6,
        ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
    },
    clearSearchBtn: {
        padding: 4,
    },
    clearSearchText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#7A6D5E',
    },
    sortAndToggleRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
    },
    sortPill: {
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#F4EFE6',
        borderWidth: 1,
        borderColor: '#DED2BF',
    },
    sortPillActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    sortPillText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#4B4035',
    },
    sortPillTextActive: {
        color: '#F8F2E9',
    },
    filterDrawerBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#FBF5EA',
        borderWidth: 1,
        borderColor: '#C8A870',
    },
    filterDrawerBtnActive: {
        backgroundColor: '#A78350',
        borderColor: '#8D6A35',
    },
    filterDrawerBtnText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#6E5125',
    },
    filterDrawerBtnTextActive: {
        color: '#FFFFFF',
    },
    filtersExpandedArea: {
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#ECE2D2',
        gap: 12,
    },
    filterGroup: {
        gap: 6,
    },
    filterLabelWithAction: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    filterGroupLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#7A6B5A',
    },
    filterInlineLink: {
        fontSize: 11,
        fontWeight: '700',
        color: '#8D6A35',
        textDecorationLine: 'underline',
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    chipBtn: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#FBF8F3',
        borderWidth: 1,
        borderColor: '#DED2BF',
    },
    chipBtnDarkActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    chipBtnGoldActive: {
        backgroundColor: '#A78350',
        borderColor: '#8D6A35',
    },
    chipText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#3F352B',
    },
    chipTextActive: {
        color: '#FFFFFF',
    },
    resultsBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F0E7D9',
        gap: 8,
    },
    resultsBarText: {
        fontSize: 12,
        color: '#6E6254',
    },
    resultsBarStrong: {
        fontWeight: '800',
        color: '#171411',
    },
    clearFiltersBtn: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
        backgroundColor: '#F2E7D8',
    },
    clearFiltersBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#5C4320',
    },

    // Empty State
    emptyCard: {
        backgroundColor: '#FFFDF9',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E0D4BF',
        padding: 36,
        alignItems: 'center',
        gap: 10,
    },
    emptyEmoji: {
        fontSize: 34,
    },
    emptyTitle: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: '#171411',
        textAlign: 'center',
    },
    emptySub: {
        fontSize: 13,
        color: '#6E6254',
        textAlign: 'center',
        maxWidth: 460,
    },
    emptyActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    emptySecondaryBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#C8A870',
        backgroundColor: '#FBF5EA',
    },
    emptySecondaryText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#6E5125',
    },
    emptyPrimaryBtn: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 8,
        backgroundColor: '#171411',
    },
    emptyPrimaryText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
    },

    // 6A. Cards Grid
    cardsGrid: {
        gap: 16,
    },
    cardsGridTwoCols: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    patternCard: {
        width: '100%',
        backgroundColor: '#FFFDF9',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#DDD0BC',
        overflow: 'hidden',
        ...(Platform.OS === 'web'
            ? { boxShadow: '0 8px 22px rgba(23, 20, 17, 0.06)' }
            : {}),
    },
    patternCardHalf: {
        width: '49%',
    },
    cardBannerWrap: {
        height: 164,
        position: 'relative',
        backgroundColor: '#171411',
    },
    cardBannerImg: {
        width: '100%',
        height: '100%',
    },
    cardBannerScrim: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(20, 16, 12, 0.34)',
    },
    cardBannerTopRow: {
        position: 'absolute',
        top: 10,
        left: 10,
        right: 10,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
    },
    originPill: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
    },
    originPillText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.7,
    },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
    },
    statusPillText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.6,
    },
    cardBannerBottomRow: {
        position: 'absolute',
        left: 10,
        right: 10,
        bottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    piecesOverlayTag: {
        backgroundColor: 'rgba(23, 20, 17, 0.86)',
        borderRadius: 6,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.4)',
    },
    piecesOverlayText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#F5E4C3',
    },
    scaleOverlayText: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#F5EFE6',
        backgroundColor: 'rgba(23, 20, 17, 0.65)',
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 5,
    },
    cardBody: {
        padding: 16,
        gap: 12,
    },
    cardTitle: {
        fontFamily: typography.serif,
        fontSize: 21,
        color: '#171411',
        lineHeight: 26,
    },
    relationsBox: {
        gap: 6,
    },
    relationRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    relationLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.8,
        color: '#8D7E6B',
        minWidth: 70,
    },
    clientJumpChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 20,
        backgroundColor: '#F5EFE6',
        borderWidth: 1,
        borderColor: '#D6C4A7',
        maxWidth: '78%',
    },
    clientInitialDot: {
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: '#171411',
        alignItems: 'center',
        justifyContent: 'center',
    },
    clientInitialText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#C8A870',
    },
    clientJumpText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
        flexShrink: 1,
    },
    creationJumpChip: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 8,
        backgroundColor: '#EEF5FB',
        borderWidth: 1,
        borderColor: '#BED7EC',
        maxWidth: '78%',
    },
    creationJumpText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1F4B73',
    },
    relationMuted: {
        fontSize: 12,
        fontStyle: 'italic',
        color: '#7A6D5E',
        flexShrink: 1,
    },
    versionBanner: {
        backgroundColor: '#FAF6EE',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E7DAC4',
        padding: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    versionEyebrow: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#8D7E6B',
    },
    versionValue: {
        fontSize: 12,
        fontWeight: '800',
        color: '#171411',
        marginTop: 2,
    },
    versionDateCol: {
        alignItems: 'flex-end',
    },
    versionDate: {
        fontSize: 12,
        fontWeight: '700',
        color: '#3F352B',
        marginTop: 2,
    },
    metricsStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFDF9',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#EBE1D0',
        paddingVertical: 10,
    },
    metricCell: {
        flex: 1,
        alignItems: 'center',
        gap: 2,
    },
    metricDivider: {
        width: 1,
        height: 28,
        backgroundColor: '#EAE0D0',
    },
    metricNumber: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: '#171411',
    },
    metricName: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E6254',
        textAlign: 'center',
    },
    lineageToggleRow: {
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#F7F1E6',
        borderWidth: 1,
        borderColor: '#E4D8C4',
    },
    lineageToggleText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#3F352B',
    },
    lineageDropdown: {
        gap: 6,
    },
    lineageNodeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 9,
        borderRadius: 8,
        backgroundColor: '#FBF8F3',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        gap: 8,
    },
    lineageNodeRowCurrent: {
        backgroundColor: '#F6EDE0',
        borderColor: '#C8A870',
    },
    lineageNodeLeft: {
        flex: 1,
        gap: 2,
    },
    lineageNodeVersion: {
        fontSize: 12,
        fontWeight: '800',
        color: '#171411',
    },
    lineageNodeMeta: {
        fontSize: 11,
        color: '#6E6254',
    },
    lineageNodeInspect: {
        fontSize: 11,
        fontWeight: '700',
        color: '#8D6A35',
    },
    snapshotPreviewBox: {
        backgroundColor: '#FAF6EE',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#EAE0D0',
        padding: 10,
        gap: 6,
    },
    snapshotPreviewTitle: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#8D6A35',
    },
    snapshotPreviewPills: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    snapshotPreviewChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2D6C1',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    snapshotPreviewLabel: {
        fontSize: 11,
        color: '#6E6254',
    },
    snapshotPreviewVal: {
        fontSize: 11,
        fontWeight: '800',
        color: '#171411',
    },
    cardFooter: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        gap: 8,
        paddingTop: 4,
    },
    cardSecondaryBtn: {
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D6C4A7',
    },
    cardSecondaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#3F352B',
    },
    cardPrimaryBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#171411',
    },
    cardPrimaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
    },

    // 6B. Vista Archivo Compacto
    compactList: {
        gap: 10,
    },
    compactRowCard: {
        backgroundColor: '#FFFDF9',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#DDD0BC',
        padding: 12,
        gap: 10,
    },
    compactMainClickable: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    compactThumb: {
        width: 64,
        height: 64,
        borderRadius: 10,
        backgroundColor: '#171411',
    },
    compactInfo: {
        flex: 1,
        gap: 4,
    },
    compactTitleRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
    },
    compactTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        color: '#171411',
        flexShrink: 1,
    },
    compactStatusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        borderWidth: 1,
    },
    compactStatusText: {
        fontSize: 10,
        fontWeight: '800',
    },
    compactMetaLine: {
        fontSize: 12,
        color: '#5A4D3E',
        fontWeight: '600',
    },
    compactStatsLine: {
        fontSize: 11,
        color: '#7A6D5E',
    },
    compactActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        gap: 6,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#F0E7D9',
    },
    compactActionGhost: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 7,
        backgroundColor: '#F8F3EB',
        borderWidth: 1,
        borderColor: '#DDD0BC',
    },
    compactActionGhostText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#3F352B',
    },
    compactActionPrimary: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 7,
        backgroundColor: '#171411',
    },
    compactActionPrimaryText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#F8F2E9',
    },
});
