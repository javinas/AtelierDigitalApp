// ==============================================================================
// ATELIER DIGITAL — RUTA PÚBLICA DEDICADA: /legado (ARCHIVO HISTÓRICO VALIDADO)
// Archivo: app/legado.tsx
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams } from 'expo-router';
import {
    LandingLanguageProvider,
    useLandingLanguage,
} from '../src/context/LandingLanguageContext';
import { LanguageSelector } from '../src/components/LanguageSelector';
import PublicHeader from '../src/components/PublicHeader';
import PublicFooter from '../src/components/PublicFooter';
import { cloneDefaultLandingConfig } from '../src/data/landingDefaults';
import { fetchPublicLandingConfig } from '../src/services/landingConfigService';
import {
    fetchPublicBrandArchive,
    PublicBrandArchiveEntry,
    PublicBrandArchiveFacets,
    PublicBrandArchivePeriod,
} from '../src/services/publicBrandArchiveService';
import { LandingBrandArchiveConfig } from '../src/types/landingConfig';
import { typography } from '../src/theme/typography';
import { applyEditorialSeoMetadata } from '../src/utils/editorialSeo';
import { renderPublicArchiveCoverMedia } from '../src/components/brandArchive/LandingBrandArchiveSection';
import { PublicArchiveMuseumModal } from '../src/components/brandArchive/PublicArchiveMuseumModal';

function LegadoScreenContent() {
    const { language } = useLandingLanguage();
    const isEn = language === 'en';
    const params = useLocalSearchParams<{ returnTo?: string; returnLabel?: string }>();
    const rawReturnTo = Array.isArray(params.returnTo) ? params.returnTo[0] : params.returnTo;
    const rawReturnLabel = Array.isArray(params.returnLabel)
        ? params.returnLabel[0]
        : params.returnLabel;
    const safeReturnTo =
        typeof rawReturnTo === 'string' && rawReturnTo.startsWith('/') ? rawReturnTo : undefined;
    const safeReturnLabel =
        typeof rawReturnLabel === 'string' && rawReturnLabel.trim()
            ? rawReturnLabel.trim()
            : isEn
              ? '← Back'
              : '← Volver';
    const { width } = useWindowDimensions();
    const isMobile = width < 640;
    const isTablet = width >= 640 && width < 1024;
    const isWide = width >= 1360;

    const [archiveConfig, setArchiveConfig] = useState<LandingBrandArchiveConfig>(
        () => cloneDefaultLandingConfig().brandArchive,
    );
    const [configReady, setConfigReady] = useState(false);

    const [loading, setLoading] = useState(true);
    const [items, setItems] = useState<PublicBrandArchiveEntry[]>([]);
    const [periods, setPeriods] = useState<PublicBrandArchivePeriod[]>([]);
    const [facets, setFacets] = useState<PublicBrandArchiveFacets>({
        years: [],
        categories: [],
        collections: [],
    });
    const [totalCount, setTotalCount] = useState(0);

    const [searchInput, setSearchInput] = useState('');
    const [activeSearch, setActiveSearch] = useState('');
    const [periodSlug, setPeriodSlug] = useState<string | null>(null);
    const [selectedYear, setSelectedYear] = useState<number | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [selectedCollection, setSelectedCollection] = useState<string | null>(null);
    const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
    const [page, setPage] = useState(1);
    const [showFilters, setShowFilters] = useState(width >= 900);
    const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

    useEffect(() => {
        let active = true;
        fetchPublicLandingConfig().then((res) => {
            if (!active) return;
            setArchiveConfig(res.config.brandArchive);
            setSortDir(res.config.brandArchive.sort_dir || 'desc');
            setConfigReady(true);
        });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        const seoTitle = isEn
            ? archiveConfig.legado_seo_title_en || 'Brand Archive & Heritage | By Katherine Carroll'
            : archiveConfig.legado_seo_title_es || 'Legado & Archivo Histórico | By Katherine Carroll';
        const seoDesc = isEn ? archiveConfig.subtitle_en : archiveConfig.subtitle_es;
        applyEditorialSeoMetadata({
            title: seoTitle,
            description: seoDesc,
            lang: language,
            path: '/legado',
            ogType: 'website',
        });
    }, [archiveConfig.legado_seo_title_en, archiveConfig.legado_seo_title_es, archiveConfig.subtitle_en, archiveConfig.subtitle_es, isEn, language]);

    const pageSize = archiveConfig.legado_page_size || 12;

    useEffect(() => {
        if (!configReady) return;
        let active = true;
        fetchPublicBrandArchive({
            mode: archiveConfig.filter_mode,
            includeVideos: archiveConfig.include_videos,
            periodSlug,
            year: selectedYear,
            category: selectedCategory,
            collection: selectedCollection,
            search: activeSearch || null,
            sortDir,
            limit: pageSize,
            offset: (page - 1) * pageSize,
        }).then((res) => {
            if (!active) return;
            setItems(res.items);
            setPeriods(res.periods);
            setFacets(res.facets);
            setTotalCount(res.total_count);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [
        activeSearch,
        archiveConfig.filter_mode,
        archiveConfig.include_videos,
        configReady,
        page,
        pageSize,
        periodSlug,
        selectedCategory,
        selectedCollection,
        selectedYear,
        sortDir,
    ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    const cardWidth = useMemo(() => {
        if (isMobile) return '100%' as const;
        if (isTablet) return '48.4%' as const;
        if (isWide) return '23.8%' as const;
        return '31.9%' as const;
    }, [isMobile, isTablet, isWide]);

    const clearFilters = () => {
        setSearchInput('');
        setActiveSearch('');
        setPeriodSlug(null);
        setSelectedYear(null);
        setSelectedCategory(null);
        setSelectedCollection(null);
        setPage(1);
    };

    const activeEntry = selectedIdx !== null ? items[selectedIdx] || null : null;

    return (
        <View style={styles.root}>
            <StatusBar style="light" />
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent}>
                <PublicHeader
                    currentRoute="legado"
                    returnTo={safeReturnTo}
                    returnLabel={safeReturnLabel}
                />

                {/* Cabecera Obsidian */}
                <View style={styles.hero}>
                    <View style={styles.heroInner}>
                        <View style={styles.topBar}>
                            <Text style={styles.overline}>
                                {isEn ? archiveConfig.overline_en : archiveConfig.overline_es}
                            </Text>
                            <LanguageSelector />
                        </View>

                        <Text style={[styles.heroTitle, isMobile && styles.heroTitleMobile]}>
                            {isEn ? archiveConfig.title_en : archiveConfig.title_es}
                        </Text>
                        <Text style={styles.heroSubtitle}>
                            {isEn ? archiveConfig.subtitle_en : archiveConfig.subtitle_es}
                        </Text>
                    </View>
                </View>

                {/* Contenedor Principal */}
                <View style={styles.main}>
                    {/* Barra de búsqueda & controles */}
                    {archiveConfig.show_search_bar !== false && (
                    <View style={styles.filterCard}>
                        <View style={styles.searchRow}>
                            <TextInput
                                style={styles.searchInput}
                                value={searchInput}
                                onChangeText={setSearchInput}
                                onSubmitEditing={() => {
                                    setActiveSearch(searchInput.trim());
                                    setPage(1);
                                }}
                                placeholder={
                                    isEn
                                        ? 'Search by title, collection, silhouette, or tag...'
                                        : 'Buscar por título, colección, silueta o etiqueta...'
                                }
                                placeholderTextColor="#8B7E6F"
                            />
                            <TouchableOpacity
                                style={styles.darkBtn}
                                onPress={() => {
                                    setActiveSearch(searchInput.trim());
                                    setPage(1);
                                }}
                            >
                                <Text style={styles.darkBtnText}>{isEn ? 'Search' : 'Buscar'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.ghostBtn}
                                onPress={() => {
                                    setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                                    setPage(1);
                                }}
                            >
                                <Text style={styles.ghostBtnText}>
                                    {sortDir === 'desc'
                                        ? isEn
                                            ? '↓ Newest'
                                            : '↓ Recientes'
                                        : isEn
                                          ? '↑ Oldest'
                                          : '↑ Antiguos'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.ghostBtn, showFilters && styles.ghostBtnActive]}
                                onPress={() => setShowFilters((s) => !s)}
                            >
                                <Text
                                    style={[
                                        styles.ghostBtnText,
                                        showFilters && styles.ghostBtnTextActive,
                                    ]}
                                >
                                    {isEn ? 'Filters' : 'Filtros'} {showFilters ? '▲' : '▼'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {showFilters && (
                            <View style={styles.facetsWrap}>
                                {archiveConfig.show_period_filters !== false && periods.length > 0 && (
                                    <View style={styles.facetGroup}>
                                        <Text style={styles.facetLabel}>
                                            {isEn ? 'ERAS' : 'ETAPAS'}
                                        </Text>
                                        <View style={styles.chipsRow}>
                                            <TouchableOpacity
                                                style={[
                                                    styles.chip,
                                                    periodSlug === null && styles.chipActive,
                                                ]}
                                                onPress={() => {
                                                    setPeriodSlug(null);
                                                    setPage(1);
                                                }}
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        periodSlug === null && styles.chipTextActive,
                                                    ]}
                                                >
                                                    {isEn ? 'All' : 'Todas'}
                                                </Text>
                                            </TouchableOpacity>
                                            {periods.map((p) => {
                                                const active = periodSlug === p.slug;
                                                return (
                                                    <TouchableOpacity
                                                        key={p.slug}
                                                        style={[
                                                            styles.chip,
                                                            active && styles.chipActive,
                                                        ]}
                                                        onPress={() => {
                                                            setPeriodSlug(active ? null : p.slug);
                                                            setPage(1);
                                                        }}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.chipText,
                                                                active && styles.chipTextActive,
                                                            ]}
                                                        >
                                                            {p.label}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>
                                )}

                                {facets.years.length > 0 && (
                                    <View style={styles.facetGroup}>
                                        <Text style={styles.facetLabel}>
                                            {isEn ? 'YEAR' : 'AÑO'}
                                        </Text>
                                        <View style={styles.chipsRow}>
                                            {facets.years.map((yr) => {
                                                const active = selectedYear === yr;
                                                return (
                                                    <TouchableOpacity
                                                        key={yr}
                                                        style={[
                                                            styles.chip,
                                                            active && styles.chipActive,
                                                        ]}
                                                        onPress={() => {
                                                            setSelectedYear(active ? null : yr);
                                                            setPage(1);
                                                        }}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.chipText,
                                                                active && styles.chipTextActive,
                                                            ]}
                                                        >
                                                            {yr}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>
                                )}

                                {facets.categories.length > 0 && (
                                    <View style={styles.facetGroup}>
                                        <Text style={styles.facetLabel}>
                                            {isEn ? 'CATEGORY' : 'CATEGORÍA'}
                                        </Text>
                                        <View style={styles.chipsRow}>
                                            {facets.categories.map((cat) => {
                                                const active = selectedCategory === cat;
                                                return (
                                                    <TouchableOpacity
                                                        key={cat}
                                                        style={[
                                                            styles.chip,
                                                            active && styles.chipActiveGold,
                                                        ]}
                                                        onPress={() => {
                                                            setSelectedCategory(active ? null : cat);
                                                            setPage(1);
                                                        }}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.chipText,
                                                                active && styles.chipTextActive,
                                                            ]}
                                                        >
                                                            {cat}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>
                                )}

                                {facets.collections.length > 0 && (
                                    <View style={styles.facetGroup}>
                                        <Text style={styles.facetLabel}>
                                            {isEn ? 'COLLECTION' : 'COLECCIÓN'}
                                        </Text>
                                        <View style={styles.chipsRow}>
                                            {facets.collections.map((col) => {
                                                const active = selectedCollection === col;
                                                return (
                                                    <TouchableOpacity
                                                        key={col}
                                                        style={[
                                                            styles.chip,
                                                            active && styles.chipActiveGold,
                                                        ]}
                                                        onPress={() => {
                                                            setSelectedCollection(
                                                                active ? null : col,
                                                            );
                                                            setPage(1);
                                                        }}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.chipText,
                                                                active && styles.chipTextActive,
                                                            ]}
                                                        >
                                                            {col}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>
                                )}

                                <TouchableOpacity
                                    style={styles.clearLink}
                                    onPress={clearFilters}
                                >
                                    <Text style={styles.clearLinkText}>
                                        {isEn ? 'Clear all filters' : 'Limpiar todos los filtros'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                    )}

                    {/* Resumen de resultados */}
                    <View style={styles.countBar}>
                        <Text style={styles.countText}>
                            {isEn
                                ? `${totalCount} validated archive piece(s)`
                                : `${totalCount} pieza(s) validada(s) en el archivo`}
                        </Text>
                        {totalPages > 1 && (
                            <Text style={styles.countText}>
                                {isEn ? `Page ${page} of ${totalPages}` : `Página ${page} de ${totalPages}`}
                            </Text>
                        )}
                    </View>

                    {/* Grilla o estados */}
                    {loading ? (
                        <View style={styles.centerBox}>
                            <ActivityIndicator size="large" color="#A78350" />
                        </View>
                    ) : items.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyIcon}>✦</Text>
                            <Text style={styles.emptyTitle}>
                                {isEn ? archiveConfig.empty_note_en : archiveConfig.empty_note_es}
                            </Text>
                            <TouchableOpacity style={styles.ghostBtn} onPress={clearFilters}>
                                <Text style={styles.ghostBtnText}>
                                    {isEn ? 'Show all validated pieces' : 'Ver todas las piezas validadas'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.grid}>
                            {items.map((item, idx) => {
                                const yearText = item.original_published_at
                                    ? item.original_published_at.slice(0, 4)
                                    : item.archive_year
                                      ? String(item.archive_year)
                                      : item.approximate_period_label;
                                const hasVideo = item.media.some((m) => m.media_type === 'video');
                                return (
                                    <TouchableOpacity
                                        key={item.id}
                                        style={[styles.card, { width: cardWidth }]}
                                        activeOpacity={0.92}
                                        onPress={() => setSelectedIdx(idx)}
                                    >
                                        <View style={styles.mediaBox}>
                                            {renderPublicArchiveCoverMedia(item)}
                                            <View style={styles.badgeOverlay}>
                                                {archiveConfig.show_year && yearText ? (
                                                    <View style={styles.darkPill}>
                                                        <Text style={styles.darkPillText}>
                                                            {yearText}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                                {hasVideo && (
                                                    <View style={styles.darkPill}>
                                                        <Text style={styles.darkPillText}>
                                                            🎬 Reel
                                                        </Text>
                                                    </View>
                                                )}
                                                {item.media.length > 1 && (
                                                    <View style={styles.darkPill}>
                                                        <Text style={styles.darkPillText}>
                                                            ◫ {item.media.length}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>
                                        <View style={styles.cardBody}>
                                            {(archiveConfig.show_collection &&
                                                item.collection_name) ||
                                            (archiveConfig.show_category && item.category) ? (
                                                <Text style={styles.cardMeta} numberOfLines={1}>
                                                    {[
                                                        archiveConfig.show_collection
                                                            ? item.collection_name
                                                            : null,
                                                        archiveConfig.show_category
                                                            ? item.category
                                                            : null,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </Text>
                                            ) : null}
                                            <Text style={styles.cardTitle} numberOfLines={2}>
                                                {item.title}
                                            </Text>
                                            {(() => {
                                                const rawDesc = (
                                                    item.editorial_description ||
                                                    item.concept ||
                                                    ''
                                                ).trim();
                                                const isSameAsTitle =
                                                    rawDesc.toLowerCase() ===
                                                    item.title.trim().toLowerCase();
                                                if (
                                                    !archiveConfig.show_description ||
                                                    !rawDesc ||
                                                    isSameAsTitle
                                                ) {
                                                    return null;
                                                }
                                                return (
                                                    <Text style={styles.cardDesc} numberOfLines={2}>
                                                        {rawDesc}
                                                    </Text>
                                                );
                                            })()}
                                            {archiveConfig.show_palette &&
                                                item.color_palette.length > 0 && (
                                                    <View style={styles.paletteStrip}>
                                                        {item.color_palette.slice(0, 3).map((c) => (
                                                            <Text key={c} style={styles.paletteTag}>
                                                                {c}
                                                            </Text>
                                                        ))}
                                                    </View>
                                                )}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}

                    {/* Paginación */}
                    {totalPages > 1 && (
                        <View style={styles.paginationRow}>
                            <TouchableOpacity
                                style={[styles.ghostBtn, page <= 1 && styles.btnDisabled]}
                                disabled={page <= 1}
                                onPress={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                <Text style={styles.ghostBtnText}>
                                    {isEn ? '← Previous' : '← Anterior'}
                                </Text>
                            </TouchableOpacity>
                            <Text style={styles.countText}>
                                {isEn ? `${page} / ${totalPages}` : `Página ${page} / ${totalPages}`}
                            </Text>
                            <TouchableOpacity
                                style={[styles.ghostBtn, page >= totalPages && styles.btnDisabled]}
                                disabled={page >= totalPages}
                                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                            >
                                <Text style={styles.ghostBtnText}>
                                    {isEn ? 'Next →' : 'Siguiente →'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                <PublicFooter />
            </ScrollView>

            <PublicArchiveMuseumModal
                entry={activeEntry}
                config={archiveConfig}
                isEn={isEn}
                onClose={() => setSelectedIdx(null)}
                hasPrev={selectedIdx !== null && selectedIdx > 0}
                hasNext={selectedIdx !== null && selectedIdx < items.length - 1}
                onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
                onNext={() =>
                    setSelectedIdx((i) => (i !== null && i < items.length - 1 ? i + 1 : i))
                }
            />
        </View>
    );
}

export default function LegadoPage() {
    return (
        <LandingLanguageProvider>
            <LegadoScreenContent />
        </LandingLanguageProvider>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#F8F2E9',
    },
    scrollContent: {
        flexGrow: 1,
    },
    hero: {
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(200, 168, 112, 0.35)',
        paddingVertical: 42,
        paddingHorizontal: 20,
    },
    heroInner: {
        maxWidth: 1360,
        width: '100%',
        alignSelf: 'center',
        gap: 12,
    },
    topBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        marginBottom: 10,
    },
    backBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        backgroundColor: '#231E18',
    },
    backBtnText: {
        color: '#FBF8F3',
        fontSize: 12,
        fontWeight: '700',
    },
    overline: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 2,
        color: '#C8A870',
    },
    heroTitle: {
        fontFamily: typography.serif,
        fontSize: 42,
        fontWeight: '700',
        color: '#FBF8F3',
    },
    heroTitleMobile: {
        fontSize: 30,
    },
    heroSubtitle: {
        fontSize: 15,
        lineHeight: 23,
        color: '#D7CBB8',
        maxWidth: 740,
    },
    main: {
        maxWidth: 1360,
        width: '100%',
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingVertical: 32,
        gap: 20,
    },
    filterCard: {
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#E2D4BC',
        borderRadius: 12,
        padding: 16,
        gap: 14,
    },
    searchRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
    },
    searchInput: {
        flex: 1,
        minWidth: 220,
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#D6C4A7',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: '#171411',
        fontSize: 13,
    },
    darkBtn: {
        backgroundColor: '#171411',
        borderRadius: 8,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    darkBtnText: {
        color: '#FBF8F3',
        fontSize: 12,
        fontWeight: '800',
    },
    ghostBtn: {
        borderWidth: 1,
        borderColor: '#D6C4A7',
        backgroundColor: '#FAF6EE',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
    },
    ghostBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#C8A870',
    },
    ghostBtnText: {
        color: '#4B4035',
        fontSize: 12,
        fontWeight: '700',
    },
    ghostBtnTextActive: {
        color: '#FBF8F3',
    },
    btnDisabled: {
        opacity: 0.4,
    },
    facetsWrap: {
        gap: 12,
        borderTopWidth: 1,
        borderTopColor: '#EAE0D0',
        paddingTop: 12,
    },
    facetGroup: {
        gap: 6,
    },
    facetLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#7E6B53',
    },
    chipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    chip: {
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D8C9B0',
        backgroundColor: '#FAF6EE',
    },
    chipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    chipActiveGold: {
        backgroundColor: '#A78350',
        borderColor: '#A78350',
    },
    chipText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#4B4035',
    },
    chipTextActive: {
        color: '#FBF8F3',
    },
    clearLink: {
        alignSelf: 'flex-start',
    },
    clearLinkText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8D6A35',
        textDecorationLine: 'underline',
    },
    countBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    countText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#6E6254',
    },
    centerBox: {
        paddingVertical: 64,
        alignItems: 'center',
    },
    emptyBox: {
        paddingVertical: 56,
        paddingHorizontal: 20,
        backgroundColor: '#FFFDF9',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2D4BC',
        alignItems: 'center',
        gap: 12,
    },
    emptyIcon: {
        fontSize: 28,
        color: '#C8A870',
    },
    emptyTitle: {
        fontSize: 14,
        color: '#5C5043',
        textAlign: 'center',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 18,
    },
    card: {
        backgroundColor: '#FFFDF9',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2D4BC',
        overflow: 'hidden',
    },
    mediaBox: {
        width: '100%',
        aspectRatio: 4 / 5,
        backgroundColor: '#171411',
        position: 'relative',
    },
    badgeOverlay: {
        position: 'absolute',
        top: 10,
        left: 10,
        right: 10,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 6,
    },
    darkPill: {
        backgroundColor: 'rgba(23, 20, 17, 0.82)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
    },
    darkPillText: {
        color: '#FBF8F3',
        fontSize: 11,
        fontWeight: '700',
    },
    cardBody: {
        padding: 14,
        gap: 5,
    },
    cardMeta: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.9,
        color: '#8D6A35',
        textTransform: 'uppercase',
    },
    cardTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#171411',
        lineHeight: 22,
    },
    cardDesc: {
        fontSize: 12,
        lineHeight: 18,
        color: '#5C5043',
    },
    paletteStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 5,
        marginTop: 4,
    },
    paletteTag: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E5125',
        backgroundColor: '#F3EBDD',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
    },
    paginationRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 14,
        paddingTop: 10,
    },
});
