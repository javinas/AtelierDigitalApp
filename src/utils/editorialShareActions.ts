// ==============================================================================
// ATELIER DIGITAL — UTILIDAD DE DESCARGA Y COMPARTIR POSTALES EDITORIALES
// Archivo: src/utils/editorialShareActions.ts
// ==============================================================================

import { Platform, Share } from 'react-native';
import { EditorialPost } from '../types/editorial';
import { resolveEditorialImagePublicUrl } from './editorialHelpers';

const LOCAL_DOWNLOAD_URLS: Record<string, string> = {
    'local:journal/navidad-2026': '/editorial/navidad-2026-katherine-carroll.jpg',
};

export function resolveDownloadableEditorialUrl(imagePath?: string | null): string | null {
    const clean = (imagePath || '').trim();
    if (!clean) return null;
    if (LOCAL_DOWNLOAD_URLS[clean]) {
        return LOCAL_DOWNLOAD_URLS[clean];
    }
    return resolveEditorialImagePublicUrl(clean);
}

export async function downloadEditorialPostcard(post: EditorialPost): Promise<boolean> {
    const url = resolveDownloadableEditorialUrl(post.cover_image_path);
    if (!url) return false;

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
        try {
            const filename = `${post.slug || 'by-katherine-carroll-postal'}.jpg`;
            // Si es ruta local del mismo origen, descarga directa sin CORS
            if (url.startsWith('/')) {
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                return true;
            }
            // Si es URL de Supabase Storage, intentar blob y caer a nueva pestaña
            try {
                const res = await fetch(url);
                if (res.ok) {
                    const blob = await res.blob();
                    const objUrl = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = objUrl;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
                    return true;
                }
            } catch {
                // fallback
            }
            window.open(url, '_blank', 'noopener,noreferrer');
            return true;
        } catch {
            return false;
        }
    }

    try {
        await Share.share({
            title: post.title_es,
            message: `${post.title_es}\n${post.summary_es}\nhttps://www.bykatherinecarroll.com/journal/${post.slug}`,
            url: `https://www.bykatherinecarroll.com/journal/${post.slug}`,
        });
        return true;
    } catch {
        return false;
    }
}

export async function shareEditorialPost(
    post: EditorialPost,
    lang: 'es' | 'en' = 'es',
): Promise<'shared' | 'copied' | 'cancelled'> {
    const title = lang === 'en' ? post.title_en || post.title_es : post.title_es;
    const summary = lang === 'en' ? post.summary_en || post.summary_es : post.summary_es;
    const shareUrl = `https://www.bykatherinecarroll.com/journal/${post.slug}`;
    const fullText = `${title}\n${summary}\n${shareUrl}`;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const nav = window.navigator as any;
        if (nav && typeof nav.share === 'function') {
            try {
                await nav.share({ title, text: summary, url: shareUrl });
                return 'shared';
            } catch {
                // El usuario canceló o el navegador bloqueó share; probar clipboard
            }
        }
        if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
            try {
                await nav.clipboard.writeText(shareUrl);
                return 'copied';
            } catch {
                return 'cancelled';
            }
        }
        return 'cancelled';
    }

    try {
        await Share.share({
            title,
            message: fullText,
            url: shareUrl,
        });
        return 'shared';
    } catch {
        return 'cancelled';
    }
}

/**
 * Determina si un post publicado califica como Saludo / Carta de la Maison
 * (destacado en categoría 'backstage_experiences' con imagen de portada).
 * Al archivarlo o quitarle 'is_featured' en The Journal, se desactiva solo.
 */
export function findActiveMaisonGreetingPost(posts: EditorialPost[]): EditorialPost | null {
    return (
        posts.find(
            (p) =>
                p.publication_status === 'published' &&
                p.is_featured &&
                p.category === 'backstage_experiences' &&
                Boolean((p.cover_image_path || '').trim()),
        ) || null
    );
}
