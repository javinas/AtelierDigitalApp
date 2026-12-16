// ==============================================================================
// ATELIER DIGITAL — MÓDULO 05: PRESETS Y SUGERENCIAS DE ALTA COSTURA
// Archivo: src/components/commercial/materialPresets.ts
// ==============================================================================

import {
    MaterialCategory,
    StockAdjustmentType,
    SupplierCurrency,
} from '../../types/commercial';

export interface CoutureColorSwatch {
    name: string;
    hex: string;
    family: 'neutrals' | 'golds' | 'earths' | 'jewels';
}

export const HAUTE_COUTURE_COLOR_SWATCHES: CoutureColorSwatch[] = [
    { name: 'Blanco Ópalo', hex: '#FBF9F5', family: 'neutrals' },
    { name: 'Marfil Perla', hex: '#F7F2E7', family: 'neutrals' },
    { name: 'Marfil Cálido', hex: '#F8F2E9', family: 'neutrals' },
    { name: 'Crema Seda', hex: '#EFE6D5', family: 'neutrals' },
    { name: 'Champagne', hex: '#E5D2B5', family: 'golds' },
    { name: 'Arena Dorada', hex: '#E6D7C3', family: 'golds' },
    { name: 'Nude Ilusión', hex: '#EAD7C8', family: 'neutrals' },
    { name: 'Oro Viejo', hex: '#C5A880', family: 'golds' },
    { name: 'Oro Champagne', hex: '#A78350', family: 'golds' },
    { name: 'Marrón Claro / Camel', hex: '#C19A6B', family: 'earths' },
    { name: 'Bronce Sombra', hex: '#8A6A4A', family: 'earths' },
    { name: 'Cobre Antiguo', hex: '#B87352', family: 'earths' },
    { name: 'Terracota Seda', hex: '#9E4738', family: 'earths' },
    { name: 'Chocolate Atelier', hex: '#4E3629', family: 'earths' },
    { name: 'Rosa Pálido / Blush', hex: '#E8C9CE', family: 'jewels' },
    { name: 'Palo de Rosa', hex: '#B77B82', family: 'jewels' },
    { name: 'Vino Terciopelo', hex: '#5E2129', family: 'jewels' },
    { name: 'Verde Salvia', hex: '#8D9B87', family: 'jewels' },
    { name: 'Verde Esmeralda', hex: '#1E5641', family: 'jewels' },
    { name: 'Azul Celeste', hex: '#B9CBD9', family: 'jewels' },
    { name: 'Azul Noche', hex: '#1A2742', family: 'jewels' },
    { name: 'Plata Sutil', hex: '#C9C5BE', family: 'neutrals' },
    { name: 'Gris Perla', hex: '#A8A29A', family: 'neutrals' },
    { name: 'Negro Azabache', hex: '#171411', family: 'neutrals' },
];

export const MATERIAL_COMPOSITION_SUGGESTIONS: string[] = [
    '100% Seda Natural',
    '100% Lino Belga',
    '100% Lana Fría',
    'Seda + 4% Elastano',
    '100% Algodón Orgánico',
    'Tul Suizo Poliamida',
    '100% Cupro / Bemberg',
    'Poliéster Crepé Alta Costura',
    'Cristal Checo & Mostacilla',
];

export const MATERIAL_WIDTH_SUGGESTIONS: string[] = [
    '110',
    '135',
    '140',
    '145',
    '150',
    '280',
];

export const MATERIAL_WEIGHT_SUGGESTIONS: string[] = [
    '28',
    '65',
    '120',
    '180',
    '220',
    '280',
    '340',
];

export const MATERIAL_MIN_PURCHASE_SUGGESTIONS: string[] = [
    '0.5',
    '1',
    '1.5',
    '2',
    '3',
    '5',
];

export const MATERIAL_CARE_SUGGESTIONS: string[] = [
    'Limpieza en seco especializada · Vapor suave a distancia',
    'Limpieza en seco · Planchar al revés con paño de organza',
    'Lavado manual delicado en frío · Secar a la sombra',
    'Manipulación delicada · Sin vapor directo ni fricción',
];

export const MATERIAL_TAG_SUGGESTIONS: string[] = [
    'novia',
    'gala',
    'sastrería',
    'lino',
    'seda',
    'corsetería',
    'bordado',
    'forrería',
    'alta costura',
];

export const MATERIAL_NOTES_SUGGESTIONS: string[] = [
    'Requiere pre-encogimiento con vapor antes del trazo.',
    'Cortar al bies a 45°; reposar 24h en maniquí antes de nivelar ruedo.',
    'Usar aguja Microtex #70 y costura francesa fina.',
    'Aplicar entretela liviana de algodón para estabilizar sisas y escote.',
];

const CATEGORY_SKU_PREFIX: Record<MaterialCategory, string> = {
    fabric: 'TELA',
    lining: 'FORR',
    interfacing: 'ENTR',
    notions: 'AVIO',
    trims: 'CINT',
    hardware: 'HERR',
    beading: 'PEDR',
    embroidery: 'BORD',
};

export function suggestMaterialSku(category: MaterialCategory, name: string): string {
    const prefix = CATEGORY_SKU_PREFIX[category] || 'MAT';
    const cleanedTokens = name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !['DE', 'DEL', 'LA', 'EL', 'EN', 'CON'].includes(t));

    const wordPart = cleanedTokens[0]
        ? cleanedTokens[0].slice(0, 4)
        : 'ATEL';
    const rand = String(Math.floor(100 + Math.random() * 900));
    return `${prefix}-${wordPart}-${rand}`;
}

export interface SupplierLocationPreset {
    label: string;
    city: string;
    country: string;
    currency: SupplierCurrency;
}

export const SUPPLIER_LOCATION_PRESETS: SupplierLocationPreset[] = [
    { label: 'Bogotá · COP', city: 'Bogotá', country: 'Colombia', currency: 'COP' },
    { label: 'Medellín · COP', city: 'Medellín', country: 'Colombia', currency: 'COP' },
    { label: 'Cali · COP', city: 'Cali', country: 'Colombia', currency: 'COP' },
    { label: 'Barranquilla · COP', city: 'Barranquilla', country: 'Colombia', currency: 'COP' },
    { label: 'Como · EUR', city: 'Como', country: 'Italia', currency: 'EUR' },
    { label: 'Milán · EUR', city: 'Milán', country: 'Italia', currency: 'EUR' },
    { label: 'París · EUR', city: 'París', country: 'Francia', currency: 'EUR' },
    { label: 'Madrid · EUR', city: 'Madrid', country: 'España', currency: 'EUR' },
    { label: 'Nueva York · USD', city: 'Nueva York', country: 'Estados Unidos', currency: 'USD' },
    { label: 'Miami · USD', city: 'Miami', country: 'Estados Unidos', currency: 'USD' },
];

export const SUPPLIER_LEAD_TIME_PRESETS: { label: string; days: string }[] = [
    { label: 'Inmediato (1–2 d)', days: '2' },
    { label: 'Nacional (3–5 d)', days: '4' },
    { label: 'Especial (8–15 d)', days: '12' },
    { label: 'Importación (20–30 d)', days: '25' },
];

export const SUPPLIER_MIN_ORDER_PRESETS: string[] = [
    'Sin mínimo',
    '1 metro mínimo',
    '3 metros mínimo',
    '5 metros por referencia',
    '1 rollo completo',
];

export const SUPPLIER_PAYMENT_TERMS_PRESETS: string[] = [
    'Contado contra entrega',
    '50% anticipo / 50% despacho',
    'Crédito 15 días',
    'Crédito 30 días',
    'Transferencia internacional previa',
];

export const SUPPLIER_SPECIALTY_TAG_SUGGESTIONS: string[] = [
    'Sedas Naturales',
    'Encajes Franceses',
    'Lino & Algodón',
    'Forrería Bemberg',
    'Pedrería & Cristales',
    'Sastrería Lana',
    'Avíos & Botones',
    'Entretelas',
];

export function suggestSupplierCode(name: string, city?: string): string {
    const cleanWord = (raw: string, fallback: string) =>
        raw
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 4) || fallback;

    const namePart = cleanWord(name, 'CASA');
    const cityPart = cleanWord(city || '', 'CO');
    const num = String(Math.floor(10 + Math.random() * 90));
    return `PROV-${namePart}-${cityPart.slice(0, 3)}${num}`;
}

export const STOCK_QUICK_QUANTITIES: string[] = ['0.5', '1', '2', '3', '5', '10', '25'];

export const STOCK_REASON_PRESETS: Record<StockAdjustmentType, string[]> = {
    purchase_entry: [
        'Compra de rollo a proveedor',
        'Reposición por pedido de atelier',
        'Ingreso de metraje adicional',
    ],
    manual_in: [
        'Sobrante medido tras corte de prenda',
        'Devolución de taller a bodega',
        'Retazo aprovechable reintegrado',
    ],
    manual_out: [
        'Corte de prenda / producción en taller',
        'Muestra física para clienta o prueba',
        'Prueba de calce / glasilla',
    ],
    manual_count: [
        'Arqueo físico mensual de bodega',
        'Verificación real antes de cotización',
        'Ajuste por merma o borde dañado',
    ],
    initial_load: [
        'Carga inicial de inventario físico',
        'Apertura de referencia en bodega M05',
    ],
};

export function suggestStockReference(type: StockAdjustmentType): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const prefixMap: Record<StockAdjustmentType, string> = {
        purchase_entry: 'OC',
        manual_in: 'ING',
        manual_out: 'SAL',
        manual_count: 'ARQ',
        initial_load: 'INI',
    };
    const rnd = String(Math.floor(10 + Math.random() * 90));
    return `${prefixMap[type]}-${y}${m}${d}-${rnd}`;
}
