// ==============================================================================
// ATELIER DIGITAL — MODAL SELECTOR EDITORIAL PARA CAMPAÑAS M15 (LEGADO + JOURNAL)
// Archivo: src/components/campaigns/CampaignContentPickerModal.tsx
// ==============================================================================
// Permite buscar, filtrar y paginar piezas validadas de Legado (Archivo Histórico)
// y publicaciones/eventos de The Journal con vista previa visual 100% responsive.
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    ImageSourcePropType,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import {
    fetchPublicBrandArchive,
    PublicBrandArchiveEntry,
    PublicBrandArchiveFacets,
} from '../../services/publicBrandArchiveService';
import { typography } from '../../theme/typography';
import { EditorialCategory, EditorialEvent, EditorialPost } from '../../types/editorial';
import {
    resolveEditorialImagePublicUrl,
    resolveEditorialImageSource,
} from '../../utils/editorialHelpers';

export type ContentPickerSourceTab = 'legado' | 'journal_events' | 'journal_posts';

export interface CampaignContentPickerModalProps {
    visible: boolean;
    initialTab: ContentPickerSourceTab;
    journalPosts: EditorialPost[];
    journalEvents: EditorialEvent[];
    onClose: () => void;
    onSelectArchiveEntry: (entry: PublicBrandArchiveEntry) => void;
    onSelectJournalPost: (post: EditorialPost) => void;
    onSelectJournalEvent: (ev: EditorialEvent) => void;
}

const PAGE_SIZE = 9;

const JOURNAL_CATEGORY_LABELS: Record<EditorialCategory | 'all', string> = {
    all: 'Todas',
    runway_events: 'Pasarelas & Eventos',
    press_interviews: 'Prensa & Entrevistas',
    collections_launches: 'Colecciones',
    backstage_experiences: 'Backstage & Maison',
    awards_trajectory: 'Premios & Trayectoria',
    vip_privileges: 'Privilegios VIP',
};

const LOCAL_EDITORIAL_PUBLIC_EMAIL_URLS: Record<string, string> = {
    'local:journal/navidad-2026':
        'https://www.bykatherinecarroll.com/editorial/navidad-2026-katherine-carroll.jpg',
    'local:runway7/save-the-date-courtyard':
        'https://www.bykatherinecarroll.com/editorial/runway7/save-the-date-courtyard.jpg',
    'local:runway7/buy-tickets-sunset-sand':
        'https://www.bykatherinecarroll.com/editorial/runway7/buy-tickets-sunset-sand.jpg',
    'local:runway7/save-the-date-atelier-lace':
        'https://www.bykatherinecarroll.com/editorial/runway7/save-the-date-atelier-lace.jpg',
    'local:runway7/watch-nyfw-live-tropical':
        'https://www.bykatherinecarroll.com/editorial/runway7/watch-nyfw-live-tropical.jpg',
    'local:runway7/buy-tickets-silver-gala':
        'https://www.bykatherinecarroll.com/editorial/runway7/buy-tickets-silver-gala.jpg',
};

export function resolveArchiveCoverImageUrl(entry: PublicBrandArchiveEntry): string | null {
    const imgs = (entry.media || []).filter((m) => m.media_type === 'image' && Boolean(m.public_url));
    if (imgs.length === 0) return null;
    const cover = imgs.find((m) => m.is_cover) || imgs[0];
    return cover?.public_url || null;
}

export function resolveEditorialEmailHttpsUrl(path?: string | null): string | null {
    const clean = (path || '').trim();
    if (!clean) return null;
    if (LOCAL_EDITORIAL_PUBLIC_EMAIL_URLS[clean]) {
        return LOCAL_EDITORIAL_PUBLIC_EMAIL_URLS[clean];
    }
    return resolveEditorialImagePublicUrl(clean) || null;
}

export function resolveEditorialPreviewSource(path?: string | null): ImageSourcePropType | null {
    return resolveEditorialImageSource(path);
}

export function resolveJournalPostCoverUrl(post: EditorialPost): string | null {
    return resolveEditorialEmailHttpsUrl(post.cover_image_path);
}

export const CampaignContentPickerModal: React.FC<CampaignContentPickerModalProps> = ({
    visible,
    initialTab,
    journalPosts,
    journalEvents,
    onClose,
    onSelectArchiveEntry,
    onSelectJournalPost,
    onSelectJournalEvent,
}) => {
    const { width } = useWindowDimensions();
    const isMobile = width < 640;
    const isDesktop = width >= 1024;
    const colWidthStyle = isDesktop ? s.cardCol3 : isMobile ? s.cardCol1 : s.cardCol2;

    const [sourceTab, setSourceTab] = useState<ContentPickerSourceTab>(initialTab);
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);

    // Legado state (Opción 1: por defecto todas las Validadas 'mode_b', con toggle a Solo /legado 'mode_a')
    const [onlyPublicModeA, setOnlyPublicModeA] = useState(false);
    const [onlyWithPhoto, setOnlyWithPhoto] = useState(true);
    const [yearFilter, setYearFilter] = useState<number | null>(null);
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
    const [collectionFilter, setCollectionFilter] = useState<string | null>(null);
    const [archiveLoading, setArchiveLoading] = useState(false);
    const [archiveError, setArchiveError] = useState<string | null>(null);
    const [archiveItems, setArchiveItems] = useState<PublicBrandArchiveEntry[]>([]);
    const [archiveFacets, setArchiveFacets] = useState<PublicBrandArchiveFacets>({
        years: [],
        categories: [],
        collections: [],
    });

    // Journal posts category filter
    const [journalCatFilter, setJournalCatFilter] = useState<EditorialCategory | 'all'>('all');

    // Sincronizar pestaña inicial al abrir el modal
    useEffect(() => {
        if (!visible) return;
        let active = true;
        Promise.resolve().then(() => {
            if (!active) return;
            setSourceTab(initialTab);
            setPage(1);
        });
        return () => {
            active = false;
        };
    }, [visible, initialTab]);

    // Cargar piezas validadas de Legado cuando se abre o cambia modo A/B
    useEffect(() => {
        if (!visible) return;
        let active = true;
        Promise.resolve().then(() => {
            if (active) {
                setArchiveLoading(true);
                setArchiveError(null);
            }
        });
        fetchPublicBrandArchive({
            mode: onlyPublicModeA ? 'mode_a' : 'mode_b',
            includeVideos: true,
            sortDir: 'desc',
            limit: 240,
            offset: 0,
        })
            .then((res) => {
                if (!active) return;
                if (res.error) {
                    setArchiveError(res.error);
                }
                setArchiveItems(res.items || []);
                setArchiveFacets(res.facets || { years: [], categories: [], collections: [] });
            })
            .catch((err: any) => {
                if (active) setArchiveError(err?.message || 'No se pudo cargar Legado.');
            })
            .finally(() => {
                if (active) setArchiveLoading(false);
            });
        return () => {
            active = false;
        };
    }, [visible, onlyPublicModeA]);

    const normalizedSearch = searchQuery.trim().toLowerCase();

    const filteredArchive = useMemo(() => {
        return archiveItems.filter((item) => {
            const hasPhoto = Boolean(resolveArchiveCoverImageUrl(item));
            if (onlyWithPhoto && !hasPhoto) return false;
            if (yearFilter !== null && item.archive_year !== yearFilter) return false;
            if (categoryFilter && item.category !== categoryFilter) return false;
            if (collectionFilter && item.collection_name !== collectionFilter) return false;
            if (normalizedSearch) {
                const hay = [
                    item.title,
                    item.design_name,
                    item.collection_name,
                    item.category,
                    item.concept,
                    item.editorial_description,
                    item.original_caption,
                    item.archive_year ? String(item.archive_year) : '',
                    ...(item.tags || []),
                    ...(item.color_palette || []),
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(normalizedSearch)) return false;
            }
            return true;
        });
    }, [archiveItems, onlyWithPhoto, yearFilter, categoryFilter, collectionFilter, normalizedSearch]);

    const filteredEvents = useMemo(() => {
        if (!normalizedSearch) return journalEvents;
        return journalEvents.filter((ev) => {
            const hay = `${ev.title_es} ${ev.summary_es} ${ev.location_name || ''} ${ev.collection_name || ''} ${ev.content_es || ''}`.toLowerCase();
            return hay.includes(normalizedSearch);
        });
    }, [journalEvents, normalizedSearch]);

    const filteredPosts = useMemo(() => {
        return journalPosts.filter((p) => {
            if (journalCatFilter !== 'all' && p.category !== journalCatFilter) return false;
            if (!normalizedSearch) return true;
            const hay = `${p.title_es} ${p.summary_es} ${p.content_es || ''} ${p.slug || ''}`.toLowerCase();
            return hay.includes(normalizedSearch);
        });
    }, [journalPosts, journalCatFilter, normalizedSearch]);

    const totalCurrentItems =
        sourceTab === 'legado'
            ? filteredArchive.length
            : sourceTab === 'journal_events'
            ? filteredEvents.length
            : filteredPosts.length;

    const totalPages = Math.max(1, Math.ceil(totalCurrentItems / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * PAGE_SIZE;

    const pagedArchive = useMemo(
        () => filteredArchive.slice(startIdx, startIdx + PAGE_SIZE),
        [filteredArchive, startIdx],
    );
    const pagedEvents = useMemo(
        () => filteredEvents.slice(startIdx, startIdx + PAGE_SIZE),
        [filteredEvents, startIdx],
    );
    const pagedPosts = useMemo(
        () => filteredPosts.slice(startIdx, startIdx + PAGE_SIZE),
        [filteredPosts, startIdx],
    );

    const hasActiveFilters =
        Boolean(normalizedSearch) ||
        yearFilter !== null ||
        Boolean(categoryFilter) ||
        Boolean(collectionFilter) ||
        onlyPublicModeA ||
        !onlyWithPhoto ||
        journalCatFilter !== 'all';

    const clearAllFilters = () => {
        setSearchQuery('');
        setYearFilter(null);
        setCategoryFilter(null);
        setCollectionFilter(null);
        setOnlyPublicModeA(false);
        setOnlyWithPhoto(true);
        setJournalCatFilter('all');
        setPage(1);
    };

    const switchTab = (next: ContentPickerSourceTab) => {
        setSourceTab(next);
        setPage(1);
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={s.overlay}>
                <View style={[s.sheet, isMobile && s.sheetMobile]}>
                    {/* CABECERA OBSIDIANA */}
                    <View style={s.header}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={s.eyebrow}>✦ BIBLIOTECA EDITORIAL DEL ATELIER</Text>
                            <Text style={s.title}>Importar contenido para tu campaña</Text>
                        </View>
                        <TouchableOpacity style={s.closeBtn} onPress={onClose} activeOpacity={0.8}>
                            <Text style={s.closeBtnText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* PESTAÑAS DE ORIGEN */}
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={s.tabsBar}
                        contentContainerStyle={s.tabsContent}
                    >
                        <TouchableOpacity
                            style={[s.tabBtn, sourceTab === 'legado' && s.tabBtnActive]}
                            onPress={() => switchTab('legado')}
                        >
                            <Text style={[s.tabBtnText, sourceTab === 'legado' && s.tabBtnTextActive]}>
                                🏛 Legado ({filteredArchive.length})
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[s.tabBtn, sourceTab === 'journal_posts' && s.tabBtnActive]}
                            onPress={() => switchTab('journal_posts')}
                        >
                            <Text
                                style={[
                                    s.tabBtnText,
                                    sourceTab === 'journal_posts' && s.tabBtnTextActive,
                                ]}
                            >
                                📰 Noticias & Prensa ({filteredPosts.length})
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[s.tabBtn, sourceTab === 'journal_events' && s.tabBtnActive]}
                            onPress={() => switchTab('journal_events')}
                        >
                            <Text
                                style={[
                                    s.tabBtnText,
                                    sourceTab === 'journal_events' && s.tabBtnTextActive,
                                ]}
                            >
                                ✦ Eventos Journal ({filteredEvents.length})
                            </Text>
                        </TouchableOpacity>
                    </ScrollView>

                    {/* BUSCADOR + FILTROS RESPONSIVE */}
                    <View style={s.filtersZone}>
                        <View style={s.searchRow}>
                            <TextInput
                                style={s.searchInput}
                                placeholder={
                                    sourceTab === 'legado'
                                        ? 'Buscar en Legado por título, colección, categoría, color o año...'
                                        : 'Buscar en The Journal por título, tema o etiqueta...'
                                }
                                placeholderTextColor="#8B7E70"
                                value={searchQuery}
                                onChangeText={(v) => {
                                    setSearchQuery(v);
                                    setPage(1);
                                }}
                            />
                            {hasActiveFilters && (
                                <TouchableOpacity style={s.clearBtn} onPress={clearAllFilters}>
                                    <Text style={s.clearBtnText}>✕ Limpiar</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        {sourceTab === 'legado' && (
                            <View style={{ gap: 8 }}>
                                {/* Toggles de calidad para email */}
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={s.filterChipsRow}
                                >
                                    <TouchableOpacity
                                        style={[s.chip, onlyWithPhoto && s.chipGoldActive]}
                                        onPress={() => {
                                            setOnlyWithPhoto(!onlyWithPhoto);
                                            setPage(1);
                                        }}
                                    >
                                        <Text
                                            style={[
                                                s.chipText,
                                                onlyWithPhoto && s.chipGoldActiveText,
                                            ]}
                                        >
                                            {onlyWithPhoto ? '✓ ' : ''}Solo con foto (ideal email)
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[s.chip, onlyPublicModeA && s.chipDarkActive]}
                                        onPress={() => {
                                            setOnlyPublicModeA(!onlyPublicModeA);
                                            setPage(1);
                                        }}
                                    >
                                        <Text
                                            style={[
                                                s.chipText,
                                                onlyPublicModeA && s.chipDarkActiveText,
                                            ]}
                                        >
                                            {onlyPublicModeA
                                                ? '✓ Solo publicadas en /legado (Modo A)'
                                                : 'Todas las Validadas (Modo B)'}
                                        </Text>
                                    </TouchableOpacity>

                                    {archiveFacets.years.map((yr) => {
                                        const active = yearFilter === yr;
                                        return (
                                            <TouchableOpacity
                                                key={yr}
                                                style={[s.chip, active && s.chipDarkActive]}
                                                onPress={() => {
                                                    setYearFilter(active ? null : yr);
                                                    setPage(1);
                                                }}
                                            >
                                                <Text
                                                    style={[
                                                        s.chipText,
                                                        active && s.chipDarkActiveText,
                                                    ]}
                                                >
                                                    {yr}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>

                                {(archiveFacets.categories.length > 0 ||
                                    archiveFacets.collections.length > 0) && (
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={s.filterChipsRow}
                                    >
                                        {archiveFacets.categories.map((cat) => {
                                            const active = categoryFilter === cat;
                                            return (
                                                <TouchableOpacity
                                                    key={`cat-${cat}`}
                                                    style={[s.chip, active && s.chipDarkActive]}
                                                    onPress={() => {
                                                        setCategoryFilter(active ? null : cat);
                                                        setPage(1);
                                                    }}
                                                >
                                                    <Text
                                                        style={[
                                                            s.chipText,
                                                            active && s.chipDarkActiveText,
                                                        ]}
                                                    >
                                                        🏷 {cat}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                        {archiveFacets.collections.map((col) => {
                                            const active = collectionFilter === col;
                                            return (
                                                <TouchableOpacity
                                                    key={`col-${col}`}
                                                    style={[s.chip, active && s.chipGoldActive]}
                                                    onPress={() => {
                                                        setCollectionFilter(active ? null : col);
                                                        setPage(1);
                                                    }}
                                                >
                                                    <Text
                                                        style={[
                                                            s.chipText,
                                                            active && s.chipGoldActiveText,
                                                        ]}
                                                    >
                                                        ✦ {col}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                )}
                            </View>
                        )}

                        {sourceTab === 'journal_posts' && (
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={s.filterChipsRow}
                            >
                                {(Object.keys(JOURNAL_CATEGORY_LABELS) as (EditorialCategory | 'all')[]).map(
                                    (cat) => {
                                        const active = journalCatFilter === cat;
                                        return (
                                            <TouchableOpacity
                                                key={cat}
                                                style={[s.chip, active && s.chipDarkActive]}
                                                onPress={() => {
                                                    setJournalCatFilter(cat);
                                                    setPage(1);
                                                }}
                                            >
                                                <Text
                                                    style={[
                                                        s.chipText,
                                                        active && s.chipDarkActiveText,
                                                    ]}
                                                >
                                                    {JOURNAL_CATEGORY_LABELS[cat]}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    },
                                )}
                            </ScrollView>
                        )}
                    </View>

                    {/* LISTADO DE TARJETAS CON SCROLL */}
                    <ScrollView
                        style={s.bodyScroll}
                        contentContainerStyle={s.bodyContent}
                        showsVerticalScrollIndicator
                    >
                        {sourceTab === 'legado' && archiveLoading ? (
                            <View style={s.centerBox}>
                                <ActivityIndicator size="large" color="#B58E52" />
                                <Text style={s.centerHint}>
                                    Cargando piezas validadas de Legado...
                                </Text>
                            </View>
                        ) : sourceTab === 'legado' && archiveError ? (
                            <View style={s.centerBox}>
                                <Text style={s.errorText}>⚠ {archiveError}</Text>
                            </View>
                        ) : totalCurrentItems === 0 ? (
                            <View style={s.centerBox}>
                                <Text style={s.emptyTitle}>Sin resultados con estos filtros</Text>
                                <Text style={s.centerHint}>
                                    {sourceTab === 'legado'
                                        ? 'Recuerda que solo se muestran piezas en estado "Validado" para proteger tus envíos. Prueba limpiar filtros o validar piezas en Archivo Histórico.'
                                        : 'Intenta con otra palabra clave o limpia los filtros activos.'}
                                </Text>
                                {hasActiveFilters && (
                                    <TouchableOpacity
                                        style={[s.selectBtn, { marginTop: 10, paddingHorizontal: 18 }]}
                                        onPress={clearAllFilters}
                                    >
                                        <Text style={s.selectBtnText}>Restablecer filtros</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        ) : (
                            <View style={s.grid}>
                                {sourceTab === 'legado' &&
                                    pagedArchive.map((item) => {
                                        const imgUrl = resolveArchiveCoverImageUrl(item);
                                        const hasVideoOnly =
                                            !imgUrl && (item.media || []).some((m) => m.media_type === 'video');
                                        const subtitle =
                                            item.editorial_description ||
                                            item.concept ||
                                            item.original_caption ||
                                            'Pieza curada del archivo histórico By Katherine Carroll.';
                                        return (
                                            <View key={item.id} style={[s.cardWrap, colWidthStyle]}>
                                                <View style={s.itemCard}>
                                                    <View style={s.thumbBox}>
                                                        {imgUrl ? (
                                                            <Image
                                                                source={{ uri: imgUrl }}
                                                                style={s.thumbImg}
                                                                resizeMode="cover"
                                                            />
                                                        ) : (
                                                            <View style={s.thumbFallback}>
                                                                <Text style={s.thumbFallbackIcon}>
                                                                    {hasVideoOnly ? '🎬' : '🏛'}
                                                                </Text>
                                                                <Text style={s.thumbFallbackLabel}>
                                                                    {hasVideoOnly
                                                                        ? 'Solo Reel / Video'
                                                                        : 'Sin fotografía'}
                                                                </Text>
                                                            </View>
                                                        )}
                                                        <View style={s.thumbBadges}>
                                                            {item.archive_year ? (
                                                                <View style={s.badgeDark}>
                                                                    <Text style={s.badgeDarkText}>
                                                                        {item.archive_year}
                                                                    </Text>
                                                                </View>
                                                            ) : null}
                                                            {hasVideoOnly ? (
                                                                <View style={s.badgeWarn}>
                                                                    <Text style={s.badgeWarnText}>
                                                                        Sin foto fija
                                                                    </Text>
                                                                </View>
                                                            ) : null}
                                                        </View>
                                                    </View>

                                                    <View style={s.cardBody}>
                                                        <Text style={s.cardMeta} numberOfLines={1}>
                                                            {[item.category, item.collection_name]
                                                                .filter(Boolean)
                                                                .join(' · ') || 'Archivo & Legado'}
                                                        </Text>
                                                        <Text style={s.cardTitle} numberOfLines={2}>
                                                            {item.design_name || item.title}
                                                        </Text>
                                                        <Text style={s.cardExcerpt} numberOfLines={2}>
                                                            {subtitle}
                                                        </Text>
                                                        <TouchableOpacity
                                                            style={s.selectBtn}
                                                            activeOpacity={0.85}
                                                            onPress={() => {
                                                                onSelectArchiveEntry(item);
                                                                onClose();
                                                            }}
                                                        >
                                                            <Text style={s.selectBtnText}>
                                                                Usar en campaña →
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            </View>
                                        );
                                    })}

                                {sourceTab === 'journal_posts' &&
                                    pagedPosts.map((post) => {
                                        const imgSource = resolveEditorialPreviewSource(post.cover_image_path);
                                        return (
                                            <View key={post.id} style={[s.cardWrap, colWidthStyle]}>
                                                <View style={s.itemCard}>
                                                    <View style={[s.thumbBox, s.thumbBoxPoster]}>
                                                        {imgSource ? (
                                                            <Image
                                                                source={imgSource}
                                                                style={s.thumbImg}
                                                                resizeMode="contain"
                                                            />
                                                        ) : (
                                                            <View style={s.thumbFallback}>
                                                                <Text style={s.thumbFallbackIcon}>📰</Text>
                                                                <Text style={s.thumbFallbackLabel}>
                                                                    The Journal
                                                                </Text>
                                                            </View>
                                                        )}
                                                        <View style={s.thumbBadges}>
                                                            <View style={s.badgeDark}>
                                                                <Text style={s.badgeDarkText}>
                                                                    {JOURNAL_CATEGORY_LABELS[post.category] ||
                                                                        'Journal'}
                                                                </Text>
                                                            </View>
                                                        </View>
                                                    </View>
                                                    <View style={s.cardBody}>
                                                        <Text style={s.cardMeta} numberOfLines={1}>
                                                            The Journal · {post.published_date?.slice(0, 10) || 'Editorial'}
                                                        </Text>
                                                        <Text style={s.cardTitle} numberOfLines={2}>
                                                            {post.title_es}
                                                        </Text>
                                                        <Text style={s.cardExcerpt} numberOfLines={2}>
                                                            {post.summary_es}
                                                        </Text>
                                                        <TouchableOpacity
                                                            style={s.selectBtn}
                                                            activeOpacity={0.85}
                                                            onPress={() => {
                                                                onSelectJournalPost(post);
                                                                onClose();
                                                            }}
                                                        >
                                                            <Text style={s.selectBtnText}>
                                                                Usar en campaña →
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            </View>
                                        );
                                    })}

                                {sourceTab === 'journal_events' &&
                                    pagedEvents.map((ev) => {
                                        const imgSource = resolveEditorialPreviewSource(ev.hero_image_path);
                                        return (
                                            <View key={ev.id} style={[s.cardWrap, colWidthStyle]}>
                                                <View style={s.itemCard}>
                                                    <View style={[s.thumbBox, s.thumbBoxPoster]}>
                                                        {imgSource ? (
                                                            <Image
                                                                source={imgSource}
                                                                style={s.thumbImg}
                                                                resizeMode="contain"
                                                            />
                                                        ) : (
                                                            <View style={s.thumbFallback}>
                                                                <Text style={s.thumbFallbackIcon}>✦</Text>
                                                                <Text style={s.thumbFallbackLabel}>
                                                                    Evento Atelier
                                                                </Text>
                                                            </View>
                                                        )}
                                                        <View style={s.thumbBadges}>
                                                            <View style={s.badgeDark}>
                                                                <Text style={s.badgeDarkText}>
                                                                    {ev.event_date?.slice(0, 10) || ev.event_time_label || 'Evento'}
                                                                </Text>
                                                            </View>
                                                        </View>
                                                    </View>
                                                    <View style={s.cardBody}>
                                                        <Text style={s.cardMeta} numberOfLines={1}>
                                                            {ev.location_name || 'Evento Oficial · The Journal'}
                                                        </Text>
                                                        <Text style={s.cardTitle} numberOfLines={2}>
                                                            {ev.title_es}
                                                        </Text>
                                                        <Text style={s.cardExcerpt} numberOfLines={2}>
                                                            {ev.summary_es}
                                                        </Text>
                                                        <TouchableOpacity
                                                            style={s.selectBtn}
                                                            activeOpacity={0.85}
                                                            onPress={() => {
                                                                onSelectJournalEvent(ev);
                                                                onClose();
                                                            }}
                                                        >
                                                            <Text style={s.selectBtnText}>
                                                                Usar en campaña →
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            </View>
                                        );
                                    })}
                            </View>
                        )}
                    </ScrollView>

                    {/* PIE CON PAGINACIÓN */}
                    <View style={s.footer}>
                        <Text style={s.footerCount}>
                            Mostrando{' '}
                            {totalCurrentItems === 0
                                ? '0'
                                : `${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, totalCurrentItems)}`}{' '}
                            de {totalCurrentItems}
                        </Text>
                        <View style={s.pagerBtns}>
                            <TouchableOpacity
                                style={[s.pagerBtn, safePage <= 1 && s.pagerBtnDisabled]}
                                disabled={safePage <= 1}
                                onPress={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                <Text style={s.pagerBtnText}>← Anterior</Text>
                            </TouchableOpacity>
                            <Text style={s.pagerInfo}>
                                Pág. {safePage} / {totalPages}
                            </Text>
                            <TouchableOpacity
                                style={[s.pagerBtn, safePage >= totalPages && s.pagerBtnDisabled]}
                                disabled={safePage >= totalPages}
                                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                            >
                                <Text style={s.pagerBtnText}>Siguiente →</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const s = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.76)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    sheet: {
        width: '100%',
        maxWidth: 980,
        maxHeight: '90%',
        backgroundColor: '#FAF7F2',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#C8A870',
        overflow: 'hidden',
    },
    sheetMobile: {
        maxHeight: '94%',
        borderRadius: 12,
    },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 2,
        borderBottomColor: '#C8A870',
    },
    eyebrow: {
        color: '#C8A870',
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.4,
    },
    title: {
        color: '#FAF6EE',
        fontSize: 18,
        fontWeight: '700',
        fontFamily: typography.serif,
        marginTop: 2,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#2B251F',
        borderWidth: 1,
        borderColor: '#564736',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: { color: '#FAF6EE', fontSize: 14, fontWeight: '700' },
    tabsBar: {
        backgroundColor: '#F3ECE0',
        borderBottomWidth: 1,
        borderBottomColor: '#E2D4BC',
        flexGrow: 0,
    },
    tabsContent: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        gap: 8,
        flexDirection: 'row',
    },
    tabBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    tabBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#C8A870',
    },
    tabBtnText: { color: '#4A4036', fontSize: 12, fontWeight: '700' },
    tabBtnTextActive: { color: '#F5E7CE' },
    filtersZone: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#FFFDF9',
        borderBottomWidth: 1,
        borderBottomColor: '#EAE0D0',
        gap: 8,
    },
    searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    searchInput: {
        flex: 1,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#D9C8AE',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13,
        color: '#171411',
    },
    clearBtn: {
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E5B4AE',
        backgroundColor: '#FDF3F2',
    },
    clearBtnText: { color: '#9D3B32', fontSize: 12, fontWeight: '700' },
    filterChipsRow: {
        flexDirection: 'row',
        gap: 6,
        paddingVertical: 2,
    },
    chip: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D9C8AE',
        backgroundColor: '#FAF7F2',
    },
    chipDarkActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    chipGoldActive: {
        backgroundColor: '#C8A870',
        borderColor: '#9E7B42',
    },
    chipText: { fontSize: 11.5, fontWeight: '700', color: '#4A4036' },
    chipDarkActiveText: { color: '#FAF6EE' },
    chipGoldActiveText: { color: '#171411' },
    bodyScroll: { flex: 1 },
    bodyContent: { padding: 14 },
    centerBox: {
        paddingVertical: 48,
        paddingHorizontal: 20,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    emptyTitle: { fontSize: 15, fontWeight: '700', color: '#171411', fontFamily: typography.serif },
    centerHint: { fontSize: 12.5, color: '#6E6359', textAlign: 'center', maxWidth: 420, lineHeight: 18 },
    errorText: { fontSize: 13, color: '#9C1C28', fontWeight: '600', textAlign: 'center' },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: -6,
    },
    cardWrap: { paddingHorizontal: 6, marginBottom: 12 },
    cardCol1: { width: '100%' },
    cardCol2: { width: '50%' },
    cardCol3: { width: '33.3333%' },
    itemCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E5DAC8',
        overflow: 'hidden',
        flex: 1,
    },
    thumbBox: {
        height: 148,
        backgroundColor: '#F3ECE1',
        position: 'relative',
    },
    thumbBoxPoster: {
        height: 196,
        backgroundColor: '#EFE7DA',
        paddingVertical: 6,
    },
    thumbImg: { width: '100%', height: '100%' },
    thumbFallback: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
    },
    thumbFallbackIcon: { fontSize: 24 },
    thumbFallbackLabel: { fontSize: 11, color: '#6E6359', fontWeight: '700' },
    thumbBadges: {
        position: 'absolute',
        top: 8,
        left: 8,
        right: 8,
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 6,
    },
    badgeDark: {
        backgroundColor: 'rgba(23, 20, 17, 0.86)',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    badgeDarkText: { color: '#F5E7CE', fontSize: 10.5, fontWeight: '700' },
    badgeWarn: {
        backgroundColor: '#FDF3D7',
        borderWidth: 1,
        borderColor: '#E5C36B',
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
    },
    badgeWarnText: { color: '#7D5710', fontSize: 10, fontWeight: '700' },
    cardBody: { padding: 11, gap: 5, flex: 1, justifyContent: 'space-between' },
    cardMeta: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#8D6A35',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    cardTitle: {
        fontSize: 13.5,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
        lineHeight: 18,
    },
    cardExcerpt: { fontSize: 11.5, color: '#5A4F44', lineHeight: 16 },
    selectBtn: {
        marginTop: 6,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 8,
        paddingVertical: 8,
        alignItems: 'center',
    },
    selectBtnText: { color: '#F5E7CE', fontSize: 11.5, fontWeight: '800' },
    footer: {
        backgroundColor: '#F3ECE0',
        borderTopWidth: 1,
        borderTopColor: '#E2D4BC',
        paddingHorizontal: 16,
        paddingVertical: 10,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    footerCount: { fontSize: 12, fontWeight: '700', color: '#5A4F44' },
    pagerBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pagerBtn: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    pagerBtnDisabled: { opacity: 0.45 },
    pagerBtnText: { fontSize: 11.5, fontWeight: '700', color: '#171411' },
    pagerInfo: { fontSize: 12, fontWeight: '700', color: '#4A4036' },
});
