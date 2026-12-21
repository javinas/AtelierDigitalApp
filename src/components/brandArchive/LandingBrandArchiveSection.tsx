// ==============================================================================
// ATELIER DIGITAL — CÁPSULA EDITORIAL: ARCHIVO HISTÓRICO EN LANDING PAGE
// Archivo: src/components/brandArchive/LandingBrandArchiveSection.tsx
// ==============================================================================
// Implementa la combinación Opción 1 + Opción 2:
//   · Cápsula curada de N piezas validadas (default Modo A, máx. configurable)
//   · Cintillo de etapas/períodos filtrables al vuelo
//   · Modal Ficha de Museo interactivo
//   · Botón "Explorar Archivo Completo →" hacia la ruta pública /legado
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import {
    fetchPublicBrandArchive,
    PublicBrandArchiveEntry,
    PublicBrandArchivePeriod,
} from '../../services/publicBrandArchiveService';
import { LandingBrandArchiveConfig } from '../../types/landingConfig';
import { typography } from '../../theme/typography';
import { PublicArchiveMuseumModal } from './PublicArchiveMuseumModal';

interface LandingBrandArchiveSectionProps {
    config: LandingBrandArchiveConfig;
    isEn: boolean;
}

export function renderPublicArchiveCoverMedia(entry: PublicBrandArchiveEntry) {
    const firstImage = entry.media.find((m) => m.media_type === 'image' && Boolean(m.public_url));
    const coverItem = firstImage || entry.media.find((m) => Boolean(m.public_url)) || null;

    if (coverItem?.media_type === 'video' && coverItem.public_url) {
        if (Platform.OS === 'web') {
            return React.createElement('video', {
                src: `${coverItem.public_url}#t=0.1`,
                preload: 'metadata',
                muted: true,
                playsInline: true,
                style: {
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                },
            });
        }
        return (
            <View style={styles.mediaFallback}>
                <Text style={{ fontSize: 28 }}>🎬</Text>
            </View>
        );
    }

    if (coverItem?.public_url) {
        return (
            <Image
                source={{ uri: coverItem.public_url }}
                style={styles.cardImg}
                resizeMode="cover"
            />
        );
    }

    return (
        <View style={styles.mediaFallback}>
            <Text style={{ fontSize: 26, color: '#C8A870' }}>✦</Text>
        </View>
    );
}

export const LandingBrandArchiveSection: React.FC<LandingBrandArchiveSectionProps> = ({
    config,
    isEn,
}) => {
    const { width } = useWindowDimensions();
    const isMobile = width < 640;
    const isTablet = width >= 640 && width < 1024;
    const isWide = width >= 1360;

    const [loading, setLoading] = useState(true);
    const [items, setItems] = useState<PublicBrandArchiveEntry[]>([]);
    const [periods, setPeriods] = useState<PublicBrandArchivePeriod[]>([]);
    const [totalCount, setTotalCount] = useState(0);
    const [activePeriodSlug, setActivePeriodSlug] = useState<string | null>(null);
    const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

    useEffect(() => {
        let active = true;
        fetchPublicBrandArchive({
            mode: config.filter_mode,
            includeVideos: config.include_videos,
            periodSlug: activePeriodSlug,
            sortDir: config.sort_dir,
            limit: config.landing_limit || 6,
            offset: 0,
        }).then((res) => {
            if (!active) return;
            setItems(res.items);
            setPeriods(res.periods);
            setTotalCount(res.total_count);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [activePeriodSlug, config.filter_mode, config.include_videos, config.landing_limit, config.sort_dir]);

    const cardWidth = useMemo(() => {
        if (isMobile) return '100%' as const;
        if (isTablet) return '48.4%' as const;
        if (isWide && config.landing_limit >= 8) return '23.8%' as const;
        return '31.9%' as const;
    }, [config.landing_limit, isMobile, isTablet, isWide]);

    // Si no hay piezas validadas ni períodos y ya terminó de cargar, no ensuciar la landing
    if (!loading && totalCount === 0 && !activePeriodSlug) {
        return null;
    }

    const activeEntry = selectedIdx !== null ? items[selectedIdx] || null : null;

    return (
        <View style={styles.section}>
            <View style={styles.container}>
                {/* Cabecera editorial */}
                <View style={styles.header}>
                    <Text style={styles.overline}>
                        {isEn ? config.overline_en : config.overline_es}
                    </Text>
                    <Text style={[styles.title, isMobile && styles.titleMobile]}>
                        {isEn ? config.title_en : config.title_es}
                    </Text>
                    <Text style={styles.subtitle}>
                        {isEn ? config.subtitle_en : config.subtitle_es}
                    </Text>
                </View>

                {/* Cintillo de Etapas Configurables */}
                {config.show_period_filters !== false && periods.length > 0 && (
                    <View style={styles.periodStrip}>
                        <TouchableOpacity
                            style={[
                                styles.periodChip,
                                activePeriodSlug === null && styles.periodChipActive,
                            ]}
                            onPress={() => setActivePeriodSlug(null)}
                        >
                            <Text
                                style={[
                                    styles.periodChipText,
                                    activePeriodSlug === null && styles.periodChipTextActive,
                                ]}
                            >
                                {isEn ? 'All Eras' : 'Toda la Trayectoria'}
                            </Text>
                        </TouchableOpacity>
                        {periods.map((p) => {
                            const active = activePeriodSlug === p.slug;
                            return (
                                <TouchableOpacity
                                    key={p.slug}
                                    style={[styles.periodChip, active && styles.periodChipActive]}
                                    onPress={() => setActivePeriodSlug(active ? null : p.slug)}
                                >
                                    <Text
                                        style={[
                                            styles.periodChipText,
                                            active && styles.periodChipTextActive,
                                        ]}
                                    >
                                        {p.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}

                {/* Grilla Curada */}
                {loading ? (
                    <View style={styles.loadingWrap}>
                        <ActivityIndicator size="small" color="#A78350" />
                    </View>
                ) : items.length === 0 ? (
                    <Text style={styles.emptyText}>
                        {isEn ? config.empty_note_en : config.empty_note_es}
                    </Text>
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
                                            {config.show_year && yearText ? (
                                                <View style={styles.darkPill}>
                                                    <Text style={styles.darkPillText}>{yearText}</Text>
                                                </View>
                                            ) : null}
                                            {hasVideo && (
                                                <View style={styles.darkPill}>
                                                    <Text style={styles.darkPillText}>🎬 Reel</Text>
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
                                        {(config.show_collection && item.collection_name) ||
                                        (config.show_category && item.category) ? (
                                            <Text style={styles.cardMeta} numberOfLines={1}>
                                                {[
                                                    config.show_collection ? item.collection_name : null,
                                                    config.show_category ? item.category : null,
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
                                                rawDesc.toLowerCase() === item.title.trim().toLowerCase();
                                            if (!config.show_description || !rawDesc || isSameAsTitle) {
                                                return null;
                                            }
                                            return (
                                                <Text style={styles.cardDesc} numberOfLines={2}>
                                                    {rawDesc}
                                                </Text>
                                            );
                                        })()}
                                        {config.show_palette && item.color_palette.length > 0 && (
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

                {/* CTA hacia página pública dedicada /legado */}
                <View style={styles.footerCtaRow}>
                    <TouchableOpacity
                        style={styles.exploreBtn}
                        onPress={() =>
                            router.push({
                                pathname: '/legado' as any,
                                params: {
                                    returnTo: '/inicio',
                                    returnLabel: isEn ? '← Back to Landing' : '← Volver a Portada',
                                },
                            })
                        }
                    >
                        <Text style={styles.exploreBtnText}>
                            {isEn ? config.cta_explore_en : config.cta_explore_es}
                            {totalCount > 0 ? ` (${totalCount})` : ''}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            <PublicArchiveMuseumModal
                entry={activeEntry}
                config={config}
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
};

const styles = StyleSheet.create({
    section: {
        width: '100%',
        backgroundColor: '#F3ECE0',
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: '#E2D4BC',
        paddingVertical: 64,
        paddingHorizontal: 20,
    },
    container: {
        width: '100%',
        maxWidth: 1240,
        alignSelf: 'center',
        gap: 28,
    },
    header: {
        alignItems: 'center',
        gap: 10,
        maxWidth: 720,
        alignSelf: 'center',
    },
    overline: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 2,
        color: '#8D6A35',
        textAlign: 'center',
    },
    title: {
        fontFamily: typography.serif,
        fontSize: 38,
        fontWeight: '700',
        color: '#171411',
        textAlign: 'center',
    },
    titleMobile: {
        fontSize: 28,
    },
    subtitle: {
        fontSize: 15,
        lineHeight: 23,
        color: '#574B3E',
        textAlign: 'center',
    },
    periodStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
    },
    periodChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D4C2A3',
        backgroundColor: '#FFFDF9',
    },
    periodChipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    periodChipText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#4B4035',
    },
    periodChipTextActive: {
        color: '#FBF8F3',
    },
    loadingWrap: {
        paddingVertical: 32,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 13,
        color: '#6E6254',
        textAlign: 'center',
        paddingVertical: 18,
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
    cardImg: {
        width: '100%',
        height: '100%',
    },
    mediaFallback: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#171411',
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
    footerCtaRow: {
        alignItems: 'center',
        paddingTop: 6,
    },
    exploreBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 8,
        paddingHorizontal: 24,
        paddingVertical: 14,
    },
    exploreBtnText: {
        color: '#FBF8F3',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 1.1,
    },
});
