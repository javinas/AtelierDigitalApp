// ==============================================================================
// ATELIER DIGITAL — M14 3.0: ICONOGRAFÍA VECTORIAL SVG "ATELIER DUOTONE LUXURY"
// Archivo: src/components/personalFinance/PersonalAtelierIcon.tsx
// ==============================================================================
// Sistema de iconos SVG puros (Opción A aprobada) inspirado en Solar/Phosphor
// Duotone con trazos arquitectónicos de 1.7px y relleno secundario translúcido.
// Incluye compatibilidad automática con iconos emoji o claves legadas en BD.
// ==============================================================================

import React from 'react';
import { Platform, Text, View } from 'react-native';
import { colors } from '../../theme/colors';

export type AtelierIconName =
    // Navegación principal (10)
    | 'home'
    | 'expenses'
    | 'income'
    | 'overview'
    | 'budget'
    | 'accounts'
    | 'reports'
    | 'calendar'
    | 'more'
    | 'settings'
    // Categorías (24)
    | 'food'
    | 'grocery'
    | 'coffee'
    | 'home_house'
    | 'utilities'
    | 'transport'
    | 'travel'
    | 'health'
    | 'wellness'
    | 'beauty'
    | 'fashion'
    | 'gifts'
    | 'education'
    | 'tech'
    | 'pets'
    | 'art'
    | 'fees'
    | 'salary'
    | 'investment'
    | 'savings'
    | 'card'
    | 'taxes'
    | 'repairs'
    | 'other'
    // Cuentas y Bolsillos (12)
    | 'bank'
    | 'cash'
    | 'pocket'
    | 'debit_card'
    | 'credit_card'
    | 'digital_wallet'
    | 'investment_acc'
    | 'loan'
    | 'savings_acc'
    | 'travel_pocket'
    | 'home_pocket'
    | 'custom_acc'
    // Acciones UI
    | 'calculator'
    | 'transfer'
    | 'workspace'
    | 'sandbox'
    | 'plus'
    | 'trash'
    | 'edit'
    | 'download'
    | 'search'
    | 'chevron_down'
    | 'check'
    | 'dots_vertical'
    | 'copy'
    | 'sparkles';

const LEGACY_TO_ATELIER_ICON: Record<string, AtelierIconName> = {
    // Nav
    '⌂': 'home',
    '↑': 'expenses',
    '↓': 'income',
    '◈': 'overview',
    '◷': 'budget',
    '◫': 'calendar',
    '✦': 'other',
    '⚙': 'settings',
    '📅': 'calendar',
    '📊': 'reports',
    '↗': 'expenses',
    '↙': 'income',
    '⇄': 'transfer',
    '🧮': 'calculator',
    '💼': 'fees',
    // Categories legacy emojis
    '🍽': 'food',
    '🍽️': 'food',
    '🛒': 'grocery',
    '🛍': 'grocery',
    '🛍️': 'grocery',
    '☕': 'coffee',
    '🏠': 'home_house',
    '💡': 'utilities',
    '🚗': 'transport',
    '✈': 'travel',
    '✈️': 'travel',
    '🩺': 'health',
    '🌿': 'wellness',
    '💄': 'beauty',
    '✨': 'sparkles',
    '👗': 'fashion',
    '🎁': 'gifts',
    '🎓': 'education',
    '📱': 'tech',
    '🐾': 'pets',
    '🎭': 'art',
    '💰': 'salary',
    '📈': 'investment',
    '🏦': 'bank',
    '💳': 'card',
    '🧾': 'taxes',
    '🛠': 'repairs',
    '🛠️': 'repairs',
    // Accounts legacy emojis
    '💵': 'cash',
    '🪙': 'savings_acc',
    '👛': 'pocket',
    '🤝': 'loan',
    '💎': 'custom_acc',
};

const KNOWN_ICON_NAMES = new Set<string>([
    'home',
    'expenses',
    'income',
    'overview',
    'budget',
    'accounts',
    'reports',
    'calendar',
    'more',
    'settings',
    'food',
    'grocery',
    'coffee',
    'home_house',
    'utilities',
    'transport',
    'travel',
    'health',
    'wellness',
    'beauty',
    'fashion',
    'gifts',
    'education',
    'tech',
    'pets',
    'art',
    'fees',
    'salary',
    'investment',
    'savings',
    'card',
    'taxes',
    'repairs',
    'other',
    'bank',
    'cash',
    'pocket',
    'debit_card',
    'credit_card',
    'digital_wallet',
    'investment_acc',
    'loan',
    'savings_acc',
    'travel_pocket',
    'home_pocket',
    'custom_acc',
    'calculator',
    'transfer',
    'workspace',
    'sandbox',
    'plus',
    'trash',
    'edit',
    'download',
    'search',
    'chevron_down',
    'check',
    'dots_vertical',
    'copy',
    'sparkles',
]);

export function resolveAtelierIconName(rawIcon?: string | null): AtelierIconName {
    const clean = (rawIcon || '').trim();
    if (!clean) return 'other';
    if (KNOWN_ICON_NAMES.has(clean)) {
        return clean as AtelierIconName;
    }
    if (LEGACY_TO_ATELIER_ICON[clean]) {
        return LEGACY_TO_ATELIER_ICON[clean];
    }
    // Búsqueda parcial para variantes con selector unicode
    for (const [legacy, target] of Object.entries(LEGACY_TO_ATELIER_ICON)) {
        if (clean.includes(legacy)) return target;
    }
    return 'other';
}

const NATIVE_FALLBACK_GLYPH: Partial<Record<AtelierIconName, string>> = {
    home: '⌂',
    expenses: '↑',
    income: '↓',
    overview: '◈',
    budget: '◔',
    accounts: '▤',
    reports: '▥',
    calendar: '◫',
    more: '✦',
    settings: '⚙',
    transfer: '⇄',
    calculator: '⌗',
    workspace: '◰',
    sandbox: '⚗',
    check: '✓',
    plus: '+',
    dots_vertical: '⋮',
};

function renderSvgShapes(icon: AtelierIconName, stroke: string): React.ReactNode {
    const fill = stroke;
    const sw = 1.75;
    const fo = 0.2;

    switch (icon) {
        case 'home':
            return (
                <>
                    <path
                        d="M4 10.5L12 4L20 10.5V19C20 19.8 19.3 20.5 18.5 20.5H5.5C4.7 20.5 4 19.8 4 19V10.5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M9.5 20.5V14.5H14.5V20.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'expenses':
            return (
                <>
                    <rect
                        x="3"
                        y="5"
                        width="18"
                        height="14"
                        rx="3.5"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M12 15V9M12 9L9.2 11.8M12 9L14.8 11.8"
                        stroke={stroke}
                        strokeWidth={1.85}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'income':
            return (
                <>
                    <rect
                        x="3"
                        y="5"
                        width="18"
                        height="14"
                        rx="3.5"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M12 9V15M12 15L9.2 12.2M12 15L14.8 12.2"
                        stroke={stroke}
                        strokeWidth={1.85}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'overview':
            return (
                <>
                    <path
                        d="M12 3.5L20.5 12L12 20.5L3.5 12L12 3.5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <circle cx="12" cy="12" r="2.8" fill={fill} stroke={stroke} strokeWidth={1.4} />
                </>
            );
        case 'budget':
            return (
                <>
                    <circle
                        cx="12"
                        cy="12"
                        r="8.5"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M12 3.5V12L17.8 15.2"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'accounts':
        case 'debit_card':
        case 'credit_card':
        case 'card':
            return (
                <>
                    <rect
                        x="2.8"
                        y="6"
                        width="18.4"
                        height="12"
                        rx="3"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path d="M2.8 10.2H21.2" stroke={stroke} strokeWidth={sw} />
                    <rect x="14.5" y="13.5" width="4.2" height="2" rx="1" fill={fill} />
                </>
            );
        case 'reports':
        case 'investment':
        case 'investment_acc':
            return (
                <>
                    <rect
                        x="3.5"
                        y="13"
                        width="3.6"
                        height="7"
                        rx="1.2"
                        fill={fill}
                        fillOpacity={0.28}
                        stroke={stroke}
                        strokeWidth={1.6}
                    />
                    <rect
                        x="10.2"
                        y="9.5"
                        width="3.6"
                        height="10.5"
                        rx="1.2"
                        fill={fill}
                        fillOpacity={0.28}
                        stroke={stroke}
                        strokeWidth={1.6}
                    />
                    <rect
                        x="16.9"
                        y="5.5"
                        width="3.6"
                        height="14.5"
                        rx="1.2"
                        fill={fill}
                        fillOpacity={0.28}
                        stroke={stroke}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M4.5 9.2L10.5 6L17.5 3.6"
                        stroke={stroke}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'calendar':
            return (
                <>
                    <rect
                        x="3.5"
                        y="5"
                        width="17"
                        height="15.5"
                        rx="3"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path d="M3.5 9.8H20.5" stroke={stroke} strokeWidth={sw} />
                    <path
                        d="M8 3.2V6.2M16 3.2V6.2"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                    <circle cx="8.5" cy="13.8" r="1.1" fill={fill} />
                    <circle cx="12" cy="13.8" r="1.1" fill={fill} />
                    <circle cx="15.5" cy="13.8" r="1.1" fill={fill} />
                </>
            );
        case 'more':
        case 'other':
        case 'sparkles':
            return (
                <>
                    <path
                        d="M12 3L14.2 9.2L20.5 11.5L14.2 13.8L12 20L9.8 13.8L3.5 11.5L9.8 9.2L12 3Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <circle cx="18.2" cy="5.5" r="1.2" fill={fill} />
                </>
            );
        case 'settings':
            return (
                <>
                    <circle
                        cx="12"
                        cy="12"
                        r="8"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeDasharray="3.2 2.4"
                    />
                    <circle cx="12" cy="12" r="3" stroke={stroke} strokeWidth={sw} />
                </>
            );
        case 'food':
            return (
                <>
                    <circle
                        cx="12"
                        cy="12.5"
                        r="7"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <circle cx="12" cy="12.5" r="3.2" stroke={stroke} strokeWidth={1.4} />
                    <path
                        d="M6 4.5V8M18 4.5V8"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'grocery':
            return (
                <>
                    <path
                        d="M5.5 7.5H19.5L18 16H7.2L5.5 7.5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M5.5 7.5L4.5 4.5H2.8"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                    <circle cx="9.2" cy="19.2" r="1.4" fill={fill} />
                    <circle cx="16.8" cy="19.2" r="1.4" fill={fill} />
                </>
            );
        case 'coffee':
            return (
                <>
                    <path
                        d="M4.5 10H16V14.5C16 17.2 13.8 19 11.2 19H9.3C6.7 19 4.5 17.2 4.5 14.5V10Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M16 11H18C19.2 11 20 11.9 20 13C20 14.1 19.2 15 18 15H16"
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M8.5 5.2V7.2M12 4.8V7.2"
                        stroke={stroke}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'home_house':
        case 'home_pocket':
            return (
                <>
                    <path
                        d="M3.8 11L12 4L20.2 11V19.2C20.2 19.8 19.7 20.3 19.1 20.3H4.9C4.3 20.3 3.8 19.8 3.8 19.2V11Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path d="M9.5 20.3V14.2H14.5V20.3" stroke={stroke} strokeWidth={sw} />
                </>
            );
        case 'utilities':
            return (
                <>
                    <path
                        d="M13 3L6.5 13H12L11 21L17.5 11H12L13 3Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'transport':
            return (
                <>
                    <path
                        d="M5 13.5L6.8 8.2C7.1 7.4 7.8 6.8 8.7 6.8H15.3C16.2 6.8 16.9 7.4 17.2 8.2L19 13.5V17.5C19 18.1 18.5 18.5 17.9 18.5H6.1C5.5 18.5 5 18.1 5 17.5V13.5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <circle cx="8.2" cy="14.2" r="1.2" fill={fill} />
                    <circle cx="15.8" cy="14.2" r="1.2" fill={fill} />
                </>
            );
        case 'travel':
        case 'travel_pocket':
            return (
                <>
                    <circle
                        cx="12"
                        cy="12"
                        r="8.5"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M15.6 8.4L13.5 13.5L8.4 15.6L10.5 10.5L15.6 8.4Z"
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={1.4}
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'health':
            return (
                <>
                    <path
                        d="M12 19.8C12 19.8 4.5 15 4.5 9.6C4.5 6.9 6.6 5 9 5C10.5 5 11.5 5.8 12 6.9C12.5 5.8 13.5 5 15 5C17.4 5 19.5 6.9 19.5 9.6C19.5 15 12 19.8 12 19.8Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M12 9.5V13.5M10 11.5H14"
                        stroke={stroke}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'wellness':
            return (
                <>
                    <path
                        d="M19 5C12.5 5 7 9.5 7 15.8C7 17.4 8.3 18.8 10 18.8C15.5 18.8 19 13.2 19 5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M5 19.5C8 16.5 11.5 13 15.5 9"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'beauty':
            return (
                <>
                    <path
                        d="M12 3.5L15 9.5L20.5 12L15 14.5L12 20.5L9 14.5L3.5 12L9 9.5L12 3.5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'fashion':
            return (
                <>
                    <path
                        d="M9 4.2L7.5 9.2L5 19.5H19L16.5 9.2L15 4.2L12 6.8L9 4.2Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path d="M8.2 11.2H15.8" stroke={stroke} strokeWidth={1.5} />
                </>
            );
        case 'gifts':
            return (
                <>
                    <rect
                        x="4.5"
                        y="9.5"
                        width="15"
                        height="10.5"
                        rx="2"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M3.8 9.5H20.2M12 5.2V20M12 7C10.5 4.8 7.5 5 7.5 7.2C7.5 8.5 9 9.5 12 9.5M12 7C13.5 4.8 16.5 5 16.5 7.2C16.5 8.5 15 9.5 12 9.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'education':
            return (
                <>
                    <path
                        d="M3.5 9.5L12 5.2L20.5 9.5L12 13.8L3.5 9.5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M7 11.6V16.4C7 17.8 9.2 19 12 19C14.8 19 17 17.8 17 16.4V11.6"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'tech':
        case 'digital_wallet':
            return (
                <>
                    <rect
                        x="6.5"
                        y="3.5"
                        width="11"
                        height="17"
                        rx="2.6"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path d="M10.5 17.2H13.5" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
                </>
            );
        case 'pets':
            return (
                <>
                    <ellipse
                        cx="12"
                        cy="15.2"
                        rx="4.2"
                        ry="3.4"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <circle cx="7" cy="10.2" r="1.4" fill={fill} />
                    <circle cx="10.2" cy="7.8" r="1.4" fill={fill} />
                    <circle cx="13.8" cy="7.8" r="1.4" fill={fill} />
                    <circle cx="17" cy="10.2" r="1.4" fill={fill} />
                </>
            );
        case 'art':
            return (
                <>
                    <circle
                        cx="12"
                        cy="12"
                        r="8.5"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <circle cx="9.2" cy="9.5" r="1.2" fill={fill} />
                    <circle cx="14.2" cy="8.8" r="1.2" fill={fill} />
                    <circle cx="15.6" cy="13.5" r="1.2" fill={fill} />
                    <circle cx="10" cy="14.8" r="1.4" fill={fill} />
                </>
            );
        case 'fees':
        case 'workspace':
            return (
                <>
                    <rect
                        x="3.5"
                        y="7.2"
                        width="17"
                        height="12.5"
                        rx="2.8"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M9 7.2V5.4C9 4.6 9.6 4 10.4 4H13.6C14.4 4 15 4.6 15 5.4V7.2"
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path d="M3.5 12H20.5" stroke={stroke} strokeWidth={1.5} />
                </>
            );
        case 'salary':
        case 'cash':
            return (
                <>
                    <rect
                        x="3.2"
                        y="6.2"
                        width="17.6"
                        height="11.6"
                        rx="2.4"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <circle cx="12" cy="12" r="2.8" stroke={stroke} strokeWidth={sw} />
                    <circle cx="6.5" cy="12" r="0.9" fill={fill} />
                    <circle cx="17.5" cy="12" r="0.9" fill={fill} />
                </>
            );
        case 'bank':
            return (
                <>
                    <path
                        d="M4 9.5L12 4.5L20 9.5H4Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M6.5 12.2V17.5M10.2 12.2V17.5M13.8 12.2V17.5M17.5 12.2V17.5M4 19.5H20"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'savings':
        case 'savings_acc':
        case 'pocket':
            return (
                <>
                    <rect
                        x="3.5"
                        y="6"
                        width="17"
                        height="13.5"
                        rx="3.2"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M15 11.2H20.5V14.8H15C14 14.8 13.2 14 13.2 13C13.2 12 14 11.2 15 11.2Z"
                        fill={fill}
                        fillOpacity={0.3}
                        stroke={stroke}
                        strokeWidth={1.5}
                    />
                </>
            );
        case 'taxes':
            return (
                <>
                    <path
                        d="M6 4H18V20L15 18L12 20L9 18L6 20V4Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M9 9H15M9 13H13.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'repairs':
            return (
                <>
                    <path
                        d="M14.5 6.5C13.2 7.8 13 9.7 13.9 11.1L6.2 18.8C5.6 19.4 4.6 19.4 4 18.8C3.4 18.2 3.4 17.2 4 16.6L11.7 8.9C10.8 7.5 11 5.6 12.3 4.3C13.4 3.2 15 2.9 16.4 3.5L14.2 5.7L15.8 7.3L18 5.1C18.6 6.5 18.3 8.1 17.2 9.2"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'loan':
            return (
                <>
                    <circle
                        cx="9.5"
                        cy="9"
                        r="3.2"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M4.5 18.5C4.5 15.8 6.8 14 9.5 14C12.2 14 14.5 15.8 14.5 18.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                    <path
                        d="M16 10.5H20M18 8.5V12.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'custom_acc':
            return (
                <>
                    <path
                        d="M7 5H17L20.5 10L12 19.5L3.5 10L7 5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path d="M3.5 10H20.5" stroke={stroke} strokeWidth={1.4} />
                </>
            );
        case 'calculator':
            return (
                <>
                    <rect
                        x="5"
                        y="3.5"
                        width="14"
                        height="17"
                        rx="2.6"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <rect x="7.8" y="6.2" width="8.4" height="3.2" rx="1" fill={fill} />
                    <circle cx="8.5" cy="13" r="1" fill={fill} />
                    <circle cx="12" cy="13" r="1" fill={fill} />
                    <circle cx="15.5" cy="13" r="1" fill={fill} />
                    <circle cx="8.5" cy="16.5" r="1" fill={fill} />
                    <circle cx="12" cy="16.5" r="1" fill={fill} />
                    <circle cx="15.5" cy="16.5" r="1" fill={fill} />
                </>
            );
        case 'transfer':
            return (
                <>
                    <path
                        d="M4.5 8.5H19M19 8.5L15.5 5M19 8.5L15.5 12"
                        stroke={stroke}
                        strokeWidth={1.85}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M19.5 15.5H5M5 15.5L8.5 12M5 15.5L8.5 19"
                        stroke={stroke}
                        strokeWidth={1.85}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'sandbox':
            return (
                <>
                    <path
                        d="M9.5 4.2H14.5M10.5 4.2V9.2L5.8 17.4C5.1 18.6 6 20 7.4 20H16.6C18 20 18.9 18.6 18.2 17.4L13.5 9.2V4.2"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path d="M7.5 15H16.5" stroke={stroke} strokeWidth={1.5} />
                </>
            );
        case 'plus':
            return (
                <path
                    d="M12 5V19M5 12H19"
                    stroke={stroke}
                    strokeWidth={2}
                    strokeLinecap="round"
                />
            );
        case 'trash':
            return (
                <>
                    <path
                        d="M6.5 7.5H17.5L16.5 19.5H7.5L6.5 7.5Z"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M4.5 7.5H19.5M9.5 7.5V5H14.5V7.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'edit':
            return (
                <path
                    d="M4.5 19.5L8.5 18.5L18.5 8.5C19.2 7.8 19.2 6.6 18.5 5.9L18.1 5.5C17.4 4.8 16.2 4.8 15.5 5.5L5.5 15.5L4.5 19.5Z"
                    fill={fill}
                    fillOpacity={fo}
                    stroke={stroke}
                    strokeWidth={sw}
                    strokeLinejoin="round"
                />
            );
        case 'download':
            return (
                <>
                    <path
                        d="M12 4.5V15M12 15L8.2 11.2M12 15L15.8 11.2"
                        stroke={stroke}
                        strokeWidth={1.85}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M4.5 16.5V18.5C4.5 19.3 5.2 20 6 20H18C18.8 20 19.5 19.3 19.5 18.5V16.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'search':
            return (
                <>
                    <circle
                        cx="10.8"
                        cy="10.8"
                        r="6.2"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path d="M15.4 15.4L19.5 19.5" stroke={stroke} strokeWidth={1.9} strokeLinecap="round" />
                </>
            );
        case 'chevron_down':
            return (
                <path
                    d="M6.5 9.5L12 15L17.5 9.5"
                    stroke={stroke}
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            );
        case 'check':
            return (
                <path
                    d="M5.5 12.5L9.8 16.8L18.5 7.5"
                    stroke={stroke}
                    strokeWidth={2.1}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            );
        case 'dots_vertical':
            return (
                <>
                    <circle cx="12" cy="5.8" r="1.6" fill={fill} />
                    <circle cx="12" cy="12" r="1.6" fill={fill} />
                    <circle cx="12" cy="18.2" r="1.6" fill={fill} />
                </>
            );
        case 'copy':
            return (
                <>
                    <rect
                        x="8.5"
                        y="8.5"
                        width="11"
                        height="11.5"
                        rx="2"
                        fill={fill}
                        fillOpacity={fo}
                        stroke={stroke}
                        strokeWidth={sw}
                    />
                    <path
                        d="M15.5 8.5V6C15.5 5 14.7 4.2 13.7 4.2H6.2C5.2 4.2 4.4 5 4.4 6V14C4.4 15 5.2 15.8 6.2 15.8H8.5"
                        stroke={stroke}
                        strokeWidth={sw}
                        strokeLinecap="round"
                    />
                </>
            );
    }
}

interface PersonalAtelierIconProps {
    icon?: string | null;
    color?: string;
    size?: number;
}

export function PersonalAtelierIcon({
    icon,
    color = colors.champagneGold,
    size = 20,
}: PersonalAtelierIconProps) {
    const resolved = resolveAtelierIconName(icon);

    if (Platform.OS !== 'web') {
        return (
            <Text style={{ fontSize: Math.round(size * 0.88), color, fontWeight: '700' }}>
                {NATIVE_FALLBACK_GLYPH[resolved] || '◈'}
            </Text>
        );
    }

    return React.createElement(
        'svg',
        {
            width: size,
            height: size,
            viewBox: '0 0 24 24',
            fill: 'none',
            style: { display: 'block', flexShrink: 0 },
        },
        renderSvgShapes(resolved, color),
    );
}

interface PersonalIconBadgeProps {
    icon?: string | null;
    color?: string;
    size?: number;
    iconSize?: number;
    radius?: number;
    darkSurface?: boolean;
}

export function PersonalIconBadge({
    icon,
    color = colors.champagneGold,
    size = 38,
    iconSize,
    radius = 12,
    darkSurface = false,
}: PersonalIconBadgeProps) {
    const safeColor = /^#[0-9A-Fa-f]{6}$/.test(color || '') ? color : colors.champagneGold;
    const innerSize = iconSize ?? Math.round(size * 0.54);

    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: radius,
                backgroundColor: darkSurface ? `${safeColor}26` : `${safeColor}1A`,
                borderWidth: 1,
                borderColor: darkSurface ? `${safeColor}60` : `${safeColor}44`,
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
            }}
        >
            <PersonalAtelierIcon icon={icon} color={safeColor} size={innerSize} />
        </View>
    );
}
