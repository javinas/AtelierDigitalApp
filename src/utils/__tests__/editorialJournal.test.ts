// ==============================================================================
// ATELIER DIGITAL — PRUEBAS INTEGRALES: THE JOURNAL (EVENTOS, NOTICIAS Y PRENSA)
// Archivo: src/utils/__tests__/editorialJournal.test.ts
// ==============================================================================
// 100% aisladas en memoria / archivos locales (CERO escrituras en Supabase).
//   - JRN-T01: Auditoría estática de la migración SQL y bucket editorial-media.
//   - JRN-T02: Lectura pública sin borradores, permisos admin/designer vs client,
//              fallback pre-migración e importación RSS siempre en BORRADOR.
//   - JRN-T03: Validación de medios (10 MB, JPG/PNG/WEBP, sin SVG), existencia
//              de los 5 originales de Runway 7 y ordenamiento de galería.
//   - JRN-T04: Parsers puros RSS 2.0 / Atom / WP-JSON / Open Graph y ES/EN.
//   - JRN-T05: Integración en landing, rutas públicas, aislamiento M09 y
//              verificación visual responsive en Chromium (desktop y móvil).
// ==============================================================================

import { test, expect } from '@playwright/test';
import {
    EDITORIAL_MEDIA_MAX_BYTES,
    EditorialEvent,
    EditorialPost,
} from '../../types/editorial';
import {
    SEED_EDITORIAL_POSTS,
    SEED_EDITORIAL_SOURCES,
    SEED_RUNWAY7_EVENT,
} from '../../data/editorialDefaults';
import {
    filterPublicEvents,
    filterPublicPosts,
    formatEditorialDate,
    isSafeHttpsUrl,
    parseEditorialFeedPayload,
    parseOpenGraphHtml,
    pickLocalizedText,
    removeGalleryImage,
    reorderGalleryImages,
    resolveEditorialImageSource,
    slugifyEditorialText,
    validateEditorialEventDraft,
    validateEditorialPostDraft,
    validateEditorialSourceDraft,
} from '../editorialHelpers';
import { validateEditorialMediaFile } from '../../services/editorialMediaService';
import {
    fetchPublicEditorialBundle,
    saveEditorialEvent,
    saveEditorialPost,
    syncEditorialSourceToDrafts,
} from '../../services/editorialService';

interface NodeFsLike {
    readFileSync(path: string, encoding?: string): string | Uint8Array;
    existsSync(path: string): boolean;
    readdirSync(path: string, options: { withFileTypes: true }): {
        name: string;
        isDirectory(): boolean;
    }[];
}

interface NodePathLike {
    join(...paths: string[]): string;
}

interface NodeProcessLike {
    cwd(): string;
    getBuiltinModule?: (id: string) => unknown;
}

function getNodeHelpers() {
    const proc = (globalThis as unknown as { process?: NodeProcessLike }).process;
    const fsMod = proc?.getBuiltinModule?.('fs') as NodeFsLike | undefined;
    const pathMod = proc?.getBuiltinModule?.('path') as NodePathLike | undefined;
    if (!proc || !fsMod || !pathMod) {
        throw new Error('Builtins fs/path no disponibles.');
    }
    return { cwd: proc.cwd(), fsMod, pathMod };
}

function readWorkspaceText(relPath: string): string {
    const { cwd, fsMod, pathMod } = getNodeHelpers();
    return String(fsMod.readFileSync(pathMod.join(cwd, relPath), 'utf8'));
}

function stripSqlComments(sql: string): string {
    return sql
        .replace(/--[^\n]*/g, '')
        .replace(/\/\*[\s\S]*?\*\//g, '');
}

const MIGRATION_PATH = 'supabase/migrations/20261207000000_editorial_journal_events_press.sql';

test.describe('The Journal / El Journal — Eventos, Noticias y Prensa (Runway 7)', () => {
    test('JRN-T01: Auditoría SQL — transacción atómica, RLS sin borradores públicos, bucket editorial-media 10MB y 0 daño a módulos previos', () => {
        const rawSql = readWorkspaceText(MIGRATION_PATH);
        const execSql = stripSqlComments(rawSql);

        // Transacción atómica y cero DDL destructivo
        expect(execSql.trim().startsWith('BEGIN;')).toBe(true);
        expect(execSql.trim().endsWith('COMMIT;')).toBe(true);
        expect(execSql).not.toMatch(/\bDROP\s+(TABLE|VIEW|COLUMN|FUNCTION|POLICY)\b/i);
        expect(execSql).not.toMatch(/\bTRUNCATE\b/i);

        // Validación segura JSONB con IS DISTINCT FROM (cero <> vulnerable a NULL)
        expect(execSql).toContain("pg_catalog.jsonb_typeof(p_gallery) IS DISTINCT FROM 'array'");
        expect(execSql).toContain("pg_catalog.jsonb_typeof(v_elem) IS DISTINCT FROM 'object'");
        expect(execSql).toContain("pg_catalog.jsonb_typeof(v_elem -> 'id') IS DISTINCT FROM 'string'");
        expect(execSql).not.toMatch(/jsonb_typeof\([^)]*\)\s*<>/);

        // Políticas RLS: público solo ve publicados; fuentes 100% privadas
        expect(execSql).toContain('public_read_published_editorial_events');
        expect(execSql).toContain('USING (is_published = TRUE)');
        expect(execSql).toContain('public_read_published_editorial_posts');
        expect(execSql).toContain("USING (publication_status = 'published')");
        expect(execSql).toContain('admin_designer_manage_editorial_sources');
        expect(execSql).toContain('REVOKE ALL ON TABLE public.editorial_sources FROM PUBLIC, anon, authenticated');

        // Bucket dedicado editorial-media (10 MB, sin SVG, sin tocar brand-assets)
        expect(execSql).toContain("'editorial-media'");
        expect(execSql).toContain('10485760');
        expect(execSql).toContain("ARRAY['image/jpeg', 'image/png', 'image/webp']");
        expect(execSql).not.toContain('brand-assets');
        expect(execSql).not.toContain('v_atelier_public_settings');
        expect(execSql).not.toContain('v_portal_');
        expect(execSql).not.toContain('public.creations');

        // Verificación de datos reales de Runway 7 y cero afirmación falsa de CFDA
        expect(rawSql).toContain('BARRANQUILLA LLEGA A NUEVA YORK');
        expect(rawSql).toContain('Barranquilla: Alma del Caribe');
        expect(rawSql).toContain('2027-02-10');
        expect(rawSql).toContain('235 W 46th St, New York, NY 10036, USA');
        expect(rawSql).not.toMatch(/\bCFDA\b/i);
    });

    test('JRN-T02: Aislamiento de borradores, permisos admin/designer vs client y sincronización RSS siempre en borrador', async () => {
        // 1) Filtrado estricto público: oculta eventos no publicados y artículos draft/archived
        const mixedEvents: EditorialEvent[] = [
            { ...SEED_RUNWAY7_EVENT, is_published: true },
            { ...SEED_RUNWAY7_EVENT, id: 'ev-hidden', slug: 'oculto', is_published: false },
        ];
        expect(filterPublicEvents(mixedEvents).map((e) => e.id)).toEqual([SEED_RUNWAY7_EVENT.id]);

        const mixedPosts: EditorialPost[] = [
            { ...SEED_EDITORIAL_POSTS[0], publication_status: 'published' },
            { ...SEED_EDITORIAL_POSTS[1], id: 'p-draft', slug: 'borrador', publication_status: 'draft' },
            { ...SEED_EDITORIAL_POSTS[1], id: 'p-arch', slug: 'archivado', publication_status: 'archived' },
        ];
        expect(filterPublicPosts(mixedPosts).map((p) => p.id)).toEqual([SEED_EDITORIAL_POSTS[0].id]);

        // 2) Fallback limpio antes de aplicar la migración SQL (42P01 / PGRST205)
        const preMigrationClient = {
            from: () => ({
                select: () => ({
                    eq: () => ({
                        order: () => ({
                            order: () => ({
                                order: async () => ({
                                    data: null,
                                    error: { code: 'PGRST205', message: 'Could not find the table editorial_events' },
                                }),
                            }),
                        }),
                    }),
                }),
            }),
        };
        const pubBundle = await fetchPublicEditorialBundle({ dbClient: preMigrationClient });
        expect(pubBundle.usingSeedFallback).toBe(true);
        expect(pubBundle.events.length).toBe(1);
        expect(pubBundle.events[0].slug).toBe('runway-7-nyfw-febrero-2027');
        expect(pubBundle.posts.length).toBe(2);

        // 3) Permisos de escritura: bloquea 'client' y permite 'designer'
        const makeRoleClient = (role: string | null) => {
            const insertedPosts: Record<string, unknown>[] = [];
            return {
                insertedPosts,
                client: {
                    auth: {
                        getUser: async () =>
                            role
                                ? { data: { user: { id: 'u-1' } }, error: null }
                                : { data: { user: null }, error: { message: 'No session' } },
                    },
                    from: (table: string) => {
                        if (table === 'profiles') {
                            return {
                                select: () => ({
                                    eq: () => ({
                                        maybeSingle: async () => ({ data: role ? { role } : null, error: null }),
                                    }),
                                }),
                            };
                        }
                        return {
                            insert: (payload: Record<string, unknown>) => {
                                if (table === 'editorial_posts') insertedPosts.push(payload);
                                return {
                                    select: () => ({
                                        single: async () => ({
                                            data: { id: '11111111-1111-4111-8111-111111111111', ...payload },
                                            error: null,
                                        }),
                                    }),
                                };
                            },
                            update: () => ({
                                eq: async () => ({ data: null, error: null }),
                            }),
                        };
                    },
                    functions: {
                        invoke: async () => ({
                            data: {
                                items: [
                                    {
                                        title: 'Katherine Carroll Debuts Barranquilla Collection at Runway 7',
                                        summary: 'Runway 7 press note for February 2027 showcase.',
                                        link: 'https://runway7fashion.com/news/katherine-carroll-2027/',
                                        publishedDate: '2026-12-05',
                                        imageUrl: null,
                                    },
                                    {
                                        title: 'Duplicado ya registrado',
                                        summary: 'Debe omitirse por URL existente.',
                                        link: 'https://runway7fashion.com/katherine-carroll/',
                                        publishedDate: '2026-12-05',
                                        imageUrl: null,
                                    },
                                ],
                            },
                            error: null,
                        }),
                    },
                },
            };
        };

        const clientDenied = await saveEditorialEvent(
            { ...SEED_RUNWAY7_EVENT, id: '' },
            { dbClient: makeRoleClient('client').client },
        );
        expect(clientDenied.success).toBe(false);
        expect(clientDenied.error).toContain('Acceso denegado');

        const anonDenied = await saveEditorialPost(
            { ...SEED_EDITORIAL_POSTS[0], id: '' },
            { dbClient: makeRoleClient(null).client },
        );
        expect(anonDenied.success).toBe(false);

        const designerMock = makeRoleClient('designer');
        const syncRes = await syncEditorialSourceToDrafts(
            SEED_EDITORIAL_SOURCES[0],
            ['https://runway7fashion.com/katherine-carroll/'],
            { dbClient: designerMock.client },
        );
        expect(syncRes.error).toBeNull();
        expect(syncRes.importedCount).toBe(1);
        expect(syncRes.skippedCount).toBe(1);
        // Verificación crítica: toda importación entra SIEMPRE como borrador
        expect(designerMock.insertedPosts[0]?.publication_status).toBe('draft');
        expect(designerMock.insertedPosts[0]?.origin_type).toBe('feed_import');
    });

    test('JRN-T03: Validación de imágenes (10 MB, JPG/PNG/WEBP, sin SVG), 5 originales de Runway 7 y galería ordenable', () => {
        // Validación de medios
        expect(
            validateEditorialMediaFile({
                fileName: 'runway7-photo.webp',
                mimeType: 'image/webp',
                sizeBytes: 2_500_000,
            }).valid,
        ).toBe(true);
        expect(
            validateEditorialMediaFile({
                fileName: 'vector.svg',
                mimeType: 'image/svg+xml',
                sizeBytes: 40_000,
            }).valid,
        ).toBe(false);
        expect(
            validateEditorialMediaFile({
                fileName: 'heavy.jpg',
                mimeType: 'image/jpeg',
                sizeBytes: EDITORIAL_MEDIA_MAX_BYTES + 1,
            }).valid,
        ).toBe(false);

        // Los 5 originales suministrados existen en disco y se resuelven
        const { cwd, fsMod, pathMod } = getNodeHelpers();
        const expectedFiles = [
            'assets/journal/runway7/save-the-date-courtyard.jpg',
            'assets/journal/runway7/buy-tickets-sunset-sand.jpg',
            'assets/journal/runway7/save-the-date-atelier-lace.jpg',
            'assets/journal/runway7/watch-nyfw-live-tropical.jpg',
            'assets/journal/runway7/buy-tickets-silver-gala.jpg',
        ];
        for (const rel of expectedFiles) {
            expect(fsMod.existsSync(pathMod.join(cwd, rel))).toBe(true);
        }
        expect(resolveEditorialImageSource(SEED_RUNWAY7_EVENT.hero_image_path)).not.toBeNull();
        expect(resolveEditorialImageSource('events/../../../secret.png')).toBeNull();
        expect(resolveEditorialImageSource('events/malicious.svg')).toBeNull();

        // Reordenamiento y eliminación determinista de galería
        const moved = reorderGalleryImages(SEED_RUNWAY7_EVENT.gallery, 'r7-sunset-sand', 'down');
        expect(moved[1].id).toBe('r7-sunset-sand');
        expect(moved.map((g) => g.sort_order)).toEqual([1, 2, 3, 4]);

        const removed = removeGalleryImage(moved, 'r7-silver-gala');
        expect(removed.length).toBe(3);
        expect(removed.map((g) => g.sort_order)).toEqual([1, 2, 3]);
    });

    test('JRN-T04: Parsers RSS/Atom/WP-JSON/OpenGraph, validación de URLs y soporte bilingüe ES/EN', () => {
        expect(isSafeHttpsUrl('https://runway7fashion.com/katherine-carroll/')).toBe(true);
        expect(isSafeHttpsUrl('http://runway7fashion.com/')).toBe(false);
        expect(isSafeHttpsUrl('https://127.0.0.1/admin')).toBe(false);
        expect(isSafeHttpsUrl('https://169.254.169.254/latest/meta-data')).toBe(false);

        const rssXml = `
            <rss version="2.0"><channel>
                <item>
                    <title><![CDATA[Katherine Carroll joins Runway 7 NYFW]]></title>
                    <link>https://runway7fashion.com/katherine-carroll/</link>
                    <description><![CDATA[<p>Barranquilla: Alma del Caribe debuts in New York.</p>]]></description>
                    <pubDate>Thu, 05 Dec 2026 15:00:00 +0000</pubDate>
                </item>
                <item>
                    <title>Other Designer News</title>
                    <link>https://runway7fashion.com/news/other/</link>
                    <description>Unrelated designer item.</description>
                </item>
            </channel></rss>
        `;
        const matched = parseEditorialFeedPayload(rssXml, 'Katherine Carroll');
        expect(matched.length).toBe(1);
        expect(matched[0].title).toBe('Katherine Carroll joins Runway 7 NYFW');
        expect(matched[0].publishedDate).toBe('2026-12-05');

        const ogHtml = `
            <html><head>
                <meta property="og:title" content="Katherine Carroll — Runway 7" />
                <meta property="og:description" content="Colombian designer at New York Fashion Week." />
                <meta property="og:site_name" content="Runway 7 Fashion" />
            </head></html>
        `;
        const og = parseOpenGraphHtml(ogHtml, 'https://runway7fashion.com/katherine-carroll/');
        expect(og.title).toBe('Katherine Carroll — Runway 7');
        expect(og.sourceName).toBe('Runway 7 Fashion');

        // Bilingüe ES / EN
        expect(formatEditorialDate('2027-02-10', 'es')).toBe('10 de febrero de 2027');
        expect(formatEditorialDate('2027-02-10', 'en')).toBe('February 10, 2027');
        expect(pickLocalizedText('es', 'EL JOURNAL', 'THE JOURNAL')).toBe('EL JOURNAL');
        expect(pickLocalizedText('en', 'EL JOURNAL', 'THE JOURNAL')).toBe('THE JOURNAL');
        expect(slugifyEditorialText('Barranquilla: Alma del Caribe 2027!')).toBe(
            'barranquilla-alma-del-caribe-2027',
        );

        // Validaciones de borradores
        expect(validateEditorialEventDraft(SEED_RUNWAY7_EVENT).isValid).toBe(true);
        expect(validateEditorialPostDraft(SEED_EDITORIAL_POSTS[0]).isValid).toBe(true);
        expect(
            validateEditorialEventDraft({ ...SEED_RUNWAY7_EVENT, external_url: 'http://insecure.com' })
                .isValid,
        ).toBe(false);
    });

    test('JRN-T05: Integración en landing sin alterar su esencia, aislamiento M09 y renderizado responsive de imágenes en Chromium', async ({
        page,
    }) => {
        const homeSrc = readWorkspaceText('app/index.tsx');
        const layoutSrc = readWorkspaceText('app/_layout.tsx');

        // La landing conserva intactas todas sus secciones aprobadas e integra The Journal
        expect(homeSrc).toContain('EditorialJournalSection');
        expect(homeSrc).toContain('editorial_model_smooth.png');
        expect(homeSrc).toContain('trustGovernanceSection');
        expect(homeSrc).toContain('PublicFooter');

        // Rutas públicas y privadas correctamente separadas sin colisión
        expect(layoutSrc).toContain("currentGroup === 'journal'");
        expect(layoutSrc).toContain("pathname === '/journal-admin'");
        expect(layoutSrc).toContain("pathname === '/journal-studio'");

        // Aislamiento M09 intacto: app/(client) no importa servicios editoriales
        const { cwd, fsMod, pathMod } = getNodeHelpers();
        const walkClient = (dir: string): string[] => {
            const out: string[] = [];
            for (const entry of fsMod.readdirSync(dir, { withFileTypes: true })) {
                const full = pathMod.join(dir, entry.name);
                if (entry.isDirectory()) out.push(...walkClient(full));
                else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
            }
            return out;
        };
        for (const file of walkClient(pathMod.join(cwd, 'app/(client)'))) {
            const content = String(fsMod.readFileSync(file, 'utf8'));
            expect(content).not.toContain('editorialMediaService');
            expect(content).not.toContain('editorial_sources');
        }

        // Validación visual real en Chromium (escritorio 1280x800 y móvil 375x812) de los 5 originales
        const nodeBuffer = (
            globalThis as unknown as {
                Buffer: { from(b: Uint8Array): { toString(enc: string): string } };
            }
        ).Buffer;
        const imagesBase64 = [
            'assets/journal/runway7/save-the-date-courtyard.jpg',
            'assets/journal/runway7/buy-tickets-sunset-sand.jpg',
            'assets/journal/runway7/save-the-date-atelier-lace.jpg',
            'assets/journal/runway7/watch-nyfw-live-tropical.jpg',
            'assets/journal/runway7/buy-tickets-silver-gala.jpg',
        ].map((rel) => {
            const bytes = fsMod.readFileSync(pathMod.join(cwd, rel)) as Uint8Array;
            const b64 = nodeBuffer.from(bytes).toString('base64');
            return { rel, src: `data:image/jpeg;base64,${b64}` };
        });

        const html = `
            <!doctype html>
            <html lang="es">
            <head>
                <meta charset="utf-8" />
                <style>
                    * { box-sizing: border-box; margin: 0; padding: 0; }
                    body { background: #F9F6F0; font-family: Georgia, serif; padding: 16px; }
                    .hero { display: flex; flex-wrap: wrap; gap: 20px; background: #171411; padding: 20px; border-radius: 6px; }
                    .hero img { width: 100%; max-width: 340px; height: auto; object-fit: contain; display: block; }
                    .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 14px; margin-top: 20px; }
                    .gallery img { width: 100%; height: auto; object-fit: contain; display: block; background: #171411; }
                </style>
            </head>
            <body>
                <section class="hero">
                    <img id="hero-img" src="${imagesBase64[0].src}" alt="Runway 7 Hero" />
                    <div style="color:#F9F6F0;flex:1;min-width:240px;">
                        <h1>BARRANQUILLA LLEGA A NUEVA YORK</h1>
                        <p>Barranquilla: Alma del Caribe · 10 de febrero de 2027 · 7:00 PM</p>
                    </div>
                </section>
                <section class="gallery">
                    ${imagesBase64
                        .slice(1)
                        .map((img, i) => `<img class="gal-img" data-idx="${i}" src="${img.src}" alt="Gallery ${i + 1}" />`)
                        .join('')}
                </section>
            </body>
            </html>
        `;

        for (const vp of [
            { width: 1280, height: 800 },
            { width: 375, height: 812 },
        ]) {
            await page.setViewportSize(vp);
            await page.setContent(html, { waitUntil: 'load' });
            const metrics = await page.evaluate(() => {
                const imgs = Array.from(document.querySelectorAll('img'));
                return {
                    count: imgs.length,
                    allLoaded: imgs.every((img) => img.complete && img.naturalWidth > 0),
                    allPreserveRatio: imgs.every((img) => {
                        const rect = img.getBoundingClientRect();
                        const natRatio = img.naturalWidth / img.naturalHeight;
                        const renRatio = rect.width / rect.height;
                        return Math.abs(natRatio - renRatio) < 0.03;
                    }),
                    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
                };
            });
            expect(metrics.count).toBe(5);
            expect(metrics.allLoaded).toBe(true);
            expect(metrics.allPreserveRatio).toBe(true);
            expect(metrics.overflowX).toBe(false);
        }
    });

    test('JRN-T06: Restricciones SQL de URLs compatibles con PostgreSQL 17 (<=255) y casos límite (válidas, inválidas, vacías, cortas y >1008)', () => {
        const sql = readWorkspaceText(MIGRATION_PATH);

        // Ningún cuantificador {m,n} en regex SQL puede exceder RE_DUP_MAX (255) en PostgreSQL 17
        expect(sql).not.toContain('{4,1000}');
        const quantifierMatches = sql.match(/~\s*'[^']*\{(\d+),(\d+)\}[^']*'/g) || [];
        for (const q of quantifierMatches) {
            const bounds = q.match(/\{(\d+),(\d+)\}/);
            if (bounds) {
                expect(Number(bounds[1])).toBeLessThanOrEqual(255);
                expect(Number(bounds[2])).toBeLessThanOrEqual(255);
            }
        }

        // Exactitud en las tres restricciones de columna
        expect(sql).toContain(
            "external_url ~ '^https://[^\\s]+$' AND pg_catalog.char_length(external_url) BETWEEN 12 AND 1008",
        );
        expect(sql).toContain(
            "external_source_url ~ '^https://[^\\s]+$' AND pg_catalog.char_length(external_source_url) BETWEEN 12 AND 1008",
        );
        expect(sql).toContain(
            "source_url ~ '^https://[^\\s]+$' AND pg_catalog.char_length(source_url) BETWEEN 12 AND 1008",
        );

        // Evaluador equivalente al CHECK de PostgreSQL 17
        const matchesPgUrlCheck = (url: string): boolean =>
            /^https:\/\/[^\s]+$/.test(url) && url.length >= 12 && url.length <= 1008;

        const validRunwayUrl = 'https://runway7fashion.com/katherine-carroll/';
        const minValidUrl = 'https://a.co'; // 12 chars exactos
        const tooShortUrl = 'https://a.c'; // 11 chars (< 12)
        const maxValidUrl = `https://example.com/${'a'.repeat(1008 - 'https://example.com/'.length)}`; // 1008 chars
        const tooLongUrl = `${maxValidUrl}x`; // 1009 chars (> 1008)

        expect(minValidUrl.length).toBe(12);
        expect(tooShortUrl.length).toBe(11);
        expect(maxValidUrl.length).toBe(1008);
        expect(tooLongUrl.length).toBe(1009);

        // Casos válidos
        expect(matchesPgUrlCheck(validRunwayUrl)).toBe(true);
        expect(matchesPgUrlCheck(minValidUrl)).toBe(true);
        expect(matchesPgUrlCheck(maxValidUrl)).toBe(true);
        expect(isSafeHttpsUrl(validRunwayUrl)).toBe(true);

        // Casos inválidos, vacíos, cortos y superiores al límite
        expect(matchesPgUrlCheck('')).toBe(false);
        expect(matchesPgUrlCheck('   ')).toBe(false);
        expect(matchesPgUrlCheck('http://runway7fashion.com/katherine-carroll/')).toBe(false);
        expect(matchesPgUrlCheck('https://runway7fashion.com/con espacio')).toBe(false);
        expect(matchesPgUrlCheck('javascript:alert(1)')).toBe(false);
        expect(matchesPgUrlCheck(tooShortUrl)).toBe(false);
        expect(matchesPgUrlCheck(tooLongUrl)).toBe(false);

        expect(isSafeHttpsUrl('')).toBe(false);
        expect(isSafeHttpsUrl('http://runway7fashion.com')).toBe(false);
        expect(
            validateEditorialSourceDraft({
                name: 'Runway 7',
                source_url: '',
                source_type: 'rss',
            }).isValid,
        ).toBe(false);
        expect(
            validateEditorialSourceDraft({
                name: 'Runway 7',
                source_url: 'http://runway7fashion.com/feed/',
                source_type: 'rss',
            }).isValid,
        ).toBe(false);
    });
});
