// ==============================================================================
// ATELIER DIGITAL — ÍCONOS DUOTONE LUXURY SVG: M09 SALÓN PRIVADO DE CLIENTA
// Archivo: src/components/portalClient/PortalSalonIcons.tsx
// ==============================================================================

import React from 'react';
import { Platform, Text } from 'react-native';

export type PortalSalonIconName =
    | 'crown'
    | 'eye'
    | 'eyeOff'
    | 'concierge'
    | 'dress'
    | 'palette'
    | 'fabric'
    | 'fitting'
    | 'calendar'
    | 'quote'
    | 'message'
    | 'shield'
    | 'print'
    | 'spark'
    | 'arrowRight'
    | 'ruler'
    | 'whatsapp'
    | 'mail';

interface PortalSalonIconProps {
    name: PortalSalonIconName;
    size?: number;
    color?: string;
    fillAccent?: string;
}

const NATIVE_FALLBACK: Record<PortalSalonIconName, string> = {
    crown: '✦',
    eye: '◉',
    eyeOff: '◌',
    concierge: '◈',
    dress: '♦',
    palette: '◐',
    fabric: '◆',
    fitting: '◎',
    calendar: '◫',
    quote: '▤',
    message: '◈',
    shield: '◆',
    print: '⎙',
    spark: '✦',
    arrowRight: '→',
    ruler: '📏',
    whatsapp: '◈',
    mail: '✉',
};

function renderSalonShapes(name: PortalSalonIconName, color: string, fillAccent: string) {
    switch (name) {
        case 'crown':
            return (
                <>
                    <path
                        d="M3.5 17.5L5.2 7.8L9.6 11.4L12 5.8L14.4 11.4L18.8 7.8L20.5 17.5H3.5Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path d="M5 20H19" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
                </>
            );
        case 'eye':
            return (
                <>
                    <path
                        d="M2.5 12C4.8 7.8 8.2 5.8 12 5.8C15.8 5.8 19.2 7.8 21.5 12C19.2 16.2 15.8 18.2 12 18.2C8.2 18.2 4.8 16.2 2.5 12Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <circle cx={12} cy={12} r={2.8} stroke={color} strokeWidth={1.6} />
                </>
            );
        case 'eyeOff':
            return (
                <>
                    <path
                        d="M4 4L20 20M9.8 6.2C10.5 5.9 11.2 5.8 12 5.8C15.8 5.8 19.2 7.8 21.5 12C20.5 13.8 19.2 15.2 17.7 16.2M14.2 17.8C13.5 18.1 12.8 18.2 12 18.2C8.2 18.2 4.8 16.2 2.5 12C3.7 9.9 5.3 8.2 7.2 7.1"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'concierge':
            return (
                <>
                    <path
                        d="M5 17C5 12.8 8.1 9.5 12 9.5C15.9 9.5 19 12.8 19 17"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M12 6.5V9.5M10.2 6.5H13.8M3.5 18.5H20.5"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'dress':
            return (
                <>
                    <path
                        d="M9 4.5L12 7L15 4.5L16.5 7.5L14 10.5L18.5 19.5H5.5L10 10.5L7.5 7.5L9 4.5Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path d="M9.8 10.5H14.2" stroke={color} strokeWidth={1.4} strokeLinecap="round" />
                </>
            );
        case 'palette':
            return (
                <>
                    <path
                        d="M12 3.5C7.3 3.5 3.5 7.3 3.5 12C3.5 16.7 7.3 20.5 12 20.5C13.3 20.5 14.3 19.5 14.3 18.2C14.3 17.5 14 17 13.7 16.5C13.4 16 13.7 15.2 14.4 15.2H16.6C18.8 15.2 20.5 13.5 20.5 11.3C20.5 6.9 16.7 3.5 12 3.5Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <circle cx={8.2} cy={10.5} r={1.1} fill={color} />
                    <circle cx={11.5} cy={7.8} r={1.1} fill={color} />
                    <circle cx={15.5} cy={9.6} r={1.1} fill={color} />
                </>
            );
        case 'fabric':
            return (
                <>
                    <path
                        d="M12 3.8L19.5 7.8L12 11.8L4.5 7.8L12 3.8Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M4.5 12L12 16L19.5 12M4.5 16.2L12 20.2L19.5 16.2"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </>
            );
        case 'fitting':
            return (
                <>
                    <circle cx={12} cy={12} r={8.5} fill={fillAccent} stroke={color} strokeWidth={1.6} />
                    <path
                        d="M8.8 12.3L11.1 14.6L15.8 9.7"
                        stroke={color}
                        strokeWidth={1.8}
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
        case 'quote':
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
        case 'message':
            return (
                <>
                    <path
                        d="M4.5 5.5H19.5V15.8H9L5 19.2V15.8H4.5V5.5Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path d="M8.5 9.8H15.5M8.5 12.8H13" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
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
        case 'print':
            return (
                <>
                    <path
                        d="M7 8.5V4.2H17V8.5M7 15.5H4.5V10.5C4.5 9.4 5.4 8.5 6.5 8.5H17.5C18.6 8.5 19.5 9.4 19.5 10.5V15.5H17"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <rect
                        x={7}
                        y={13.5}
                        width={10}
                        height={6.5}
                        rx={1.2}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                </>
            );
        case 'arrowRight':
            return (
                <path
                    d="M5 12H19M19 12L13.5 6.5M19 12L13.5 17.5"
                    stroke={color}
                    strokeWidth={1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            );
        case 'ruler':
            return (
                <>
                    <rect
                        x={4}
                        y={7.5}
                        width={16}
                        height={9}
                        rx={2}
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                    />
                    <path
                        d="M8 7.5V11M12 7.5V12.5M16 7.5V11"
                        stroke={color}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                    />
                </>
            );
        case 'whatsapp':
            return (
                <>
                    <path
                        d="M12 3.8C7.5 3.8 3.8 7.4 3.8 11.9C3.8 13.5 4.3 15.1 5.1 16.4L4 20.2L7.9 19.1C9.1 19.8 10.5 20.1 12 20.1C16.5 20.1 20.2 16.5 20.2 12C20.2 7.4 16.5 3.8 12 3.8Z"
                        fill={fillAccent}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinejoin="round"
                    />
                    <path
                        d="M9.5 9.2C9.8 11.8 12 14 14.7 14.4"
                        stroke={color}
                        strokeWidth={1.7}
                        strokeLinecap="round"
                    />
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

export function PortalSalonIcon({
    name,
    size = 18,
    color = '#DFBD83',
    fillAccent = 'rgba(223, 189, 131, 0.18)',
}: PortalSalonIconProps) {
    if (Platform.OS !== 'web') {
        return (
            <Text style={{ fontSize: Math.round(size * 0.85), color, fontWeight: '700' }}>
                {NATIVE_FALLBACK[name] || '✦'}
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
        renderSalonShapes(name, color, fillAccent),
    );
}
