// ==============================================================================
// ATELIER DIGITAL — SEO Y METADATOS OPEN GRAPH PARA RUTAS EDITORIALES WEB
// Archivo: src/utils/editorialSeo.ts
// ==============================================================================

import { Platform } from 'react-native';

export interface EditorialSeoPayload {
    title: string;
    description: string;
    lang: 'es' | 'en';
    path: string;
    ogType?: 'website' | 'article';
    ogImageUrl?: string | null;
}

const SITE_ORIGIN = 'https://www.bykatherinecarroll.com';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
    if (typeof document === 'undefined') return;
    let el = document.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
    }
    el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
    if (typeof document === 'undefined') return;
    let el = document.querySelector('link[rel="canonical"]');
    if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', 'canonical');
        document.head.appendChild(el);
    }
    el.setAttribute('href', href);
}

export function applyEditorialSeoMetadata(payload: EditorialSeoPayload): void {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    try {
        const cleanPath = payload.path.startsWith('/') ? payload.path : `/${payload.path}`;
        const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;

        document.documentElement.lang = payload.lang;
        document.title = payload.title;

        upsertMeta('name', 'description', payload.description);
        upsertMeta('property', 'og:site_name', 'By Katherine Carroll · Atelier de Autor');
        upsertMeta('property', 'og:type', payload.ogType || 'website');
        upsertMeta('property', 'og:title', payload.title);
        upsertMeta('property', 'og:description', payload.description);
        upsertMeta('property', 'og:url', canonicalUrl);
        upsertMeta('property', 'og:locale', payload.lang === 'en' ? 'en_US' : 'es_CO');
        upsertMeta('name', 'twitter:card', 'summary_large_image');
        upsertMeta('name', 'twitter:title', payload.title);
        upsertMeta('name', 'twitter:description', payload.description);

        if (payload.ogImageUrl) {
            upsertMeta('property', 'og:image', payload.ogImageUrl);
            upsertMeta('name', 'twitter:image', payload.ogImageUrl);
        }

        upsertCanonical(canonicalUrl);
    } catch {
        // Silencioso en entornos sin DOM interactivo
    }
}
