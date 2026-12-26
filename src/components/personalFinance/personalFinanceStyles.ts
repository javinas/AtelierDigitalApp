// ==============================================================================
// ATELIER DIGITAL — M14: ESTILOS Y UTILIDADES UI COMPARTIDAS
// Archivo: src/components/personalFinance/personalFinanceStyles.ts
// ==============================================================================

import React, { createContext, useContext, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalAccountType,
    PersonalCurrencyCode,
    PersonalRecurrenceFrequency,
} from '../../types/personalFinance';

export type PersonalViewportMode = 'auto' | 'phone' | 'tablet' | 'laptop' | 'pc';

export const VIEWPORT_PRESETS: {
    mode: PersonalViewportMode;
    label: string;
    shortLabel: string;
    width: number | null;
}[] = [
    { mode: 'auto', label: 'Auto (Pantalla actual)', shortLabel: 'Auto', width: null },
    { mode: 'phone', label: 'Celular (390 px)', shortLabel: 'Celular', width: 390 },
    { mode: 'tablet', label: 'Tableta (768 px)', shortLabel: 'Tableta', width: 768 },
    { mode: 'laptop', label: 'Portátil (1100 px)', shortLabel: 'Portátil', width: 1100 },
    { mode: 'pc', label: 'PC Escritorio (1380 px)', shortLabel: 'PC', width: 1380 },
];

interface ViewportContextValue {
    viewportMode: PersonalViewportMode;
    setViewportMode: (mode: PersonalViewportMode) => void;
}

const PersonalFinanceViewportContext = createContext<ViewportContextValue>({
    viewportMode: 'auto',
    setViewportMode: () => undefined,
});

export function PersonalFinanceViewportProvider({ children }: { children: React.ReactNode }) {
    const [viewportMode, setViewportMode] = useState<PersonalViewportMode>('auto');
    const value = useMemo(
        () => ({ viewportMode, setViewportMode }),
        [viewportMode],
    );
    return React.createElement(
        PersonalFinanceViewportContext.Provider,
        { value },
        children,
    );
}

export interface PersonalFinanceLayoutMetrics {
    width: number;
    realWidth: number;
    simulatedWidth: number | null;
    viewportMode: PersonalViewportMode;
    setViewportMode: (mode: PersonalViewportMode) => void;
    isPhone: boolean;
    isTablet: boolean;
    isLaptop: boolean;
    isDesktop: boolean;
    isWidePc: boolean;
}

export function usePersonalFinanceLayout(): PersonalFinanceLayoutMetrics {
    const { width: rawWidth } = useWindowDimensions();
    const { viewportMode, setViewportMode } = useContext(PersonalFinanceViewportContext);
    const realWidth = rawWidth > 0 ? rawWidth : 390;
    const preset = VIEWPORT_PRESETS.find((p) => p.mode === viewportMode);
    const simulatedWidth = preset?.width ?? null;
    const effectiveWidth = simulatedWidth ?? realWidth;

    return {
        width: effectiveWidth,
        realWidth,
        simulatedWidth,
        viewportMode,
        setViewportMode,
        isPhone: effectiveWidth < 600,
        isTablet: effectiveWidth >= 600 && effectiveWidth < 960,
        isLaptop: effectiveWidth >= 960 && effectiveWidth < 1260,
        isDesktop: effectiveWidth >= 960,
        isWidePc: effectiveWidth >= 1260,
    };
}

export function formatCardCurrency(
    amount: number,
    currencyCode: PersonalCurrencyCode = 'COP',
): string {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const sign = safeAmount < 0 ? '-' : '';
    const abs = Math.abs(safeAmount);
    if (currencyCode === 'COP') {
        const rounded = Math.round(abs);
        const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        return `${sign}$${formatted}`;
    }
    const fixed = abs.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${sign}${currencyCode === 'EUR' ? '€' : 'US$'}${fixed}`;
}

export function formatCompactCalendarAmount(
    amount: number,
    currencyCode: PersonalCurrencyCode = 'COP',
): string {
    const abs = Math.abs(Number(amount) || 0);
    if (abs >= 1_000_000) {
        const m = abs / 1_000_000;
        return `${m >= 10 ? Math.round(m) : Number(m.toFixed(1))}M`;
    }
    if (abs >= 1000) {
        const k = abs / 1000;
        return `${k >= 10 || currencyCode === 'COP' ? Math.round(k) : Number(k.toFixed(1))}k`;
    }
    return currencyCode === 'COP' ? String(Math.round(abs)) : abs.toFixed(0);
}

export interface LabeledIconOption {
    icon: string;
    label: string;
    defaultColor?: string;
}

export const CATEGORY_ICON_CATALOG: LabeledIconOption[] = [
    { icon: 'food', label: 'Alimentación', defaultColor: '#A78350' },
    { icon: 'grocery', label: 'Supermercado', defaultColor: '#8A6A4A' },
    { icon: 'coffee', label: 'Café / Salidas', defaultColor: '#B57A3D' },
    { icon: 'home_house', label: 'Vivienda', defaultColor: '#3D6346' },
    { icon: 'utilities', label: 'Servicios', defaultColor: '#D49B4B' },
    { icon: 'transport', label: 'Transporte', defaultColor: '#5E6D7E' },
    { icon: 'travel', label: 'Viajes', defaultColor: '#32699E' },
    { icon: 'health', label: 'Salud', defaultColor: '#B54848' },
    { icon: 'wellness', label: 'Bienestar', defaultColor: '#2E7D6B' },
    { icon: 'beauty', label: 'Belleza', defaultColor: '#9E4B7B' },
    { icon: 'fashion', label: 'Moda', defaultColor: '#7D5A68' },
    { icon: 'gifts', label: 'Regalos', defaultColor: '#C76D44' },
    { icon: 'education', label: 'Educación', defaultColor: '#2F528F' },
    { icon: 'tech', label: 'Tecnología', defaultColor: '#4A4E69' },
    { icon: 'pets', label: 'Mascotas', defaultColor: '#8C6D62' },
    { icon: 'art', label: 'Ocio / Arte', defaultColor: '#9D4EDD' },
    { icon: 'fees', label: 'Honorarios', defaultColor: '#2E7D6B' },
    { icon: 'salary', label: 'Ingresos', defaultColor: '#3D6346' },
    { icon: 'investment', label: 'Inversión', defaultColor: '#1F6F8B' },
    { icon: 'savings', label: 'Ahorro', defaultColor: '#A78350' },
    { icon: 'card', label: 'Tarjeta', defaultColor: '#4C4B63' },
    { icon: 'taxes', label: 'Impuestos', defaultColor: '#9E3B3B' },
    { icon: 'repairs', label: 'Arreglos', defaultColor: '#6B7B54' },
    { icon: 'other', label: 'Otros', defaultColor: '#8A6A4A' },
];

export const ACCOUNT_ICON_CATALOG: LabeledIconOption[] = [
    { icon: 'bank', label: 'Banco', defaultColor: '#A78350' },
    { icon: 'cash', label: 'Efectivo', defaultColor: '#3D6346' },
    { icon: 'savings_acc', label: 'Ahorros', defaultColor: '#2E7D6B' },
    { icon: 'credit_card', label: 'Tarjeta Crédito', defaultColor: '#4C4B63' },
    { icon: 'debit_card', label: 'Tarjeta Débito', defaultColor: '#2F528F' },
    { icon: 'digital_wallet', label: 'Billetera', defaultColor: '#1F6F8B' },
    { icon: 'pocket', label: 'Bolsillo', defaultColor: '#8A6A4A' },
    { icon: 'investment_acc', label: 'Inversión', defaultColor: '#3A86FF' },
    { icon: 'home_pocket', label: 'Meta Hogar', defaultColor: '#6B7B54' },
    { icon: 'travel_pocket', label: 'Viajes', defaultColor: '#32699E' },
    { icon: 'loan', label: 'Préstamo', defaultColor: '#9E3B3B' },
    { icon: 'custom_acc', label: 'Reserva', defaultColor: '#7D5A68' },
];

export const PERSONAL_ICON_OPTIONS = CATEGORY_ICON_CATALOG.map((item) => item.icon);

export const PERSONAL_COLOR_OPTIONS = [
    '#A78350', // Oro Champagne
    '#8A6A4A', // Bronce Atelier
    '#171411', // Negro Atelier
    '#3D6346', // Verde Oliva
    '#2E7D6B', // Esmeralda Seda
    '#1F6F8B', // Zafiro Profundo
    '#2F528F', // Azul Marino
    '#5E6D7E', // Pizarra Azul
    '#4C4B63', // Índigo Nocturno
    '#7D5A68', // Ciruela Sastre
    '#9E3B3B', // Carmesí Apagado
    '#B84A39', // Terracota
    '#C76D44', // Coral Cálido
    '#D49B4B', // Ámbar Dorado
    '#6B7B54', // Salvia Real
    '#4F772D', // Musgo Botánico
    '#8C6D62', // Topo Cálido
    '#B5838D', // Rosa Polvo
    '#9D4EDD', // Amatista
    '#3A86FF', // Cobalto Vivo
    '#2A9D8F', // Turquesa Joya
    '#E76F51', // Mandarina Suave
    '#6D597A', // Lavanda Ahumada
    '#4A4E69', // Grafito Elegante
];

export const ACCOUNT_TYPE_LABELS: Record<PersonalAccountType, string> = {
    cash: 'Efectivo',
    bank: 'Cuenta Bancaria',
    savings: 'Cuenta de Ahorros',
    debit_card: 'Tarjeta Débito',
    credit_card: 'Tarjeta de Crédito',
    digital_wallet: 'Billetera Digital',
    investment: 'Inversión / CDT',
    pocket: 'Bolsillo / Apartado',
    loan: 'Préstamo / Tercero',
    other: 'Otra Cuenta',
    custom: 'Tipo Personalizado',
};

export function getAccountTypeDisplay(
    account: Pick<PersonalAccount, 'account_type' | 'account_group' | 'custom_type_label'>,
): string {
    if (account.account_type === 'custom' && account.custom_type_label?.trim()) {
        return account.custom_type_label.trim();
    }
    return ACCOUNT_TYPE_LABELS[account.account_type] || 'Cuenta';
}

export const FREQUENCY_LABELS: Record<PersonalRecurrenceFrequency, string> = {
    daily: 'Diaria',
    weekly: 'Semanal',
    biweekly: 'Quincenal',
    monthly: 'Mensual',
    yearly: 'Anual',
};

export function downloadPersonalCsvWeb(csvContent: string, filename: string): boolean {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof Blob === 'undefined') {
        return false;
    }
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
}

interface DateInputFieldProps {
    label?: string;
    value: string;
    onChange: (nextIso: string) => void;
    placeholder?: string;
}

export function PersonalDateField({
    label,
    value,
    onChange,
    placeholder = 'YYYY-MM-DD',
}: DateInputFieldProps) {
    const { isPhone } = usePersonalFinanceLayout();
    return React.createElement(
        View,
        { style: pfStyles.fieldBlock },
        label ? React.createElement(Text, { style: pfStyles.inputLabel }, label) : null,
        Platform.OS === 'web'
            ? React.createElement('input', {
                  type: 'date',
                  value: value || '',
                  onChange: (e: { target?: { value?: string } }) =>
                      onChange(e?.target?.value || ''),
                  style: {
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: isPhone ? '8px 8px' : '10px 12px',
                      borderRadius: 10,
                      border: `1px solid ${colors.border}`,
                      backgroundColor: colors.surface,
                      color: colors.atelierBlack,
                      fontSize: isPhone ? 12 : 13,
                      fontFamily: 'inherit',
                      outline: 'none',
                  },
              })
            : React.createElement(TextInput, {
                  style: pfStyles.input,
                  value,
                  onChangeText: onChange,
                  placeholder,
                  placeholderTextColor: colors.textMuted,
              }),
    );
}

export const pfStyles = StyleSheet.create({
    page: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    scrollContent: {
        paddingBottom: 48,
    },
    container: {
        width: '100%',
        maxWidth: 1380,
        alignSelf: 'center',
        paddingHorizontal: 16,
        paddingTop: 16,
        gap: 16,
    },
    // Top bar / Header Obsidian
    topUtilityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
    },
    backBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    backBtnText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    heroCard: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: '#2D2721',
        gap: 16,
    },
    heroTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 12,
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
        textTransform: 'uppercase',
    },
    heroTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: colors.ivoryWarm,
        marginTop: 4,
    },
    heroSubtitle: {
        fontSize: 13,
        color: '#CFC5B8',
        marginTop: 4,
        maxWidth: 680,
    },
    privacyBadge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#26201B',
        borderWidth: 1,
        borderColor: colors.champagneGold,
    },
    privacyBadgeText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.champagneGold,
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    kpiCard: {
        flexGrow: 1,
        flexBasis: 190,
        minWidth: 150,
        backgroundColor: '#221D18',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#362F28',
        gap: 4,
    },
    kpiLabel: {
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.7,
        color: '#B8ACA0',
        textTransform: 'uppercase',
    },
    kpiValue: {
        fontSize: 19,
        fontWeight: '700',
        color: colors.ivoryWarm,
    },
    kpiHint: {
        fontSize: 11,
        color: '#9C8F82',
    },
    heroActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    quickExpenseBtn: {
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: '#2B231D',
        borderWidth: 1,
        borderColor: colors.champagneGold,
    },
    quickIncomeBtn: {
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: colors.champagneGold,
        borderWidth: 1,
        borderColor: '#C9A875',
    },
    quickActionBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.ivoryWarm,
    },
    quickExpenseBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.ivoryWarm,
    },
    quickIncomeBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    // Cards & Sections
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 12,
    },
    cardSubtle: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 10,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    sectionSubtitle: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    // Main 9-tile grid (Fácil Presupuesto style)
    menuGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    menuTile: {
        flexGrow: 1,
        flexBasis: '30%',
        minWidth: 155,
        backgroundColor: '#F5EDE2',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#DCCBB3',
        gap: 10,
    },
    menuTileIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    menuTileIcon: {
        fontSize: 20,
    },
    menuTileTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    menuTileDesc: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 17,
    },
    // Subnav wrapped strip when inside a module section (no horizontal clipping)
    subNavWrapCard: {
        backgroundColor: '#FFFDF9',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 8,
        width: '100%',
    },
    subNavWrapCardMobile: {
        padding: 7,
        borderRadius: 12,
    },
    subNavScroll: {
        flexGrow: 0,
    },
    subNavRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
        width: '100%',
    },
    subNavChipCompact: {
        paddingHorizontal: 10,
        paddingVertical: 6.5,
    },
    subNavChipTextCompact: {
        fontSize: 11.5,
    },
    chip: {
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    chipActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    chipGoldActive: {
        backgroundColor: colors.champagneGold,
        borderColor: colors.champagneGold,
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    chipTextActive: {
        color: '#FFFFFF',
    },
    // Forms & inputs
    fieldBlock: {
        gap: 5,
        flexGrow: 1,
        minWidth: 0,
    },
    inputLabel: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.6,
        color: colors.textSecondary,
        textTransform: 'uppercase',
    },
    input: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: colors.atelierBlack,
    },
    rowWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        alignItems: 'center',
    },
    // Buttons
    primaryBtn: {
        minHeight: 42,
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: colors.atelierBlack,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    goldBtn: {
        minHeight: 42,
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        backgroundColor: colors.champagneGold,
        alignItems: 'center',
        justifyContent: 'center',
    },
    goldBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    secondaryBtn: {
        minHeight: 38,
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    secondaryBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    dangerBtn: {
        minHeight: 38,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dangerBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.error,
    },
    // Banners
    errorBanner: {
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        borderRadius: 12,
        padding: 12,
        gap: 4,
    },
    errorBannerText: {
        fontSize: 13,
        color: colors.error,
        fontWeight: '600',
    },
    successBanner: {
        backgroundColor: colors.successBg,
        borderWidth: 1,
        borderColor: colors.successBorder,
        borderRadius: 12,
        padding: 12,
        gap: 4,
    },
    successBannerText: {
        fontSize: 13,
        color: colors.success,
        fontWeight: '600',
    },
    infoBanner: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 12,
        padding: 14,
        gap: 6,
    },
    infoBannerTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    infoBannerText: {
        fontSize: 13,
        color: colors.textSecondary,
        lineHeight: 19,
    },
    // Modal shell
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 14,
    },
    modalCard: {
        width: '100%',
        maxWidth: 680,
        maxHeight: '92%',
        backgroundColor: colors.ivoryWarm,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        overflow: 'hidden',
    },
    modalHeader: {
        backgroundColor: colors.atelierBlack,
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.ivoryWarm,
    },
    modalSubtitle: {
        fontSize: 12,
        color: '#CFC5B8',
        marginTop: 2,
    },
    modalCloseBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#2C251E',
    },
    modalCloseText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.ivoryWarm,
    },
    modalBody: {
        padding: 16,
        gap: 12,
    },
    modalFooter: {
        padding: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.surface,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        flexWrap: 'wrap',
        gap: 10,
    },
    divider: {
        height: 1,
        backgroundColor: colors.border,
    },
    emptyBox: {
        padding: 24,
        borderRadius: 14,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        gap: 8,
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.atelierBlack,
        textAlign: 'center',
    },
    emptyText: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        maxWidth: 460,
    },
});
