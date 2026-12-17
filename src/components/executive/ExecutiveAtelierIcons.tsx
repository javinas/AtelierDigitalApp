// ==============================================================================
// ATELIER DIGITAL — ÍCONOS DUOTONE LUXURY SVG: M11
// Archivo: src/components/executive/ExecutiveAtelierIcons.tsx
// ==============================================================================
// Íconos vectoriales SVG puros (sin emojis de sistema ni dependencias extra).
// ==============================================================================

import React from 'react';
import { Platform, Text } from 'react-native';

export type ExecutiveIconName =
    | 'atelier'
    | 'funnel'
    | 'quotes'
    | 'fitting'
    | 'shield'
    | 'calendar'
    | 'landing'
    | 'materials'
    | 'delivery'
    | 'analytics'
    | 'mail'
    | 'trm'
    | 'copilot'
    | 'portal'
    | 'journal'
    | 'upcoming'
    | 'refresh'
    | 'export'
    | 'auto'
    | 'mobile'
    | 'tablet'
    | 'laptop'
    | 'desktop'
    | 'check'
    | 'spark';

interface ExecutiveIconProps {
    name: ExecutiveIconName;
    size?: number;
    color?: string;
    fillAccent?: string;
}

const NATIVE_FALLBACK: Record<ExecutiveIconName, string> = {
    atelier: '✦',
    funnel: '▾',
    quotes: '▤',
    fitting: '◎',
    shield: '◈',
    calendar: '◫',
    landing: '◰',
    materials: '◆',
    delivery: '▸',
    analytics: '▮',
    mail: '✉',
    trm: '$',
    copilot: '❖',
    portal: '◉',
    journal: '▣',
    upcoming: '◌',
    refresh: '↻',
    export: '↓',
    auto: '□',
    mobile: '▯',
    tablet: '▭',
    laptop: '▬',
    desktop: '▣',
    check: '✓',
    spark: '✦',
};

function renderIconShapes(name: ExecutiveIconName, color: string, fillAccent: string) {
    switch (name) {
        case 'atelier':
            return (
                <>
                    <path
                        d="M12 3L16 8L21 9.5L17.5 14L18 20L12 17.5L6 20L6.5 14L3 9.5L8 8L12 3Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <circle cx={12} cy={12} r={2} fill={color} />
                </>
            );
        case 'funnel':
            return (
                <path
                    d="M4 5H20L14 12.5V19L10 17.2V12.5L4 5Z"
                    fill={fillAccent}
                    stroke={color}
                    strokeWidth={1.6}
                    strokeLinejoin="round"
                />
            );
        case 'quotes':
            return (
                <>
                    <rect
                        x={5}
                        y={3.5}
                        width={14}
                        height={17}
                        rx={2.5}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M8.5 9H15.5M8.5 13H15.5M8.5 16.5H12.5"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'fitting':
            return (
                <>
                    <circle cx={12} cy={12} r={8.5} fill={fillAccent} stroke={color} strokeWidth={1.6} />
                    <path
                        d="M8.8 12.2L11.1 14.5L15.6 9.8"
                        stroke={color}
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'shield':
            return (
                <>
                    <path
                        d="M12 3L19 6V11.5C19 16.2 16 19.7 12 21C8 19.7 5 16.2 5 11.5V6L12 3Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M9.3 12.2L11.2 14L15 10.2"
                        stroke={color}
                        strokeWidth={1.7}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'calendar':
            return (
                <>
                    <rect
                        x={3.5}
                        y={5}
                        width={17}
                        height={15.5}
                        rx={2.5}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M3.5 9.5H20.5M8 3.5V6.5M16 3.5V6.5"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'landing':
            return (
                <>
                    <rect
                        x={4}
                        y={4}
                        width={16}
                        height={16}
                        rx={2.5}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M8 9H16M8 13H13.5M8 16.5H12"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'materials':
            return (
                <>
                    <path
                        d="M12 3.5L19.5 7.5V16.5L12 20.5L4.5 16.5V7.5L12 3.5Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path d="M4.5 7.5L12 11.5L19.5 7.5M12 11.5V20.5" stroke={color} strokeWidth={1.4} />
                </>
            );
        case 'delivery':
            return (
                <>
                    <rect
                        x={3}
                        y={6.5}
                        width={12}
                        height={10.5}
                        rx={2}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M15 9.5H18.5L21 12.5V17H15V9.5Z"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <circle cx={7.5} cy={18} r={1.8} stroke={color} strokeWidth={1.5} />
                    <circle cx={17.5} cy={18} r={1.8} stroke={color} strokeWidth={1.5} />
                </>
            );
        case 'analytics':
            return (
                <>
                    <rect x={4} y={13} width={3.5} height={7} rx={1} fill={fillAccent} stroke={color} strokeWidth={1.5} />
                    <rect x={10.2} y={9} width={3.5} height={11} rx={1} fill={fillAccent} stroke={color} strokeWidth={1.5} />
                    <rect x={16.5} y={4.5} width={3.5} height={15.5} rx={1} fill={fillAccent} stroke={color} strokeWidth={1.5} />
                </>
            );
        case 'mail':
            return (
                <>
                    <rect
                        x={3.5}
                        y={5.5}
                        width={17}
                        height={13}
                        rx={2.5}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M4.5 7L12 13L19.5 7"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'trm':
            return (
                <>
                    <circle cx={12} cy={12} r={8.5} fill={fillAccent} stroke={color} strokeWidth={1.6} />
                    <path
                        d="M12 6.8V17.2M14.8 9.2C14.8 8.1 13.5 7.5 12 7.5C10.4 7.5 9.2 8.2 9.2 9.5C9.2 11.4 15 11 15 13.8C15 15.2 13.7 16 12 16C10.2 16 9 15.2 9 14"
                        stroke={color}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'copilot':
            return (
                <>
                    <rect
                        x={5}
                        y={6.5}
                        width={14}
                        height={12}
                        rx={3}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M12 3.5V6.5M9.5 11.5V12.5M14.5 11.5V12.5M9.5 15H14.5"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'portal':
            return (
                <>
                    <circle cx={12} cy={9} r={3.5} fill={fillAccent} stroke={color} strokeWidth={1.6} />
                    <path
                        d="M5.5 19.5C6.7 16.3 9.1 14.8 12 14.8C14.9 14.8 17.3 16.3 18.5 19.5"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'journal':
            return (
                <>
                    <path
                        d="M5 4.5H15.5C17.2 4.5 18.5 5.8 18.5 7.5V19.5H7.5C6.1 19.5 5 18.4 5 17V4.5Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path d="M8.5 9H15M8.5 12.5H14" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
                </>
            );
        case 'upcoming':
            return (
                <>
                    <circle
                        cx={12}
                        cy={12}
                        r={8.5}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeDasharray="3 2.5"
                    />
                    <path d="M12 8V12.5L15 14.2" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
                </>
            );
        case 'refresh':
            return (
                <path
                    d="M19.5 12A7.5 7.5 0 1 1 17.3 6.7M19.5 4.5V8.5H15.5"
                    stroke={color}
                    strokeWidth={1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            );
        case 'export':
            return (
                <>
                    <path
                        d="M12 4V14.5M12 14.5L8.2 10.7M12 14.5L15.8 10.7"
                        stroke={color}
                        strokeWidth={1.7}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M5 16.5V18.5C5 19.3 5.7 20 6.5 20H17.5C18.3 20 19 19.3 19 18.5V16.5"
                        stroke={color}
                        strokeWidth={1.7}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'auto':
            return (
                <>
                    <rect
                        x={3.5}
                        y={5}
                        width={17}
                        height={12}
                        rx={2}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.5}
                    />
                    <path d="M9 20H15M12 17V20" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
                </>
            );
        case 'mobile':
            return (
                <>
                    <rect
                        x={7.5}
                        y={3.5}
                        width={9}
                        height={17}
                        rx={2}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.5}
                    />
                    <circle cx={12} cy={17.5} r={0.8} fill={color} />
                </>
            );
        case 'tablet':
            return (
                <>
                    <rect
                        x={5}
                        y={4}
                        width={14}
                        height={16}
                        rx={2}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.5}
                    />
                    <circle cx={12} cy={17.5} r={0.8} fill={color} />
                </>
            );
        case 'laptop':
            return (
                <>
                    <rect
                        x={4.5}
                        y={5.5}
                        width={15}
                        height={10}
                        rx={1.5}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.5}
                    />
                    <path d="M2.5 18H21.5" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
                </>
            );
        case 'desktop':
            return (
                <>
                    <rect
                        x={3}
                        y={4.5}
                        width={18}
                        height={12.5}
                        rx={2}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.5}
                    />
                    <path d="M8 20H16M12 17V20" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
                </>
            );
        case 'check':
            return (
                <>
                    <circle cx={12} cy={12} r={8.5} fill={fillAccent} stroke={color} strokeWidth={1.6} />
                    <path
                        d="M8.5 12.2L11 14.7L15.8 9.6"
                        stroke={color}
                        strokeWidth={1.7}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'spark':
        default:
            return (
                <path
                    d="M12 3.5L14.1 9.9L20.5 12L14.1 14.1L12 20.5L9.9 14.1L3.5 12L9.9 9.9L12 3.5Z"
                    fill={fillAccent}
                    stroke={color}
                    strokeWidth={1.5}
                    strokeLinejoin="round"
                />
            );
    }
}

export function ExecutiveIcon({
    name,
    size = 18,
    color = '#DFBD83',
    fillAccent = 'rgba(223, 189, 131, 0.18)',
}: ExecutiveIconProps) {
    if (Platform.OS !== 'web') {
        return (
            <Text style={{ fontSize: Math.round(size * 0.85), color, fontWeight: '700' }}>
                {NATIVE_FALLBACK[name] || '◈'}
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
        renderIconShapes(name, color, fillAccent),
    );
}
