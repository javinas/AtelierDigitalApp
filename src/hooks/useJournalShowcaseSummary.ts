// ==============================================================================
// ATELIER DIGITAL — RESUMEN EN VIVO DE THE JOURNAL PARA PANELES PRINCIPALES
// Archivo: src/hooks/useJournalShowcaseSummary.ts
// ==============================================================================
// Conecta la tarjeta destacada de The Journal en /(designer) y /(admin) con
// los eventos y artículos reales en Supabase, refrescándose al volver al panel.
// ==============================================================================

import { useCallback, useState } from 'react';
import { ImageSourcePropType } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { fetchAdminEditorialBundle } from '../services/editorialService';
import { resolveEditorialImageSource } from '../utils/editorialHelpers';
import type { EditorialEvent } from '../types/editorial';

const MONTHS_ES_LONG = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
];

const DEFAULT_SHOWCASE: JournalShowcaseSummary = {
    featuredEventId: null,
    posterSource: null,
    isPublished: true,
    title: 'Runway 7 · New York Fashion Week',
    subtitle: 'Colección “Barranquilla: Alma del Caribe” · 10 de febrero de 2027',
    description:
        'Gestiona tus eventos internacionales, sube y ordena las fotografías oficiales de campaña, publica artículos bilingües (ES/EN) e importa fuentes de prensa como borradores antes de salir al aire.',
    publishedEventsCount: 0,
    publishedPostsCount: 0,
    draftItemsCount: 0,
    loaded: false,
};

export interface JournalShowcaseSummary {
    featuredEventId: string | null;
    posterSource: ImageSourcePropType | null;
    isPublished: boolean;
    title: string;
    subtitle: string | null;
    description: string;
    publishedEventsCount: number;
    publishedPostsCount: number;
    draftItemsCount: number;
    loaded: boolean;
}

export function formatEditorialDateEs(isoDate?: string | null): string | null {
    if (!isoDate) return null;
    const clean = isoDate.includes('T') ? isoDate.split('T')[0] : isoDate;
    const parts = clean.split('-');
    if (parts.length !== 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day) || month < 1 || month > 12) {
        return null;
    }
    return `${day} de ${MONTHS_ES_LONG[month - 1]} de ${year}`;
}

function pickFeaturedEvent(events: EditorialEvent[]): EditorialEvent | null {
    if (events.length === 0) return null;
    return (
        events.find((e) => e.is_featured && e.is_published) ||
        events.find((e) => e.is_featured) ||
        events.find((e) => e.is_published) ||
        events[0] ||
        null
    );
}

export function useJournalShowcaseSummary(): JournalShowcaseSummary {
    const [summary, setSummary] = useState<JournalShowcaseSummary>(DEFAULT_SHOWCASE);

    useFocusEffect(
        useCallback(() => {
            let active = true;

            const loadSummary = async () => {
                try {
                    const bundle = await fetchAdminEditorialBundle();
                    if (!active || bundle.error) return;

                    const featured = pickFeaturedEvent(bundle.events);
                    const publishedEventsCount = bundle.events.filter((e) => e.is_published).length;
                    const publishedPostsCount = bundle.posts.filter((p) => p.publication_status === 'published').length;
                    const draftItemsCount =
                        bundle.events.filter((e) => !e.is_published).length +
                        bundle.posts.filter((p) => p.publication_status === 'draft').length;

                    if (!featured) {
                        setSummary({
                            ...DEFAULT_SHOWCASE,
                            publishedEventsCount,
                            publishedPostsCount,
                            draftItemsCount,
                            loaded: true,
                        });
                        return;
                    }

                    const dateLabel = formatEditorialDateEs(featured.event_date);
                    const collectionPart = featured.collection_name?.trim()
                        ? `Colección “${featured.collection_name.trim()}”`
                        : null;
                    const computedSubtitle =
                        [collectionPart, dateLabel].filter(Boolean).join(' · ') ||
                        featured.subtitle_es?.trim() ||
                        null;

                    setSummary({
                        featuredEventId: featured.id,
                        posterSource: resolveEditorialImageSource(featured.hero_image_path),
                        isPublished: Boolean(featured.is_published),
                        title: featured.title_es?.trim() || DEFAULT_SHOWCASE.title,
                        subtitle: computedSubtitle,
                        description: featured.summary_es?.trim() || DEFAULT_SHOWCASE.description,
                        publishedEventsCount,
                        publishedPostsCount,
                        draftItemsCount,
                        loaded: true,
                    });
                } catch {
                    // Mantiene respaldo visual sin interrumpir el panel principal
                }
            };

            void loadSummary();
            return () => {
                active = false;
            };
        }, [])
    );

    return summary;
}
