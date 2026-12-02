// ==============================================================================
// ATELIER DIGITAL — UTILIDADES PURAS M09 P2: BOCETOS, PALETA Y TELAS CURADAS
// Archivo: src/utils/portalSketchesAndFabrics.ts
// ==============================================================================
// Lógica pura, determinista y fail-closed sin dependencias de diseño interno,
// costos, proveedores, rutas Storage ni clientes Supabase:
// - Traducción editorial de códigos M04 (silueta, escote, manga, acabados, roles)
//   y M05 (categorías textiles, perfiles de caída).
// - Agrupación curada de ítems por moodboard elegible (in_review / approved),
//   excluyendo editorial_note y textos libres de fabric_swatch (D1, D2, D4).
// - Deduplicación defensiva de textiles por (creation_id, material_id) (D3).
// - Evaluación de expiración efímera de URLs firmadas (TTL <= 600 s).
// ==============================================================================

import {
    PORTAL_MOODBOARD_VISIBLE_ITEM_TYPES,
    PORTAL_MOODBOARD_VISIBLE_STATUSES,
    PortalCreationMaterialView,
    PortalCreationMoodboardView,
    PortalMaterialSourceKind,
    PortalMoodboardItemType,
    PortalMoodboardItemView,
    PortalViewReadResult,
} from '../types/portal';

const SILHOUETTE_LABELS: Record<string, string> = {
    hourglass_corset: 'Reloj de Arena · Corsetería Interna',
    evase_imperial: 'Línea Evasé Imperial en Mikado',
    mermaid_bias: 'Sirena Escultural al Bies',
    tailored_bespoke: 'Sastrería Estructurada Bespoke',
    column_draped: 'Columna Helénica Drapeada',
    princess_volume: 'Volumen Real de Alta Costura',
};

const NECKLINE_LABELS: Record<string, string> = {
    sweetheart_deep: 'Corazón Profundo con Tul Ilusión',
    bateau_royal: 'Bateau (Barco) sobre Clavícula',
    peak_lapel: 'Solapa Sastre en Punta de Lanza',
    asymmetric_moulage: 'Asimétrico Drapeado sobre Hombro',
    halter_couture: 'Halter Escultórico Espalda Descubierta',
    portrait_off_shoulder: 'Escote Retrato Hombros Caídos',
};

const SLEEVE_LABELS: Record<string, string> = {
    sleeveless_clean: 'Sisa Limpia Pulida en Seda',
    tailored_two_piece: 'Manga Sastre de Dos Hojas con Ojales',
    bishop_silk: 'Manga Obispo en Chiffon Translúcido',
    juliet_structured: 'Manga Julieta con Copa Estructurada',
    cape_draped: 'Manga Capa Fluida Integrada',
    french_three_quarter: 'Manga Francesa 3/4 Entallada',
};

const COLOR_FINISH_LABELS: Record<string, string> = {
    matte: 'Mate',
    satin: 'Satén',
    silk_sheen: 'Brillo de Seda',
    metallic: 'Metálico',
    translucent: 'Translúcido',
    velvet: 'Terciopelo',
};

const COLOR_ROLE_LABELS: Record<string, string> = {
    primary: 'Color Principal',
    secondary: 'Secundario',
    accent: 'Acento',
    lining: 'Forro',
    embroidery: 'Bordado',
};

const MOODBOARD_STATUS_LABELS: Record<string, string> = {
    in_review: 'En Curaduría de Atelier',
    approved: 'Concepto Aprobado',
};

const MOODBOARD_ITEM_TYPE_LABELS: Record<PortalMoodboardItemType, string> = {
    sketch: 'Boceto de Autor',
    fabric_swatch: 'Muestra Textil',
    silhouette_ref: 'Referencia de Silueta',
    detail_finish: 'Detalle Artesanal',
    color_inspiration: 'Inspiración Cromática',
};

const MATERIAL_CATEGORY_LABELS: Record<string, string> = {
    fabric: 'Tejido Principal',
    lining: 'Forrería',
    interfacing: 'Entretela Estructural',
    notions: 'Mercería de Alta Costura',
    trims: 'Pasamanería y Encaje',
    hardware: 'Herrajes de Autor',
    beading: 'Pedrería y Cristales',
    embroidery: 'Bordado Artesanal',
};

const DRAPE_PROFILE_LABELS: Record<string, string> = {
    fluid: 'Caída Fluida',
    structured: 'Estructurada',
    crisp: 'Armada / Crujiente',
    sheer: 'Etérea / Translúcida',
    heavy: 'Cuerpo Pesado',
    stretch: 'Elástica Controlada',
    delicate: 'Delicada / Sutil',
};

const SAFE_EDITORIAL_IMAGE_KEYS = new Set([
    'jacket',
    'bodice',
    'dress',
    'coat',
    'corset',
    'skirt',
    'pants',
    'blouse',
    'shirt',
    'sleeve',
]);

export function formatPortalSilhouetteLabel(code?: string | null): string | null {
    if (!code) return null;
    const clean = code.trim();
    if (!clean) return null;
    return SILHOUETTE_LABELS[clean] || clean.replace(/_/g, ' ');
}

export function formatPortalNecklineLabel(code?: string | null): string | null {
    if (!code) return null;
    const clean = code.trim();
    if (!clean) return null;
    return NECKLINE_LABELS[clean] || clean.replace(/_/g, ' ');
}

export function formatPortalSleeveLabel(code?: string | null): string | null {
    if (!code) return null;
    const clean = code.trim();
    if (!clean) return null;
    return SLEEVE_LABELS[clean] || clean.replace(/_/g, ' ');
}

export function formatPortalColorFinish(finish?: string | null): string {
    if (!finish) return 'Acabado Atelier';
    const clean = finish.trim();
    return COLOR_FINISH_LABELS[clean] || clean;
}

export function formatPortalColorRole(role?: string | null): string {
    if (!role) return 'Acento';
    const clean = role.trim();
    return COLOR_ROLE_LABELS[clean] || clean;
}

export function formatPortalMoodboardStatus(status?: string | null): string {
    if (!status) return 'Concepto Editorial';
    return MOODBOARD_STATUS_LABELS[status.trim()] || 'Concepto Editorial';
}

export function formatPortalMoodboardItemType(itemType: PortalMoodboardItemType): string {
    return MOODBOARD_ITEM_TYPE_LABELS[itemType] || 'Referencia Visual';
}

export function formatPortalMaterialCategory(category?: string | null): string {
    if (!category) return 'Material Seleccionado';
    const clean = category.trim().toLowerCase();
    return MATERIAL_CATEGORY_LABELS[clean] || category;
}

export function formatPortalDrapeProfile(drape?: string | null): string | null {
    if (!drape) return null;
    const clean = drape.trim().toLowerCase();
    return DRAPE_PROFILE_LABELS[clean] || drape;
}

export function isPortalSafeEditorialImageKey(key?: string | null): boolean {
    if (!key) return false;
    return SAFE_EDITORIAL_IMAGE_KEYS.has(key.trim().toLowerCase());
}

export function isValidHexColor(hex?: string | null): string {
    if (!hex) return '#C5A880';
    const clean = hex.trim();
    return /^#[0-9a-f]{3,8}$/i.test(clean) ? clean : '#C5A880';
}

export interface GroupedPortalMoodboard {
    moodboard: PortalCreationMoodboardView;
    items: PortalMoodboardItemView[];
}

export interface PortalMoodboardGalleryData {
    groups: GroupedPortalMoodboard[];
    orphanItems: PortalMoodboardItemView[];
    totalMoodboards: number;
    totalItems: number;
}

/**
 * Agrupa elementos curados por moodboard elegible (`in_review` / `approved`),
 * aplicando doble filtro de exclusión D1/D2/D4 para defense-in-depth en UI.
 */
export function groupPortalMoodboardData(params: {
    moodboards: PortalCreationMoodboardView[];
    items: PortalMoodboardItemView[];
}): PortalMoodboardGalleryData {
    const visibleMoodboards = params.moodboards.filter((mb) =>
        (PORTAL_MOODBOARD_VISIBLE_STATUSES as readonly string[]).includes(mb.status)
    );
    const eligibleBoardIdSet = new Set(visibleMoodboards.map((mb) => mb.id.toLowerCase()));

    const safeItems = params.items
        .filter((item) =>
            (PORTAL_MOODBOARD_VISIBLE_ITEM_TYPES as readonly string[]).includes(item.item_type)
        )
        .filter(
            (item) =>
                item.moodboard_id !== null &&
                eligibleBoardIdSet.has(item.moodboard_id.toLowerCase())
        )
        .map((item) =>
            item.item_type === 'fabric_swatch'
                ? { ...item, subtitle: null, description: null }
                : item
        )
        .sort((a, b) => {
            if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
            return a.id.localeCompare(b.id);
        });

    const groups: GroupedPortalMoodboard[] = visibleMoodboards.map((mb) => ({
        moodboard: mb,
        items: safeItems.filter(
            (item) => item.moodboard_id?.toLowerCase() === mb.id.toLowerCase()
        ),
    }));

    return {
        groups,
        orphanItems: [],
        totalMoodboards: groups.length,
        totalItems: safeItems.length,
    };
}

/**
 * Deduplica defensivamente textiles M05 por (creation_id, material_id).
 */
export function deduplicatePortalCreationMaterials(
    materials: PortalCreationMaterialView[]
): PortalCreationMaterialView[] {
    const dedupMap = new Map<string, PortalCreationMaterialView>();
    for (const mat of materials) {
        const key = `${mat.creation_id.toLowerCase()}:${mat.material_id.toLowerCase()}`;
        if (!dedupMap.has(key)) {
            dedupMap.set(key, mat);
        } else {
            const prev = dedupMap.get(key)!;
            const sourceKind: PortalMaterialSourceKind =
                prev.source_kind !== mat.source_kind || prev.source_kind === 'both'
                    ? 'both'
                    : prev.source_kind;
            dedupMap.set(key, {
                ...prev,
                source_kind: sourceKind,
                display_order: Math.min(prev.display_order, mat.display_order),
                has_storage_image: prev.has_storage_image || mat.has_storage_image,
            });
        }
    }
    return Array.from(dedupMap.values()).sort((a, b) => {
        if (a.display_order !== b.display_order) {
            return a.display_order - b.display_order;
        }
        return a.material_name.localeCompare(b.material_name, 'es');
    });
}

/**
 * Verifica si una URL firmada efímera ha expirado o está dentro de la ventana de
 * seguridad previa a expiración (por defecto 20 segundos).
 */
export function isSignedMediaExpiredOrExpiringSoon(
    expiresAtIso: string | null | undefined,
    nowMs: number = Date.now(),
    bufferMs: number = 20_000
): boolean {
    if (!expiresAtIso) return true;
    const expiresMs = Date.parse(expiresAtIso);
    if (!Number.isFinite(expiresMs)) return true;
    return nowMs + bufferMs >= expiresMs;
}

export type PortalP2SectionLoadKind =
    | 'loading'
    | 'ready'
    | 'empty'
    | 'view_unavailable'
    | 'unauthorized'
    | 'recoverable_error';

/**
 * Clasifica el estado visual de secciones P2 sin transformar jamás errores 42501
 * o errores de red en falsos estados vacíos.
 */
export function classifyPortalP2SectionState<T>(
    result: PortalViewReadResult<T[]> | null,
    isLoading: boolean
): PortalP2SectionLoadKind {
    if (isLoading && !result) {
        return 'loading';
    }
    if (!result) {
        return 'loading';
    }
    if (result.ok) {
        return result.data.length > 0 ? 'ready' : 'empty';
    }
    if (result.status === 'unauthorized' || result.status === 'inactive_access') {
        return 'unauthorized';
    }

    // Diferenciación H-05: vista SQL aún no disponible (PGRST205/42P01 genuino)
    // vs fallo transitorio de red/gateway (classifyViewReadError sintetiza PGRST205
    // cuando un fallo 'Failed to fetch' llega sin error.code).
    const normalizedCode = String(result.errorCode || '').toUpperCase();
    const lowerMsg = String(result.errorMessage || '').toLowerCase();
    const isTransientNetworkMessage =
        lowerMsg.includes('failed to fetch') ||
        lowerMsg.includes('network request failed') ||
        lowerMsg.includes('fetcherror') ||
        lowerMsg.includes('timeout') ||
        lowerMsg.includes('service unavailable') ||
        lowerMsg.includes('bad gateway') ||
        lowerMsg.includes('gateway timeout');

    const isSchemaViewMissing =
        result.status === 'backend_unavailable' &&
        !isTransientNetworkMessage &&
        (normalizedCode === 'PGRST205' || normalizedCode === '42P01');

    if (isSchemaViewMissing) {
        return 'view_unavailable';
    }
    return 'recoverable_error';
}
