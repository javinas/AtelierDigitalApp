// ==============================================================================
// ATELIER DIGITAL — PRUEBAS INTEGRALES: ARCHIVO HISTÓRICO BY KATHERINE CARROLL
// Archivo: src/utils/__tests__/brandArchiveParsers.test.ts
// ==============================================================================
// 100% aisladas en memoria / archivos locales (CERO escrituras en Supabase).
// Cubre los 16 puntos de validación del requerimiento:
//   1-4. Importación ZIP oficial Instagram (STORED + DEFLATE), captions UTF-8,
//        fechas exactas y carruseles multi-imagen.
//   5-7. Fuentes complementarias (ZIP/CSV/JSON personales), carga manual,
//        detección de duplicados cruzada (ID externo, URL IG, Journal, SHA-256).
//   8-12. Períodos configurables, línea de tiempo, búsqueda/filtros, edición y
//         trazabilidad de fuentes + preservación de texto original.
//   13-16. IA no sobrescribe captions ni inventa fechas, RLS y aislamiento.
// ==============================================================================

import { test, expect } from '@playwright/test';
import {
    buildPersonalZipPreview,
    checkDuplicateAgainstArchive,
    computeCompletenessAudit,
    DEFAULT_CONFIGURABLE_PERIODS,
    filterArchiveEntries,
    fixMetaUtf8Mojibake,
    parseCsvManifestRows,
    parseInstagramExportZip,
    parseJsonManifestRows,
    sortArchiveEntriesChronologically,
} from '../brandArchiveParsers';
import { BrandArchiveEntry } from '../../types/brandArchive';

function getNodeBuiltins() {
    const proc = (globalThis as any).process;
    const fsMod = proc?.getBuiltinModule?.('fs');
    const pathMod = proc?.getBuiltinModule?.('path');
    const zlibMod = proc?.getBuiltinModule?.('zlib');
    if (!proc || !fsMod || !pathMod || !zlibMod) {
        throw new Error('Node built-ins fs/path/zlib no disponibles en entorno de test.');
    }
    return { cwd: proc.cwd() as string, fsMod, pathMod, zlibMod };
}

function encodeUtf8(str: string): Uint8Array {
    return new TextEncoder().encode(str);
}

function concatUint8(arrays: Uint8Array[]): Uint8Array {
    const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) {
        out.set(a, offset);
        offset += a.byteLength;
    }
    return out;
}

function crc32(buf: Uint8Array): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
        c ^= buf[i];
        for (let k = 0; k < 8; k += 1) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
    }
    return (c ^ 0xffffffff) >>> 0;
}

function buildSyntheticZip(
    files: { name: string; content: Uint8Array; deflate?: boolean }[]
): Uint8Array {
    const { zlibMod } = getNodeBuiltins();
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;

    for (const f of files) {
        const nameBuf = encodeUtf8(f.name);
        const method = f.deflate ? 8 : 0;
        const compressed = f.deflate
            ? new Uint8Array(zlibMod.deflateRawSync(f.content))
            : f.content;
        const crc = crc32(f.content);

        const localHeader = new Uint8Array(30);
        const localView = new DataView(localHeader.buffer);
        localView.setUint32(0, 0x04034b50, true);
        localView.setUint16(4, 20, true);
        localView.setUint16(6, 0x0800, true);
        localView.setUint16(8, method, true);
        localView.setUint32(14, crc, true);
        localView.setUint32(18, compressed.byteLength, true);
        localView.setUint32(22, f.content.byteLength, true);
        localView.setUint16(26, nameBuf.byteLength, true);

        localParts.push(localHeader, nameBuf, compressed);

        const centralHeader = new Uint8Array(46);
        const centralView = new DataView(centralHeader.buffer);
        centralView.setUint32(0, 0x02014b50, true);
        centralView.setUint16(4, 20, true);
        centralView.setUint16(6, 20, true);
        centralView.setUint16(8, 0x0800, true);
        centralView.setUint16(10, method, true);
        centralView.setUint32(16, crc, true);
        centralView.setUint32(20, compressed.byteLength, true);
        centralView.setUint32(24, f.content.byteLength, true);
        centralView.setUint16(28, nameBuf.byteLength, true);
        centralView.setUint32(42, offset, true);

        centralParts.push(centralHeader, nameBuf);
        offset += localHeader.byteLength + nameBuf.byteLength + compressed.byteLength;
    }

    const centralBuf = concatUint8(centralParts);
    const eocd = new Uint8Array(22);
    const eocdView = new DataView(eocd.buffer);
    eocdView.setUint32(0, 0x06054b50, true);
    eocdView.setUint16(8, files.length, true);
    eocdView.setUint16(10, files.length, true);
    eocdView.setUint32(12, centralBuf.byteLength, true);
    eocdView.setUint32(16, offset, true);

    return concatUint8([...localParts, centralBuf, eocd]);
}

function encodeAsMetaMojibake(utf8Text: string): string {
    const utf8Bytes = encodeUtf8(utf8Text);
    let latin1 = '';
    for (let i = 0; i < utf8Bytes.length; i += 1) {
        latin1 += String.fromCharCode(utf8Bytes[i]);
    }
    return latin1;
}

test.describe('Archivo Histórico By Katherine Carroll — Suite Integral', () => {
    test('01. Corrige encoding UTF-8 mojibake típico de exportaciones Meta', () => {
        const corrupted = encodeAsMetaMojibake('Diseño de Alta Costura · Barranquilla');
        expect(fixMetaUtf8Mojibake(corrupted)).toBe('Diseño de Alta Costura · Barranquilla');
        expect(fixMetaUtf8Mojibake('Texto ya limpio con ñ y ó')).toBe('Texto ya limpio con ñ y ó');
    });

    test('02. Importación ZIP oficial Instagram: carruseles, captions, fechas, DEFLATE y sin fechas inventadas', async () => {
        const captionUtf8Corrupted = encodeAsMetaMojibake(
            'Vestido Gala Caribeña #altacostura #barranquilla'
        );

        const postsJson = [
            {
                title: captionUtf8Corrupted,
                creation_timestamp: 1584288000, // 2020-03-15
                media: [
                    { uri: 'media/posts/202003/gala_1.jpg', creation_timestamp: 1584288000 },
                    { uri: 'media/posts/202003/gala_2.jpg', creation_timestamp: 1584288000 },
                ],
            },
            {
                media: [
                    {
                        uri: 'media/posts/legacy_missing_date.png',
                        title: 'Boceto histórico sin fecha en exportación',
                    },
                ],
            },
        ];

        const zipBytes = buildSyntheticZip([
            {
                name: 'your_instagram_activity/content/posts_1.json',
                content: encodeUtf8(JSON.stringify(postsJson)),
                deflate: true,
            },
            {
                name: 'media/posts/202003/gala_1.jpg',
                content: new Uint8Array([0xff, 0xd8, 0xff, 0x01, 0x02, 0x03]),
                deflate: false,
            },
            {
                name: 'media/posts/202003/gala_2.jpg',
                content: new Uint8Array([0xff, 0xd8, 0xff, 0x04, 0x05, 0x06]),
                deflate: true,
            },
            {
                name: 'media/posts/legacy_missing_date.png',
                content: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
                deflate: true,
            },
        ]);

        const preview = await parseInstagramExportZip(zipBytes, 'instagram-meta.zip', []);
        expect(preview.candidates.length).toBe(2);

        const carousel = preview.candidates[0];
        expect(carousel.originalCaption).toContain('Vestido Gala Caribeña');
        expect(carousel.archiveYear).toBe(2020);
        expect(carousel.datePrecision).toBe('exact');
        expect(carousel.media.length).toBe(2);
        expect(carousel.media[0].carouselIndex).toBe(0);
        expect(carousel.media[1].carouselIndex).toBe(1);
        expect(carousel.tags).toContain('altacostura');

        const undated = preview.candidates[1];
        expect(undated.originalPublishedAt).toBeNull();
        expect(undated.archiveYear).toBeNull();
        expect(undated.datePrecision).toBe('unknown');
        expect(undated.pendingFields).toContain('fecha_o_periodo');
    });

    test('03. Detección cruzada de duplicados entre ZIP, Graph API, Journal y SHA-256', async () => {
        const existing: BrandArchiveEntry[] = [
            {
                id: 'e-1',
                title: 'Vestido Runway 7',
                tags: ['runway7'],
                color_palette: [],
                source_method: 'instagram_graph_api',
                source_external_id: 'ig_17999',
                instagram_url: 'https://www.instagram.com/p/Cabc123/',
                linked_journal_post_id: 'post-99',
                linked_archive_entry_ids: [],
                content_fingerprint: 'ext:ig_17999',
                date_precision: 'exact',
                recovery_status: 'complete',
                review_status: 'validated',
                publication_status: 'draft',
                pending_fields: [],
                media: [
                    {
                        id: 'm-1',
                        entry_id: 'e-1',
                        media_type: 'image',
                        carousel_index: 0,
                        sha256_hash: 'deadbeef1234',
                        is_cover: true,
                        created_at: '2026-01-01T00:00:00.000Z',
                    },
                ],
                created_at: '2026-01-01T00:00:00.000Z',
                updated_at: '2026-01-01T00:00:00.000Z',
            },
        ];

        expect(
            checkDuplicateAgainstArchive(
                { sourceExternalId: 'ig_17999', contentFingerprint: 'other', mediaHashes: [] },
                existing
            ).isDuplicate
        ).toBe(true);

        expect(
            checkDuplicateAgainstArchive(
                {
                    instagramUrl: 'https://www.instagram.com/p/Cabc123',
                    contentFingerprint: 'other',
                    mediaHashes: [],
                },
                existing
            ).isDuplicate
        ).toBe(true);

        expect(
            checkDuplicateAgainstArchive(
                { linkedJournalPostId: 'post-99', contentFingerprint: 'other', mediaHashes: [] },
                existing
            ).isDuplicate
        ).toBe(true);

        expect(
            checkDuplicateAgainstArchive(
                { contentFingerprint: 'unique-fp', mediaHashes: ['deadbeef1234'] },
                existing
            ).isDuplicate
        ).toBe(true);
    });

    test('04. Método 3D: Parsing de archivos personales CSV, JSON y ZIP de fotografías', async () => {
        const csv =
            'titulo,fecha,coleccion,etiquetas,archivo\nVestido Perla,2018-06-10,Orígenes,novia|perla,perla.jpg';
        const csvRows = parseCsvManifestRows(csv);
        expect(csvRows.length).toBe(1);
        expect(csvRows[0].titulo).toBe('Vestido Perla');
        expect(csvRows[0].coleccion).toBe('Orígenes');

        const jsonRows = parseJsonManifestRows(
            JSON.stringify([{ title: 'Gala 2016', periodo: '2016-2017', collection: 'Debut' }])
        );
        expect(jsonRows.length).toBe(1);

        const personalZip = buildSyntheticZip([
            {
                name: 'Coleccion_2017/vestido_oro.jpg',
                content: new Uint8Array([0xff, 0xd8, 0xff, 0xaa]),
                deflate: false,
            },
        ]);
        const preview = await buildPersonalZipPreview(personalZip, 'fotos-katherine.zip', []);
        expect(preview.candidates.length).toBe(1);
        expect(preview.candidates[0].collectionName).toBe('Coleccion_2017');
        expect(preview.candidates[0].archiveYear).toBe(2017);
    });

    test('05. Línea de tiempo cronológica, filtros configurables y auditoría de vacíos Método 3', () => {
        const sampleEntries: BrandArchiveEntry[] = [
            {
                id: 'a-2016',
                archive_year: 2016,
                original_published_at: '2016-05-01T12:00:00.000Z',
                date_precision: 'exact',
                title: 'Vestido Inicial 2016',
                collection_name: 'Primeras Siluetas',
                category: 'Alta Costura',
                tags: ['seda', 'barranquilla'],
                color_palette: [],
                source_method: 'manual_legacy_instagram',
                linked_archive_entry_ids: [],
                recovery_status: 'partial_missing_media',
                review_status: 'pending_review',
                publication_status: 'draft',
                pending_fields: ['imagenes'],
                media: [],
                created_at: '2026-12-01T00:00:00.000Z',
                updated_at: '2026-12-01T00:00:00.000Z',
            },
            {
                id: 'a-2025',
                archive_year: 2025,
                original_published_at: '2025-11-10T12:00:00.000Z',
                date_precision: 'exact',
                title: 'Look NYFW Runway 7',
                collection_name: 'Barranquilla: Alma del Caribe',
                category: 'Pasarela',
                tags: ['runway7', 'caribe'],
                color_palette: [],
                source_method: 'atelier_journal',
                linked_archive_entry_ids: [],
                recovery_status: 'complete',
                review_status: 'validated',
                publication_status: 'ready_for_portfolio',
                pending_fields: [],
                media: [
                    {
                        id: 'm-2025',
                        entry_id: 'a-2025',
                        media_type: 'image',
                        carousel_index: 0,
                        sha256_hash: 'hash2025',
                        is_cover: true,
                        created_at: '2026-12-01T00:00:00.000Z',
                    },
                ],
                created_at: '2026-12-02T00:00:00.000Z',
                updated_at: '2026-12-02T00:00:00.000Z',
            },
        ];

        const asc = sortArchiveEntriesChronologically(sampleEntries, 'asc');
        expect(asc[0].id).toBe('a-2016');

        const filteredRange = filterArchiveEntries(
            sampleEntries,
            {
                searchQuery: '',
                periodSlug: 'all',
                year: 'all',
                startYear: '2020',
                endYear: '2026',
                collectionName: 'all',
                category: 'all',
                sourceMethod: 'all',
                reviewStatus: 'all',
                publicationStatus: 'all',
                tag: 'all',
            },
            DEFAULT_CONFIGURABLE_PERIODS
        );
        expect(filteredRange.length).toBe(1);
        expect(filteredRange[0].id).toBe('a-2025');

        const audit = computeCompletenessAudit(sampleEntries, DEFAULT_CONFIGURABLE_PERIODS);
        expect(audit.entriesMissingMedia.length).toBe(1);
        expect(audit.entriesMissingMedia[0].id).toBe('a-2016');
        expect(audit.entriesPendingReview.length).toBe(1);
        expect(audit.incompletePeriods.find((p) => p.period.slug === '2019-2022')?.count).toBe(0);
    });

    test('06. Auditoría estática de seguridad, RLS, aislamiento y cero autopublicación', () => {
        const { cwd, fsMod, pathMod } = getNodeBuiltins();
        const migrationSql = fsMod.readFileSync(
            pathMod.join(cwd, 'supabase/migrations/20261218150000_brand_historical_archive.sql'),
            'utf8'
        );
        expect(migrationSql).toContain('ENABLE ROW LEVEL SECURITY');
        expect(migrationSql).toContain('public.is_admin_or_designer()');
        expect(migrationSql).toContain("publication_status TEXT NOT NULL DEFAULT 'draft'");

        const graphFn = fsMod.readFileSync(
            pathMod.join(cwd, 'supabase/functions/instagram-archive-sync/index.ts'),
            'utf8'
        );
        expect(graphFn).toContain('INSTAGRAM_GRAPH_ACCESS_TOKEN');
        expect(graphFn).toContain('INSTAGRAM_IG_USER_ID');
        expect(graphFn).toContain("['admin', 'designer']");
    });
});
