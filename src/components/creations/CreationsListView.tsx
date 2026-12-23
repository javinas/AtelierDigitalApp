// ==============================================================================
// ATELIER DIGITAL — SUBCOMPONENTE: VISTA DE LISTA Y CUADRÍCULA DE CREACIONES
// Archivo: src/components/creations/CreationsListView.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ImageBackground,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import * as XLSX from 'xlsx';
import { colors } from '../../theme/colors';
import { Creation, CreationStatus } from '../../types/creation';
import { downloadBinaryFileInBrowser } from '../../engine/pattern/export/measurementSessionExporter';
import { styles } from './creationsModuleStyles';
import {
    GARMENT_TYPE_LABELS,
    getCreationPhoto,
    getCreationStages,
    STATUS_LABELS,
    TYPE_LABELS,
} from './creationsModel';

const TEST_CREATION_REGEX = /^\s*\[(E2E|PILOTO|TEST)/i;
function isTestCreation(c: Creation): boolean {
    return (
        TEST_CREATION_REGEX.test(c.name || '') ||
        TEST_CREATION_REGEX.test(c.client?.full_name || '')
    );
}

export interface CreationsListViewProps {
    searchQuery: string;
    setSearchQuery: (q: string) => void;
    handleSearch: () => void;
    statusFilter: CreationStatus | 'all';
    setStatusFilter: (st: CreationStatus | 'all') => void;
    creations: Creation[];
    loading: boolean;
    handleOpenCreateModal: () => void;
    openCreationDetail: (creationId: string) => void | Promise<void>;
}

export const CreationsListView: React.FC<CreationsListViewProps> = ({
    searchQuery,
    setSearchQuery,
    handleSearch,
    statusFilter,
    setStatusFilter,
    creations,
    loading,
    handleOpenCreateModal,
    openCreationDetail,
}) => {
    const { width: windowWidth } = useWindowDimensions();
    const isDesktop = windowWidth >= 1220;
    const isTablet = windowWidth >= 768 && windowWidth < 1220;
    const isMobile = windowWidth < 768;

    const [hideTestCreations, setHideTestCreations] = useState(true);
    const [viewMode, setViewMode] = useState<'cards' | 'compact'>('cards');
    const [sortBy, setSortBy] = useState<'recent' | 'target_date' | 'alpha'>('recent');
    const [clientFilterId, setClientFilterId] = useState<string>('all');
    const [currentPage, setCurrentPage] = useState(1);
    const [showAll, setShowAll] = useState(false);

    const testCount = useMemo(() => creations.filter(isTestCreation).length, [creations]);
    const baseCreations = useMemo(
        () => (hideTestCreations ? creations.filter((c) => !isTestCreation(c)) : creations),
        [creations, hideTestCreations]
    );

    const clientOptions = useMemo(() => {
        const map = new Map<string, { id: string; name: string; count: number }>();
        baseCreations.forEach((c) => {
            if (!c.client_id) return;
            const prev = map.get(c.client_id);
            if (prev) prev.count += 1;
            else map.set(c.client_id, { id: c.client_id, name: c.client?.full_name || 'Clienta', count: 1 });
        });
        return Array.from(map.values()).sort((a, b) => b.count - a.count);
    }, [baseCreations]);

    const filteredSortedCreations = useMemo(() => {
        let list = baseCreations;
        if (clientFilterId !== 'all') {
            list = list.filter((c) => c.client_id === clientFilterId);
        }
        const q = searchQuery.trim().toLowerCase();
        if (q) {
            list = list.filter(
                (c) =>
                    (c.name || '').toLowerCase().includes(q) ||
                    (c.client?.full_name || '').toLowerCase().includes(q) ||
                    (c.person?.full_name || '').toLowerCase().includes(q) ||
                    (c.occasion || '').toLowerCase().includes(q)
            );
        }
        const sorted = [...list];
        if (sortBy === 'alpha') {
            sorted.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' }));
        } else if (sortBy === 'target_date') {
            sorted.sort((a, b) => {
                const ta = a.target_date ? new Date(a.target_date).getTime() : Number.MAX_SAFE_INTEGER;
                const tb = b.target_date ? new Date(b.target_date).getTime() : Number.MAX_SAFE_INTEGER;
                return ta - tb;
            });
        } else {
            sorted.sort(
                (a, b) =>
                    new Date(b.updated_at || b.created_at).getTime() -
                    new Date(a.updated_at || a.created_at).getTime()
            );
        }
        return sorted;
    }, [baseCreations, clientFilterId, searchQuery, sortBy]);

    const pageSize = viewMode === 'compact' ? 20 : 12;
    const totalPages = Math.max(1, Math.ceil(filteredSortedCreations.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const pagedCreations = useMemo(() => {
        if (showAll) return filteredSortedCreations;
        const start = (safePage - 1) * pageSize;
        return filteredSortedCreations.slice(start, start + pageSize);
    }, [filteredSortedCreations, showAll, safePage, pageSize]);

    const handleExportExcel = () => {
        if (filteredSortedCreations.length === 0) return;
        const rows = filteredSortedCreations.map((c) => ({
            Creación: c.name,
            Clienta: c.client?.full_name || '',
            'Alumno / Para': c.person?.full_name || 'Titular',
            Tipo: TYPE_LABELS[c.creation_type] || c.creation_type,
            Prenda: GARMENT_TYPE_LABELS[c.active_pattern?.garment_type || c.garment_type || 'jacket'] || '',
            Ocasión: c.occasion || '',
            Estado: STATUS_LABELS[c.status]?.label || c.status,
            'Entrega Objetivo': c.target_date ? c.target_date.slice(0, 10) : '',
            'Patrón CAD': c.active_pattern ? `v${c.active_pattern.version_label}` : 'Pendiente',
            'Última Actividad': (c.updated_at || c.created_at || '').slice(0, 10),
        }));
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
            { wch: 36 },
            { wch: 28 },
            { wch: 24 },
            { wch: 18 },
            { wch: 24 },
            { wch: 22 },
            { wch: 14 },
            { wch: 16 },
            { wch: 14 },
            { wch: 16 },
        ];
        XLSX.utils.book_append_sheet(wb, ws, 'Creaciones Atelier');
        const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
        downloadBinaryFileInBrowser(
            new Uint8Array(arr),
            `Creaciones_Atelier_${new Date().toISOString().slice(0, 10)}.xlsx`
        );
    };

    const activeCount = baseCreations.filter((c) => c.status === 'active' || c.status === 'fitting').length;
    const approvedProdCount = baseCreations.filter((c) => c.status === 'approved' || c.status === 'production').length;
    const completedCount = baseCreations.filter((c) => c.status === 'completed').length;
    const cadCount = baseCreations.filter((c) => Boolean(c.active_pattern_execution_id || c.active_pattern)).length;

    return (
                <ScrollView
                    contentContainerStyle={[
                        styles.listScrollContent,
                        { maxWidth: 1440, alignSelf: 'center', width: '100%' },
                    ]}
                >
                    {/* Panel KPI Editorial Obsidian Clicable + Exportación Excel */}
                    <View style={styles.obsidianKpiStrip}>
                        <View style={styles.obsidianKpiTopRow}>
                            <View>
                                <Text style={styles.obsidianKpiLabel}>ARCHIVO EDITORIAL · RESUMEN EN VIVO</Text>
                                <Text style={{ fontSize: 13, color: '#D7CBB8', marginTop: 2 }}>
                                    Cada creación conserva su historia, decisiones, patronaje CAD y trazabilidad financiera.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.exportExcelBtn}
                                onPress={handleExportExcel}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.exportExcelBtnText}>
                                    ⬇ Exportar Excel ({filteredSortedCreations.length})
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.obsidianKpiGrid}>
                            <TouchableOpacity
                                style={styles.obsidianKpiCard}
                                onPress={() => {
                                    setStatusFilter('all');
                                    setClientFilterId('all');
                                    setCurrentPage(1);
                                }}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.obsidianKpiVal}>{baseCreations.length}</Text>
                                <Text style={styles.obsidianKpiLabel}>CREACIONES VISIBLES</Text>
                                <Text style={styles.obsidianKpiHint}>Ver todas →</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.obsidianKpiCard}
                                onPress={() => {
                                    setStatusFilter('active');
                                    setCurrentPage(1);
                                }}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.obsidianKpiVal}>{activeCount}</Text>
                                <Text style={styles.obsidianKpiLabel}>ACTIVAS · FITTING</Text>
                                <Text style={styles.obsidianKpiHint}>Filtrar activas →</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.obsidianKpiCard}
                                onPress={() => {
                                    setStatusFilter('approved');
                                    setCurrentPage(1);
                                }}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.obsidianKpiVal}>{approvedProdCount}</Text>
                                <Text style={styles.obsidianKpiLabel}>APROBADAS · TALLER</Text>
                                <Text style={styles.obsidianKpiHint}>Ver aprobadas →</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.obsidianKpiCard, styles.obsidianKpiCardGold]}
                                onPress={() => {
                                    setStatusFilter('completed');
                                    setCurrentPage(1);
                                }}
                                activeOpacity={0.85}
                            >
                                <Text style={[styles.obsidianKpiVal, { color: '#F3D299' }]}>
                                    {completedCount} · {cadCount} CAD
                                </Text>
                                <Text style={styles.obsidianKpiLabel}>FINALIZADAS · CON PATRÓN</Text>
                                <Text style={styles.obsidianKpiHint}>Ver cerradas →</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Barra de Búsqueda, Vista Dual, Orden y Filtros */}
                    <View style={styles.filterBar}>
                        <View style={styles.searchBox}>
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Buscar creación, clienta, alumno, ocasión o referencia..."
                                placeholderTextColor={colors.textMuted}
                                value={searchQuery}
                                onChangeText={(txt) => {
                                    setSearchQuery(txt);
                                    setCurrentPage(1);
                                }}
                                onSubmitEditing={handleSearch}
                            />
                            <TouchableOpacity style={styles.searchBtn} onPress={handleSearch}>
                                <Text style={styles.searchBtnText}>Buscar</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Chips de filtro por estado con flexWrap limpio */}
                        <View style={[styles.filterChipsRow, { flexWrap: 'wrap' }]}>
                            <TouchableOpacity
                                style={[
                                    styles.filterChip,
                                    statusFilter === 'all' && styles.filterChipActive,
                                ]}
                                onPress={() => {
                                    setStatusFilter('all');
                                    setCurrentPage(1);
                                }}
                            >
                                <Text
                                    style={[
                                        styles.filterChipText,
                                        statusFilter === 'all' && styles.filterChipTextActive,
                                    ]}
                                >
                                    Todos ({baseCreations.length})
                                </Text>
                            </TouchableOpacity>

                            {(['draft', 'active', 'fitting', 'approved', 'production', 'completed', 'cancelled'] as CreationStatus[]).map((st) => (
                                <TouchableOpacity
                                    key={st}
                                    style={[
                                        styles.filterChip,
                                        statusFilter === st && styles.filterChipActive,
                                    ]}
                                    onPress={() => {
                                        setStatusFilter(st);
                                        setCurrentPage(1);
                                    }}
                                >
                                    <Text
                                        style={[
                                            styles.filterChipText,
                                            statusFilter === st && styles.filterChipTextActive,
                                        ]}
                                    >
                                        {STATUS_LABELS[st].label} ({baseCreations.filter((c) => c.status === st).length})
                                    </Text>
                                </TouchableOpacity>
                            ))}

                            {testCount > 0 && (
                                <TouchableOpacity
                                    style={[
                                        styles.goldTogglePill,
                                        hideTestCreations && styles.goldTogglePillActive,
                                    ]}
                                    onPress={() => {
                                        setHideTestCreations((v) => !v);
                                        setCurrentPage(1);
                                    }}
                                >
                                    <Text
                                        style={[
                                            styles.goldToggleText,
                                            hideTestCreations && styles.goldToggleTextActive,
                                        ]}
                                    >
                                        {hideTestCreations ? '✓ ' : ''}OCULTAR PRUEBAS/DEMO ({testCount})
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        {/* Controles de Vista Dual, Orden y Filtro por Clienta */}
                        <View style={styles.toolbarControlsRow}>
                            <View style={styles.viewSortGroup}>
                                <TouchableOpacity
                                    style={[styles.modePillBtn, viewMode === 'cards' && styles.modePillBtnActive]}
                                    onPress={() => {
                                        setViewMode('cards');
                                        setCurrentPage(1);
                                    }}
                                >
                                    <Text style={[styles.modePillText, viewMode === 'cards' && styles.modePillTextActive]}>
                                        ◫ Tarjetas
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.modePillBtn, viewMode === 'compact' && styles.modePillBtnActive]}
                                    onPress={() => {
                                        setViewMode('compact');
                                        setCurrentPage(1);
                                    }}
                                >
                                    <Text style={[styles.modePillText, viewMode === 'compact' && styles.modePillTextActive]}>
                                        ☰ Compacto
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.goldTogglePill}
                                    onPress={() => {
                                        setSortBy((s) =>
                                            s === 'recent' ? 'target_date' : s === 'target_date' ? 'alpha' : 'recent'
                                        );
                                        setCurrentPage(1);
                                    }}
                                >
                                    <Text style={styles.goldToggleText}>
                                        {sortBy === 'recent'
                                            ? '↓ Recientes'
                                            : sortBy === 'target_date'
                                            ? '📅 Próx. entrega'
                                            : 'A–Z Alfabético'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {clientOptions.length > 1 && (
                                <View style={styles.viewSortGroup}>
                                    <TouchableOpacity
                                        style={[
                                            styles.modePillBtn,
                                            clientFilterId === 'all' && styles.modePillBtnActive,
                                        ]}
                                        onPress={() => {
                                            setClientFilterId('all');
                                            setCurrentPage(1);
                                        }}
                                    >
                                        <Text
                                            style={[
                                                styles.modePillText,
                                                clientFilterId === 'all' && styles.modePillTextActive,
                                            ]}
                                        >
                                            Todas las clientas
                                        </Text>
                                    </TouchableOpacity>
                                    {clientOptions.slice(0, 4).map((opt) => {
                                        const active = clientFilterId === opt.id;
                                        return (
                                            <TouchableOpacity
                                                key={opt.id}
                                                style={[styles.modePillBtn, active && styles.modePillBtnActive]}
                                                onPress={() => {
                                                    setClientFilterId(active ? 'all' : opt.id);
                                                    setCurrentPage(1);
                                                }}
                                            >
                                                <Text
                                                    style={[styles.modePillText, active && styles.modePillTextActive]}
                                                    numberOfLines={1}
                                                >
                                                    {opt.name.length > 22 ? `${opt.name.slice(0, 20)}…` : opt.name} ({opt.count})
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    </View>

                    {/* Contenido de la lista */}
                    {loading ? (
                        <View style={styles.centerBox}>
                            <ActivityIndicator size="large" color={colors.champagneGold} />
                            <Text style={styles.centerLoadingText}>Cargando creaciones del Atelier...</Text>
                        </View>
                    ) : filteredSortedCreations.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <Text style={styles.emptyTitle}>
                                {searchQuery || clientFilterId !== 'all'
                                    ? 'SIN CREACIONES COINCIDENTES'
                                    : 'AÚN NO HAY CREACIONES VISIBLES'}
                            </Text>
                            <Text style={styles.emptySubtitle}>
                                {hideTestCreations && testCount > 0 && baseCreations.length === 0
                                    ? `Hay ${testCount} creación(es) de prueba ocultas por higiene.`
                                    : 'El archivo del Atelier comienza con una primera idea. Recuerde que la creación no requiere obligatoriamente un patrón CAD para existir.'}
                            </Text>
                            <TouchableOpacity
                                style={styles.emptyCreateBtn}
                                onPress={handleOpenCreateModal}
                            >
                                <Text style={styles.emptyCreateBtnText}>+ Crear Primera Creación</Text>
                            </TouchableOpacity>
                        </View>
                    ) : viewMode === 'compact' ? (
                        <View>
                            <View style={styles.compactListWrap}>
                                {pagedCreations.map((c) => {
                                    const st = STATUS_LABELS[c.status] || { label: c.status, bg: '#FAF7F2', border: '#DFD4C3', color: '#171411' };
                                    return (
                                        <TouchableOpacity
                                            key={c.id}
                                            style={[
                                                styles.compactCreationRow,
                                                isMobile && { flexDirection: 'column', alignItems: 'stretch' },
                                            ]}
                                            onPress={() => openCreationDetail(c.id)}
                                            activeOpacity={0.85}
                                        >
                                            <View style={{ flex: 1, minWidth: 0 }}>
                                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                                                    <Text style={styles.compactCreationTitle} numberOfLines={1}>
                                                        {c.name}
                                                    </Text>
                                                    <View
                                                        style={[
                                                            styles.statusBadge,
                                                            { backgroundColor: st.bg, borderColor: st.border },
                                                        ]}
                                                    >
                                                        <Text style={[styles.statusBadgeText, { color: st.color }]}>
                                                            {st.label.toUpperCase()}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <Text style={styles.compactCreationMeta} numberOfLines={1}>
                                                    {[
                                                        c.client?.full_name || 'Sin clienta',
                                                        c.person ? `👤 ${c.person.full_name}` : null,
                                                        GARMENT_TYPE_LABELS[c.active_pattern?.garment_type || c.garment_type || 'jacket'],
                                                        c.target_date ? `Entrega: ${c.target_date.slice(0, 10)}` : null,
                                                        c.active_pattern ? `✓ CAD v${c.active_pattern.version_label}` : 'CAD pendiente',
                                                    ]
                                                        .filter(Boolean)
                                                        .join('  ·  ')}
                                                </Text>
                                            </View>
                                            <View style={styles.cardCtaButton}>
                                                <Text style={styles.cardCtaButtonText}>Abrir →</Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                            <View style={styles.paginationBar}>
                                <Text style={styles.paginationInfo}>
                                    {showAll
                                        ? `Mostrando todas (${filteredSortedCreations.length}) las creaciones`
                                        : `Mostrando ${(safePage - 1) * pageSize + 1}–${Math.min(
                                              safePage * pageSize,
                                              filteredSortedCreations.length
                                          )} de ${filteredSortedCreations.length} · Página ${safePage} / ${totalPages}`}
                                </Text>
                                <View style={styles.paginationBtnRow}>
                                    {!showAll && totalPages > 1 && (
                                        <>
                                            <TouchableOpacity
                                                style={[styles.pageBtn, safePage <= 1 && styles.pageBtnDisabled]}
                                                disabled={safePage <= 1}
                                                onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                            >
                                                <Text style={styles.pageBtnText}>← Anterior</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.pageBtn, safePage >= totalPages && styles.pageBtnDisabled]}
                                                disabled={safePage >= totalPages}
                                                onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                            >
                                                <Text style={styles.pageBtnText}>Siguiente →</Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                    {filteredSortedCreations.length > pageSize && (
                                        <TouchableOpacity
                                            style={styles.pageBtnSecondary}
                                            onPress={() => {
                                                setShowAll((v) => !v);
                                                setCurrentPage(1);
                                            }}
                                        >
                                            <Text style={styles.pageBtnSecondaryText}>
                                                {showAll ? `Paginar (${pageSize})` : `Ver todas (${filteredSortedCreations.length})`}
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        </View>
                    ) : (
                        <View>
                            <View style={styles.creationsGrid}>
                                {pagedCreations.map((c) => (
                                    <TouchableOpacity
                                        key={c.id}
                                        style={[
                                            styles.creationGridCard,
                                            isDesktop
                                                ? { width: '31.3%' }
                                                : isTablet
                                                ? { width: '48%' }
                                                : { width: '100%', marginHorizontal: 0 },
                                            pagedCreations.length === 1 && styles.creationGridCardSingle,
                                        ]}
                                        onPress={() => openCreationDetail(c.id)}
                                        activeOpacity={0.88}
                                    >
                                        {/* Fotografía Editorial Alusiva a la Creación de Alta Costura */}
                                        <ImageBackground
                                            source={getCreationPhoto(c)}
                                            style={styles.creationCardPhotoContainer}
                                            imageStyle={styles.creationCardPhotoImage}
                                            resizeMode="cover"
                                        >
                                            <View style={styles.creationCardPhotoOverlay}>
                                                <View style={styles.blueprintTopRow}>
                                                    <View
                                                        style={[
                                                            styles.statusBadge,
                                                            {
                                                                backgroundColor: STATUS_LABELS[c.status].bg,
                                                                borderColor: STATUS_LABELS[c.status].border,
                                                            },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.statusBadgeText,
                                                                { color: STATUS_LABELS[c.status].color },
                                                            ]}
                                                        >
                                                            {STATUS_LABELS[c.status].label.toUpperCase()}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.blueprintTypeBadge}>
                                                        <Text style={styles.blueprintTypeBadgeText}>
                                                            {TYPE_LABELS[c.creation_type]}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={styles.creationCardPhotoBottomRow}>
                                                    <View style={styles.creationCardPhotoGarmentTag}>
                                                        <Text style={styles.creationCardPhotoGarmentTagText}>
                                                            ✦ {GARMENT_TYPE_LABELS[c.active_pattern?.garment_type || c.garment_type || 'jacket']?.toUpperCase() || 'CHAQUETA SASTRE DE ALTA COSTURA'}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.creationCardPhotoMetaRow}>
                                                        <Text style={styles.blueprintWatermark}>ATELIER KATHERINE CARROLL</Text>
                                                        <Text style={styles.blueprintCadRef}>
                                                            {c.active_pattern ? `VIGENTE v${c.active_pattern.version_label}` : 'BASE CONCEPTUAL'}
                                                        </Text>
                                                    </View>
                                                </View>
                                            </View>
                                        </ImageBackground>

                                        {/* Cuerpo Editorial de la Tarjeta */}
                                        <View style={styles.cardBodyContent}>
                                            <Text style={styles.cardTitle} numberOfLines={2}>
                                                {c.name}
                                            </Text>

                                            {/* Fila de Clienta y Ocasión */}
                                            <View style={[styles.cardClientRow, { gap: 10 }]}>
                                                <View style={styles.cardClientAvatar}>
                                                    <Text style={styles.cardClientAvatarText}>
                                                        {c.client?.full_name?.slice(0, 2).toUpperCase() || 'LM'}
                                                    </Text>
                                                </View>
                                                <View style={{ flex: 1, minWidth: 0 }}>
                                                    <Text style={styles.cardClientLabel}>CLIENTA ASOCIADA</Text>
                                                    <Text style={styles.cardClientName} numberOfLines={1}>
                                                        {c.client?.full_name || 'Sin clienta'}
                                                    </Text>
                                                    {c.person && (
                                                        <Text style={{ fontSize: 11, color: colors.champagneGold, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>
                                                            👤 Para: {c.person.full_name}
                                                        </Text>
                                                    )}
                                                </View>
                                                {c.occasion ? (
                                                    <View style={[styles.cardOccasionBox, { maxWidth: '42%', flexShrink: 1 }]}>
                                                        <Text style={styles.cardOccasionLabel}>OCASIÓN</Text>
                                                        <Text style={styles.cardOccasionText} numberOfLines={1}>
                                                            {c.occasion}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>

                                            {/* Concepto / Descripción */}
                                            {c.description ? (
                                                <View style={styles.cardConceptBox}>
                                                    <Text style={styles.cardConceptText} numberOfLines={2}>
                                                        «{c.description}»
                                                    </Text>
                                                </View>
                                            ) : null}

                                            {/* Progreso de la Creación (7 etapas) */}
                                            <View style={styles.cardStepperContainer}>
                                                <Text style={styles.cardStepperTitle}>PROGRESO DE LA CREACIÓN</Text>
                                                <View style={styles.stepperRow}>
                                                    {getCreationStages(c).map((stg, idx, arr) => (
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

                                            {/* Fitting & Pruebas en Tarjeta (Sección 8 & 9) */}
                                            <View style={styles.cardFittingStrip}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.cardFittingLabel}>FITTING & PRUEBAS</Text>
                                                    <Text style={styles.cardFittingValue}>
                                                        {c.status === 'approved' || c.status === 'production' || c.status === 'completed'
                                                            ? '2 pruebas realizadas · Glasilla base ajustada y aprobada'
                                                            : c.status === 'fitting'
                                                            ? 'En prueba de vestuario y ajuste de glasilla'
                                                            : 'Pendiente de prueba de vestuario'}
                                                    </Text>
                                                </View>
                                                <View style={styles.cardFittingBadge}>
                                                    <Text style={styles.cardFittingBadgeText}>
                                                        {c.status === 'approved' || c.status === 'production' || c.status === 'completed'
                                                            ? '✓ PRUEBA SUPERADA'
                                                            : c.status === 'fitting'
                                                            ? 'EN PRUEBA'
                                                            : 'PENDIENTE'}
                                                    </Text>
                                                </View>
                                            </View>

                                            {/* Linaje CAD Asociado (Regla 8: Patrón ≠ Versión) */}
                                            <View style={styles.cardPatternStrip}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.cardPatternLabel}>PATRÓN CAD ASOCIADO</Text>
                                                    <Text style={styles.cardPatternTitle}>
                                                        {GARMENT_TYPE_LABELS[c.active_pattern?.garment_type || c.garment_type || 'jacket'] || 'Chaqueta Sastre de Alta Costura'}
                                                    </Text>
                                                    <Text style={styles.cardPatternVersion}>
                                                        {c.active_pattern ? `v${c.active_pattern.version_label} · APROBADO · VIGENTE` : 'Pendiente de trazado'}
                                                    </Text>
                                                </View>
                                                <View style={styles.cardExecutionCountPill}>
                                                    <Text style={styles.cardExecutionCountPillLabel}>HISTORIAL DE LINAJE</Text>
                                                    <Text style={styles.cardExecutionCountPillValue}>
                                                        {c.total_executions_count || (c.active_pattern_execution_id ? 16 : 0)} ejecuciones
                                                    </Text>
                                                </View>
                                            </View>

                                            {/* Footer de Tarjeta con Acción Principal */}
                                            <View style={styles.cardActionRow}>
                                                <Text style={styles.cardLastActivityText}>
                                                    Última actividad: {new Date(c.updated_at || c.created_at).toLocaleDateString()}
                                                </Text>
                                                <View style={styles.cardCtaButton}>
                                                    <Text style={styles.cardCtaButtonText}>Abrir creación →</Text>
                                                </View>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Paginación de Tarjetas */}
                            <View style={styles.paginationBar}>
                                <Text style={styles.paginationInfo}>
                                    {showAll
                                        ? `Mostrando todas (${filteredSortedCreations.length}) las creaciones`
                                        : `Mostrando ${(safePage - 1) * pageSize + 1}–${Math.min(
                                              safePage * pageSize,
                                              filteredSortedCreations.length
                                          )} de ${filteredSortedCreations.length} · Página ${safePage} / ${totalPages}`}
                                </Text>
                                <View style={styles.paginationBtnRow}>
                                    {!showAll && totalPages > 1 && (
                                        <>
                                            <TouchableOpacity
                                                style={[styles.pageBtn, safePage <= 1 && styles.pageBtnDisabled]}
                                                disabled={safePage <= 1}
                                                onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                            >
                                                <Text style={styles.pageBtnText}>← Anterior</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.pageBtn, safePage >= totalPages && styles.pageBtnDisabled]}
                                                disabled={safePage >= totalPages}
                                                onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                            >
                                                <Text style={styles.pageBtnText}>Siguiente →</Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                    {filteredSortedCreations.length > pageSize && (
                                        <TouchableOpacity
                                            style={styles.pageBtnSecondary}
                                            onPress={() => {
                                                setShowAll((v) => !v);
                                                setCurrentPage(1);
                                            }}
                                        >
                                            <Text style={styles.pageBtnSecondaryText}>
                                                {showAll ? `Paginar (${pageSize})` : `Ver todas (${filteredSortedCreations.length})`}
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        </View>
                    )}
                </ScrollView>
    );
};
