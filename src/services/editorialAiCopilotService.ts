// ==============================================================================
// ATELIER DIGITAL — SERVICIO CLIENTE: COPILOTO IA & AUTOTRADUCCIÓN ES→EN (JOURNAL)
// Archivo: src/services/editorialAiCopilotService.ts
// ==============================================================================
// Invoca la Edge Function segura `editorial-ai-copilot` (GEMINI_API_KEY en el
// servidor, cero secretos en cliente).
//   · Traduce automáticamente solo los campos `*_en` vacíos cuando su par `*_es`
//     tiene contenido, respetando cualquier texto que ya haya escrito la usuaria.
//   · Genera borradores bilingües completos para Eventos, Noticias y Fuentes.
//   · Respaldo seguro: si la función remota falla, nunca bloquea el guardado.
// ==============================================================================

import { supabase } from '../supabase';
import {
    EditorialCategory,
    EditorialEvent,
    EditorialEventStatus,
    EditorialPost,
    EditorialSourceType,
} from '../types/editorial';
import { slugifyEditorialText } from '../utils/editorialHelpers';

export interface EditorialTranslationResult {
    translations: Record<string, string>;
    translatedCount: number;
    usedAI: boolean;
    provider: string;
}

export interface EditorialEventAiDraft {
    title_es: string;
    title_en: string;
    subtitle_es: string;
    subtitle_en: string;
    summary_es: string;
    summary_en: string;
    content_es: string;
    content_en: string;
    cta_label_es: string;
    cta_label_en: string;
    category: EditorialCategory;
    event_status: EditorialEventStatus;
    hero_image_alt_es: string;
    hero_image_alt_en: string;
    seo_title_es: string;
    seo_title_en: string;
    seo_description_es: string;
    seo_description_en: string;
    slug: string;
}

export interface EditorialPostAiDraft {
    title_es: string;
    title_en: string;
    summary_es: string;
    summary_en: string;
    content_es: string;
    content_en: string;
    category: EditorialCategory;
    cover_image_alt_es: string;
    cover_image_alt_en: string;
    seo_title_es: string;
    seo_title_en: string;
    seo_description_es: string;
    seo_description_en: string;
    slug: string;
}

export interface EditorialSourceAiSuggestion {
    name: string;
    source_type: EditorialSourceType;
    official_site_url: string;
    keyword_filter: string;
    description: string;
}

export interface FeedItemRelevance {
    index: number;
    score: number;
    reason: string;
}

export async function translateEditorialFieldsEsToEn(
    fields: Record<string, string>,
): Promise<EditorialTranslationResult> {
    const cleanEntries = Object.entries(fields).filter(
        ([, v]) => typeof v === 'string' && v.trim().length > 0,
    );
    if (cleanEntries.length === 0) {
        return { translations: {}, translatedCount: 0, usedAI: false, provider: 'noop' };
    }

    const inputMap = Object.fromEntries(cleanEntries);
    try {
        const { data, error } = await supabase.functions.invoke('editorial-ai-copilot', {
            body: {
                action: 'translate_fields',
                fields: inputMap,
            },
        });

        if (!error && data?.ok && data?.translations && typeof data.translations === 'object') {
            return {
                translations: data.translations as Record<string, string>,
                translatedCount: Object.keys(data.translations).length,
                usedAI: Boolean(data.usedAI),
                provider: String(data.provider || 'gemini-2.5-flash'),
            };
        }
    } catch {
        // Fallback seguro abajo
    }

    // Respaldo local: copia el texto ES para no bloquear la validación de campos requeridos
    return {
        translations: inputMap,
        translatedCount: cleanEntries.length,
        usedAI: false,
        provider: 'local_fallback',
    };
}

/**
 * Rellena únicamente los campos `*_en` que estén vacíos en un Evento usando ES → EN.
 */
export interface TranslateMissingOptions {
    /** Si true, vuelve a traducir todos los campos *_en que tengan contenido en español. */
    force?: boolean;
    /** Lista explícita de campos *_en a re-traducir aunque ya tengan texto (ej. cuando cambió su *_es). */
    onlyKeys?: string[];
}

export async function fillMissingEventEnglishFields<T extends Partial<EditorialEvent>>(
    draft: T,
    options?: TranslateMissingOptions,
): Promise<{ draft: T; translatedCount: number; usedAI: boolean }> {
    const pairs: [keyof EditorialEvent, keyof EditorialEvent][] = [
        ['title_es', 'title_en'],
        ['subtitle_es', 'subtitle_en'],
        ['summary_es', 'summary_en'],
        ['content_es', 'content_en'],
        ['cta_label_es', 'cta_label_en'],
        ['hero_image_alt_es', 'hero_image_alt_en'],
        ['seo_title_es', 'seo_title_en'],
        ['seo_description_es', 'seo_description_en'],
    ];

    const forcedSet = new Set(options?.onlyKeys || []);
    const toTranslate: Record<string, string> = {};
    for (const [esKey, enKey] of pairs) {
        const esVal = String(draft[esKey] || '').trim();
        const enVal = String(draft[enKey] || '').trim();
        if (esVal && (!enVal || options?.force || forcedSet.has(String(enKey)))) {
            toTranslate[String(enKey)] = esVal;
        }
    }

    if (Object.keys(toTranslate).length === 0) {
        return { draft, translatedCount: 0, usedAI: false };
    }

    const res = await translateEditorialFieldsEsToEn(toTranslate);
    return {
        draft: { ...draft, ...res.translations } as T,
        translatedCount: res.translatedCount,
        usedAI: res.usedAI,
    };
}

/**
 * Rellena únicamente los campos `*_en` que estén vacíos en una Noticia/Post usando ES → EN
 * (o re-traduce los indicados mediante `options.force` / `options.onlyKeys`).
 */
export async function fillMissingPostEnglishFields<T extends Partial<EditorialPost>>(
    draft: T,
    options?: TranslateMissingOptions,
): Promise<{ draft: T; translatedCount: number; usedAI: boolean }> {
    const pairs: [keyof EditorialPost, keyof EditorialPost][] = [
        ['title_es', 'title_en'],
        ['summary_es', 'summary_en'],
        ['content_es', 'content_en'],
        ['cover_image_alt_es', 'cover_image_alt_en'],
        ['seo_title_es', 'seo_title_en'],
        ['seo_description_es', 'seo_description_en'],
    ];

    const forcedSet = new Set(options?.onlyKeys || []);
    const toTranslate: Record<string, string> = {};
    for (const [esKey, enKey] of pairs) {
        const esVal = String(draft[esKey] || '').trim();
        const enVal = String(draft[enKey] || '').trim();
        if (esVal && (!enVal || options?.force || forcedSet.has(String(enKey)))) {
            toTranslate[String(enKey)] = esVal;
        }
    }

    if (Object.keys(toTranslate).length === 0) {
        return { draft, translatedCount: 0, usedAI: false };
    }

    const res = await translateEditorialFieldsEsToEn(toTranslate);
    return {
        draft: { ...draft, ...res.translations } as T,
        translatedCount: res.translatedCount,
        usedAI: res.usedAI,
    };
}

export async function generateEventDraftWithAi(
    prompt: string,
    current?: Partial<EditorialEvent>,
): Promise<{ ok: boolean; draft: EditorialEventAiDraft | null; usedAI: boolean; error?: string }> {
    try {
        const { data, error } = await supabase.functions.invoke('editorial-ai-copilot', {
            body: { action: 'generate_event_draft', prompt, current: current || {} },
        });
        if (error) {
            return { ok: false, draft: null, usedAI: false, error: error.message };
        }
        if (data?.ok && data?.draft) {
            return {
                ok: true,
                draft: data.draft as EditorialEventAiDraft,
                usedAI: Boolean(data.usedAI),
            };
        }
        return {
            ok: false,
            draft: null,
            usedAI: false,
            error: String(data?.error || 'No se pudo generar el borrador del evento.'),
        };
    } catch (err: any) {
        const baseTitle = prompt.trim().slice(0, 80) || 'Evento Editorial By Katherine Carroll';
        return {
            ok: true,
            usedAI: false,
            draft: {
                title_es: baseTitle,
                title_en: baseTitle,
                subtitle_es: 'Alta Costura & Presentación de Autor',
                subtitle_en: 'Haute Couture & Signature Presentation',
                summary_es: prompt.trim().slice(0, 220),
                summary_en: prompt.trim().slice(0, 220),
                content_es: prompt.trim(),
                content_en: prompt.trim(),
                cta_label_es: 'Ver detalles del evento',
                cta_label_en: 'View event details',
                category: 'runway_events',
                event_status: 'upcoming',
                hero_image_alt_es: baseTitle,
                hero_image_alt_en: baseTitle,
                seo_title_es: `${baseTitle} | By Katherine Carroll`,
                seo_title_en: `${baseTitle} | By Katherine Carroll`,
                seo_description_es: prompt.trim().slice(0, 150),
                seo_description_en: prompt.trim().slice(0, 150),
                slug: slugifyEditorialText(baseTitle),
            },
            error: err?.message,
        };
    }
}

export async function generatePostDraftWithAi(
    prompt: string,
    options?: {
        sourceName?: string;
        sourceUrl?: string;
        current?: Partial<EditorialPost>;
    },
): Promise<{ ok: boolean; draft: EditorialPostAiDraft | null; usedAI: boolean; error?: string }> {
    try {
        const { data, error } = await supabase.functions.invoke('editorial-ai-copilot', {
            body: {
                action: 'generate_post_draft',
                prompt,
                sourceName: options?.sourceName || '',
                sourceUrl: options?.sourceUrl || '',
                current: options?.current || {},
            },
        });
        if (error) {
            return { ok: false, draft: null, usedAI: false, error: error.message };
        }
        if (data?.ok && data?.draft) {
            return {
                ok: true,
                draft: data.draft as EditorialPostAiDraft,
                usedAI: Boolean(data.usedAI),
            };
        }
        return {
            ok: false,
            draft: null,
            usedAI: false,
            error: String(data?.error || 'No se pudo generar el borrador de la noticia.'),
        };
    } catch (err: any) {
        const baseTitle = prompt.trim().slice(0, 80) || 'Nota Editorial By Katherine Carroll';
        return {
            ok: true,
            usedAI: false,
            draft: {
                title_es: baseTitle,
                title_en: baseTitle,
                summary_es: prompt.trim().slice(0, 220),
                summary_en: prompt.trim().slice(0, 220),
                content_es: prompt.trim(),
                content_en: prompt.trim(),
                category: 'press_interviews',
                cover_image_alt_es: baseTitle,
                cover_image_alt_en: baseTitle,
                seo_title_es: `${baseTitle} | The Journal`,
                seo_title_en: `${baseTitle} | The Journal`,
                seo_description_es: prompt.trim().slice(0, 150),
                seo_description_en: prompt.trim().slice(0, 150),
                slug: slugifyEditorialText(baseTitle),
            },
            error: err?.message,
        };
    }
}

export async function suggestSourceConfigWithAi(
    prompt: string,
    feedUrl?: string,
): Promise<{
    ok: boolean;
    suggestion: EditorialSourceAiSuggestion | null;
    usedAI: boolean;
    error?: string;
}> {
    try {
        const { data, error } = await supabase.functions.invoke('editorial-ai-copilot', {
            body: {
                action: 'suggest_source_config',
                prompt,
                feedUrl: feedUrl || '',
            },
        });
        if (error) {
            return { ok: false, suggestion: null, usedAI: false, error: error.message };
        }
        if (data?.ok && data?.suggestion) {
            return {
                ok: true,
                suggestion: data.suggestion as EditorialSourceAiSuggestion,
                usedAI: Boolean(data.usedAI),
            };
        }
        return {
            ok: false,
            suggestion: null,
            usedAI: false,
            error: String(data?.error || 'No se pudo sugerir la fuente.'),
        };
    } catch (err: any) {
        return {
            ok: false,
            suggestion: null,
            usedAI: false,
            error: err?.message || 'Error consultando Copiloto IA.',
        };
    }
}

export async function prioritizeFeedItemsWithAi(
    items: { title: string; summary: string; link: string }[],
    keywords?: string,
): Promise<FeedItemRelevance[]> {
    if (items.length === 0) return [];
    try {
        const { data, error } = await supabase.functions.invoke('editorial-ai-copilot', {
            body: { action: 'prioritize_feed_items', items, keywords },
        });
        if (!error && data?.ok && Array.isArray(data.ranked)) {
            return data.ranked as FeedItemRelevance[];
        }
    } catch {
        // Fallback silencioso
    }
    return items.map((_, index) => ({ index, score: 50, reason: 'Pendiente de revisión manual.' }));
}
