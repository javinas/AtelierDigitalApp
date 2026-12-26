// ==============================================================================
// ATELIER DIGITAL — M14: MÓDULO PRINCIPAL FINANZAS PERSONALES (FÁCIL PRESUPUESTO)
// Archivo: src/components/personalFinance/PersonalFinanceModule.tsx
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    SafeAreaView,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import {
    clearSandboxWorkspaceData,
    copyBudgetsFromPreviousMonth,
    createPersonalAccount,
    createPersonalBudget,
    createPersonalCategory,
    createPersonalContact,
    createPersonalMovement,
    createPersonalRecurrence,
    createPersonalTemplate,
    createPersonalTransfer,
    createPersonalWorkspace,
    createSuggestedStarterCategories,
    deletePersonalAccount,
    deletePersonalBudget,
    deletePersonalMovement,
    deletePersonalRecurrence,
    deletePersonalTemplate,
    deletePersonalWorkspace,
    fetchPersonalFinanceBundle,
    reorderPersonalAccounts,
    seedSandboxWorkspaceSampleData,
    setActivePersonalWorkspace,
    syncDuePersonalRecurrences,
    updatePersonalAccount,
    updatePersonalBudget,
    updatePersonalCategory,
    updatePersonalContact,
    updatePersonalMovement,
    updatePersonalRecurrence,
    updatePersonalTransfer,
    updatePersonalWorkspace,
    upsertPersonalPreferences,
} from '../../services/personalFinanceService';
import {
    AccountLedgerEntry,
    PersonalAccount,
    PersonalFinanceBundle,
    PersonalFinanceSection,
    PersonalMovement,
    PersonalMovementKind,
    PersonalTemplate,
    SavePersonalMovementDTO,
    SavePersonalRecurrenceDTO,
} from '../../types/personalFinance';
import {
    advanceRecurrenceDate,
    computeAccountBalances,
    computeBudgetProgress,
    computeOverviewSnapshot,
    filterMovements,
    formatMonthTitleEs,
    formatPersonalCurrency,
    getMonthRange,
    getTodayIsoLocal,
    isTransferMovement,
} from '../../utils/personalFinanceEngine';
import { AccountLedgerView } from './AccountLedgerView';
import { AccountsSection, MoreSection } from './AccountsAndMoreView';
import { AccountTransferModal } from './AccountTransferModal';
import { CalendarView } from './CalendarView';
import { MovementFormModal } from './MovementFormModal';
import { MovementsListView } from './MovementsListView';
import { BudgetsSection, OverviewSection } from './OverviewAndBudgetsView';
import { PersonalAtelierIcon, PersonalIconBadge } from './PersonalAtelierIcon';
import { HomePulseBar } from './PersonalFinanceCharts';
import {
    formatCardCurrency,
    PersonalFinanceViewportProvider,
    pfStyles,
    usePersonalFinanceLayout,
    VIEWPORT_PRESETS,
} from './personalFinanceStyles';
import { ReportsView } from './ReportsView';
import { SettingsView } from './SettingsView';
import { WorkspaceSwitcherModal } from './WorkspaceSwitcherModal';

const MENU_TILES: {
    key: Exclude<PersonalFinanceSection, 'home'>;
    icon: string;
    title: string;
    desc: string;
    accentColor: string;
}[] = [
    {
        key: 'expenses',
        icon: 'expenses',
        title: 'Gastos',
        desc: 'Registrar, filtrar y consultar gastos',
        accentColor: '#6E5544',
    },
    {
        key: 'income',
        icon: 'income',
        title: 'Ingresos',
        desc: 'Registrar y seguir tus ingresos',
        accentColor: '#A78350',
    },
    {
        key: 'overview',
        icon: 'overview',
        title: 'Visión de conjunto',
        desc: 'Hoy, 7 días, mes, año y saldo en cuentas',
        accentColor: '#A78350',
    },
    {
        key: 'budget',
        icon: 'budget',
        title: 'Presupuesto',
        desc: 'Tope mensual, gastado y disponible',
        accentColor: '#2F528F',
    },
    {
        key: 'accounts',
        icon: 'accounts',
        title: 'Cuenta',
        desc: 'Cuentas, bolsillos, extractos y traslados',
        accentColor: '#1F7A72',
    },
    {
        key: 'reports',
        icon: 'reports',
        title: 'Informes',
        desc: 'Gráficas estilo M07 y 7 análisis por fecha',
        accentColor: '#7D5A68',
    },
    {
        key: 'calendar',
        icon: 'calendar',
        title: 'Calendario',
        desc: 'Totales diarios e historial por fecha',
        accentColor: '#1F6F8B',
    },
    {
        key: 'more',
        icon: 'more',
        title: 'Más',
        desc: 'Categorías, beneficiarios, plantillas y CSV',
        accentColor: '#8A6A4A',
    },
    {
        key: 'settings',
        icon: 'settings',
        title: 'Configuración',
        desc: 'Moneda, formato de fecha y semana',
        accentColor: '#5E6D7E',
    },
];

function PersonalFinanceModuleInner() {
    const { user, profile, role } = useAuth();
    const {
        isPhone,
        isTablet,
        realWidth,
        simulatedWidth,
        viewportMode,
        setViewportMode,
    } = usePersonalFinanceLayout();

    const [section, setSection] = useState<PersonalFinanceSection>('home');
    const [loading, setLoading] = useState(() => role === 'designer' && Boolean(user?.id));
    const [bundle, setBundle] = useState<PersonalFinanceBundle | null>(null);
    const [globalError, setGlobalError] = useState<string | null>(null);

    // Modal gestor de Espacios / Presupuestos / Modo Pruebas
    const [workspaceModalVisible, setWorkspaceModalVisible] = useState(false);

    // Modal rápido de ingreso / gasto
    const [modalVisible, setModalVisible] = useState(false);
    const [modalKind, setModalKind] = useState<PersonalMovementKind>('expense');
    const [editingMovement, setEditingMovement] = useState<PersonalMovement | null>(null);
    const [presetDateIso, setPresetDateIso] = useState<string | undefined>(undefined);
    const [presetAccountId, setPresetAccountId] = useState<string | null>(null);
    const [presetTemplate, setPresetTemplate] = useState<PersonalTemplate | null>(null);

    // Extracto por cuenta/bolsillo y traslados entre cuentas
    const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState<string | null>(null);
    const [editAccountSeed, setEditAccountSeed] = useState<PersonalAccount | null>(null);
    const [editAccountNonce, setEditAccountNonce] = useState(0);
    const [transferModalState, setTransferModalState] = useState<{
        visible: boolean;
        mode: 'transfer_to' | 'transfer_from' | 'edit_transfer';
        anchorAccountId: string;
        editingTransfer?: {
            transferGroupId: string;
            fromAccountId: string;
            toAccountId: string;
            amount: number;
            movementDate: string;
            notes: string | null;
        } | null;
    }>({ visible: false, mode: 'transfer_to', anchorAccountId: '' });

    const currentWorkspaceId = bundle?.activeWorkspaceId ?? null;

    const loadData = useCallback(
        async (syncRecurrencesOnLoad: boolean = true, workspaceIdOverride?: string | null) => {
            try {
                setLoading(true);
                setGlobalError(null);
                const targetWsId =
                    workspaceIdOverride !== undefined
                        ? workspaceIdOverride
                        : currentWorkspaceId;
                let data = await fetchPersonalFinanceBundle(targetWsId);
                if (!data.schemaNotReady && !data.error && syncRecurrencesOnLoad) {
                    const { generatedCount } = await syncDuePersonalRecurrences(
                        data.recurrences,
                        data.movements,
                        getTodayIsoLocal(),
                    );
                    if (generatedCount > 0) {
                        data = await fetchPersonalFinanceBundle(data.activeWorkspaceId);
                    }
                }
                setBundle(data);
            } catch (err: unknown) {
                setGlobalError(
                    err instanceof Error
                        ? err.message
                        : 'No se pudo cargar tu espacio de finanzas personales.',
                );
            } finally {
                setLoading(false);
            }
        },
        [currentWorkspaceId],
    );

    useEffect(() => {
        if (role !== 'designer' || !user?.id) return;
        let cancelled = false;
        void (async () => {
            try {
                let data = await fetchPersonalFinanceBundle();
                if (!data.schemaNotReady && !data.error) {
                    const { generatedCount } = await syncDuePersonalRecurrences(
                        data.recurrences,
                        data.movements,
                        getTodayIsoLocal(),
                    );
                    if (generatedCount > 0) {
                        data = await fetchPersonalFinanceBundle();
                    }
                }
                if (!cancelled) {
                    setGlobalError(null);
                    setBundle(data);
                }
            } catch (err: unknown) {
                if (!cancelled) {
                    setGlobalError(
                        err instanceof Error
                            ? err.message
                            : 'No se pudo cargar tu espacio de finanzas personales.',
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [role, user?.id]);

    const todayIso = getTodayIsoLocal();
    const currentMonthKey = todayIso.slice(0, 7);

    const overview = useMemo(() => {
        if (!bundle) return null;
        return computeOverviewSnapshot(bundle.accounts, bundle.movements, getTodayIsoLocal());
    }, [bundle]);

    const accountSummary = useMemo(() => {
        if (!bundle) return null;
        return computeAccountBalances(bundle.accounts, bundle.movements);
    }, [bundle]);

    const homeLiveStats = useMemo(() => {
        if (!bundle) {
            return {
                expenseTotal: 0,
                expenseCount: 0,
                incomeTotal: 0,
                incomeCount: 0,
                budgetCount: 0,
                budgetLimit: 0,
                budgetSpent: 0,
                budgetAvailable: 0,
                budgetUsedPct: 0,
                budgetIsOver: false,
            };
        }
        const monthRange = getMonthRange(currentMonthKey);
        const monthExpenses = filterMovements(bundle.movements, {
            kind: 'expense',
            startDate: monthRange.startDate,
            endDate: monthRange.endDate,
            excludeTransfers: true,
        });
        const monthIncomes = filterMovements(bundle.movements, {
            kind: 'income',
            startDate: monthRange.startDate,
            endDate: monthRange.endDate,
            excludeTransfers: true,
        });
        const budgetItems = computeBudgetProgress(
            bundle.budgets,
            bundle.movements,
            bundle.categories,
            currentMonthKey,
        );
        const generalBudgets = budgetItems.filter((it) => it.budget.category_id === null);
        const consolidated = generalBudgets.length > 0 ? generalBudgets : budgetItems;
        const budgetLimit = consolidated.reduce((acc, it) => acc + it.limitAmount, 0);
        const budgetSpent = consolidated.reduce((acc, it) => acc + it.spentAmount, 0);
        const budgetAvailable = budgetLimit - budgetSpent;
        const budgetUsedPct =
            budgetLimit > 0 ? Math.round((budgetSpent / budgetLimit) * 1000) / 10 : 0;

        return {
            expenseTotal: monthExpenses.reduce((acc, m) => acc + (Number(m.amount) || 0), 0),
            expenseCount: monthExpenses.length,
            incomeTotal: monthIncomes.reduce((acc, m) => acc + (Number(m.amount) || 0), 0),
            incomeCount: monthIncomes.length,
            budgetCount: budgetItems.length,
            budgetLimit,
            budgetSpent,
            budgetAvailable,
            budgetUsedPct,
            budgetIsOver: budgetAvailable < 0,
        };
    }, [bundle, currentMonthKey]);

    const openQuickCreate = (
        kind: PersonalMovementKind,
        dateIso?: string,
        accountIdOverride?: string | null,
    ) => {
        setModalKind(kind);
        setEditingMovement(null);
        setPresetTemplate(null);
        setPresetDateIso(dateIso);
        setPresetAccountId(accountIdOverride || null);
        setModalVisible(true);
    };

    const openEditMovement = (mov: PersonalMovement) => {
        if (isTransferMovement(mov) && mov.transfer_group_id) {
            const isOut = mov.kind === 'expense';
            setTransferModalState({
                visible: true,
                mode: 'edit_transfer',
                anchorAccountId: mov.account_id,
                editingTransfer: {
                    transferGroupId: mov.transfer_group_id,
                    fromAccountId: isOut
                        ? mov.account_id
                        : mov.transfer_counterpart_account_id || '',
                    toAccountId: isOut
                        ? mov.transfer_counterpart_account_id || ''
                        : mov.account_id,
                    amount: mov.amount,
                    movementDate: mov.movement_date,
                    notes: mov.notes,
                },
            });
            return;
        }
        setModalKind(mov.kind);
        setEditingMovement(mov);
        setPresetTemplate(null);
        setPresetAccountId(null);
        setPresetDateIso(undefined);
        setModalVisible(true);
    };

    const handleOpenTransferFromMenu = (
        mode: 'transfer_to' | 'transfer_from',
        anchorId: string,
    ) => {
        setTransferModalState({
            visible: true,
            mode,
            anchorAccountId: anchorId,
            editingTransfer: null,
        });
    };

    const selectedLedgerAccount = useMemo(() => {
        if (!bundle || !selectedLedgerAccountId) return null;
        return bundle.accounts.find((a) => a.id === selectedLedgerAccountId) || null;
    }, [bundle, selectedLedgerAccountId]);

    const activeWorkspace = useMemo(
        () =>
            bundle?.workspaces.find((w) => w.id === bundle.activeWorkspaceId) ||
            bundle?.workspaces[0] ||
            null,
        [bundle],
    );

    const handleSaveMovement = async (
        dto: SavePersonalMovementDTO,
        editingId?: string | null,
        extra?: {
            saveAsTemplateName?: string | null;
            recurrenceConfig?: Omit<
                SavePersonalRecurrenceDTO,
                'kind' | 'amount' | 'account_id'
            > | null;
            newContactName?: string | null;
        },
    ) => {
        let finalContactId = dto.contact_id || null;
        const contactRole = dto.kind === 'expense' ? 'beneficiary' : 'payer';

        if (!finalContactId && extra?.newContactName) {
            const createdContact = await createPersonalContact({
                contact_role: contactRole,
                name: extra.newContactName,
            });
            finalContactId = createdContact.id;
        }

        let createdRecurrenceId: string | null = dto.recurrence_id || null;
        let occurrenceDate: string | null = dto.recurrence_occurrence_date || null;

        if (!editingId && extra?.recurrenceConfig) {
            const nextRun = advanceRecurrenceDate(
                dto.movement_date,
                extra.recurrenceConfig.frequency,
                extra.recurrenceConfig.interval_count,
            );
            const rec = await createPersonalRecurrence({
                workspace_id: bundle?.activeWorkspaceId || null,
                kind: dto.kind,
                title: extra.recurrenceConfig.title,
                amount: dto.amount,
                category_id: dto.category_id,
                account_id: dto.account_id,
                contact_id: finalContactId,
                contact_name: dto.contact_name,
                notes: dto.notes,
                frequency: extra.recurrenceConfig.frequency,
                interval_count: extra.recurrenceConfig.interval_count,
                start_date: dto.movement_date,
                end_date: extra.recurrenceConfig.end_date || null,
                next_run_date: nextRun,
            });
            createdRecurrenceId = rec.id;
            occurrenceDate = dto.movement_date;
        }

        if (editingId) {
            await updatePersonalMovement(editingId, {
                ...dto,
                contact_id: finalContactId,
            });
        } else {
            await createPersonalMovement({
                ...dto,
                workspace_id: bundle?.activeWorkspaceId || null,
                contact_id: finalContactId,
                recurrence_id: createdRecurrenceId,
                recurrence_occurrence_date: occurrenceDate,
            });
        }

        if (!editingId && extra?.saveAsTemplateName) {
            await createPersonalTemplate({
                workspace_id: bundle?.activeWorkspaceId || null,
                kind: dto.kind,
                template_name: extra.saveAsTemplateName,
                amount: dto.amount,
                category_id: dto.category_id,
                account_id: dto.account_id,
                contact_id: finalContactId,
                contact_name: dto.contact_name,
                notes: dto.notes,
            });
        }

        await loadData(false);
    };

    const handleUseTemplate = async (tpl: PersonalTemplate) => {
        setModalKind(tpl.kind);
        setEditingMovement(null);
        setPresetTemplate(tpl);
        setPresetAccountId(null);
        setPresetDateIso(todayIso);
        setModalVisible(true);
    };

    // Guardia estricta de privacidad en UI
    if (role !== 'designer' || !user?.id) {
        return (
            <SafeAreaView style={pfStyles.page}>
                <View style={pfStyles.container}>
                    <View style={pfStyles.errorBanner}>
                        <Text style={pfStyles.errorBannerText}>
                            Acceso restringido: M14 es un espacio personal exclusivo de la
                            Diseñadora.
                        </Text>
                    </View>
                </View>
            </SafeAreaView>
        );
    }

    const currencyCode = bundle?.preferences.currency_code || 'COP';

    return (
        <SafeAreaView style={pfStyles.page}>
            <ScrollView
                contentContainerStyle={[
                    pfStyles.scrollContent,
                    isPhone && section === 'home' && { paddingBottom: 18 },
                ]}
            >
                {/* Barra Simulador de Dispositivos (visible solo en tableta/portátil/PC reales) */}
                {realWidth >= 600 ? (
                    <View
                        style={{
                            width: '100%',
                            maxWidth: 1380,
                            alignSelf: 'center',
                            paddingHorizontal: 16,
                            paddingTop: 10,
                        }}
                    >
                        <View
                            style={{
                                backgroundColor: colors.atelierBlack,
                                borderRadius: 12,
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                borderWidth: 1,
                                borderColor: '#2D2721',
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: 8,
                            }}
                        >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <PersonalAtelierIcon
                                    icon="tech"
                                    color={colors.champagneGold}
                                    size={15}
                                />
                                <Text
                                    style={{
                                        fontSize: 11,
                                        fontWeight: '700',
                                        letterSpacing: 0.7,
                                        color: colors.champagneGold,
                                        textTransform: 'uppercase',
                                    }}
                                >
                                    Simulador de Pantalla
                                </Text>
                                {simulatedWidth ? (
                                    <Text style={{ fontSize: 11, color: '#CFC5B8' }}>
                                        ({simulatedWidth} px)
                                    </Text>
                                ) : null}
                            </View>

                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                {VIEWPORT_PRESETS.map((preset) => {
                                    const active = viewportMode === preset.mode;
                                    return (
                                        <TouchableOpacity
                                            key={preset.mode}
                                            activeOpacity={0.85}
                                            onPress={() => setViewportMode(preset.mode)}
                                            style={{
                                                paddingHorizontal: 10,
                                                paddingVertical: 5,
                                                borderRadius: 999,
                                                backgroundColor: active
                                                    ? colors.champagneGold
                                                    : '#26201B',
                                                borderWidth: 1,
                                                borderColor: active
                                                    ? '#DFBD83'
                                                    : '#3D342B',
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: '700',
                                                    color: active
                                                        ? colors.atelierBlack
                                                        : colors.ivoryWarm,
                                                }}
                                            >
                                                {preset.shortLabel}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    </View>
                ) : null}

                <View
                    style={[
                        pfStyles.container,
                        isPhone && {
                            paddingHorizontal: section === 'home' ? 10 : 12,
                            paddingTop: section === 'home' ? 8 : 12,
                            gap: section === 'home' ? 8 : 12,
                        },
                        simulatedWidth
                            ? {
                                  width: Math.min(simulatedWidth, Math.max(320, realWidth - 20)),
                                  maxWidth: simulatedWidth,
                                  ...(isPhone || isTablet
                                      ? {
                                            marginTop: 10,
                                            borderRadius: 24,
                                            borderWidth: 2,
                                            borderColor: '#D6C4AA',
                                            backgroundColor: colors.ivoryWarm,
                                            paddingBottom: 14,
                                        }
                                      : {}),
                              }
                            : undefined,
                    ]}
                >
                    {/* Barra superior */}
                    <View
                        style={[
                            pfStyles.topUtilityRow,
                            isPhone && section === 'home' && { gap: 6, flexWrap: 'nowrap' },
                        ]}
                    >
                        <TouchableOpacity
                            style={[
                                pfStyles.backBtn,
                                isPhone &&
                                    section === 'home' && {
                                        paddingHorizontal: 10,
                                        paddingVertical: 6,
                                    },
                            ]}
                            onPress={() => {
                                if (section !== 'home') {
                                    setSection('home');
                                } else {
                                    router.replace('/(designer)');
                                }
                            }}
                        >
                            <Text
                                style={[
                                    pfStyles.backBtnText,
                                    isPhone && section === 'home' && { fontSize: 12 },
                                ]}
                            >
                                {isPhone
                                    ? section !== 'home'
                                        ? '← Inicio M14'
                                        : '← Atelier'
                                    : section !== 'home'
                                      ? '← Volver a Finanzas M14'
                                      : '← Volver al Atelier'}
                            </Text>
                        </TouchableOpacity>

                        {isPhone && section === 'home' && bundle && !bundle.schemaNotReady ? (
                            <TouchableOpacity
                                onPress={() => setWorkspaceModalVisible(true)}
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 5,
                                    paddingHorizontal: 8,
                                    paddingVertical: 6,
                                    borderRadius: 999,
                                    backgroundColor: activeWorkspace?.is_sandbox
                                        ? '#F3DFB9'
                                        : '#F5EDE2',
                                    borderWidth: 1,
                                    borderColor: colors.champagneGold,
                                }}
                            >
                                <PersonalAtelierIcon
                                    icon={activeWorkspace?.is_sandbox ? 'sandbox' : 'workspace'}
                                    color={colors.atelierBlack}
                                    size={13}
                                />
                                <Text
                                    style={{
                                        fontSize: 11,
                                        fontWeight: '700',
                                        color: colors.atelierBlack,
                                    }}
                                    numberOfLines={1}
                                >
                                    {activeWorkspace?.name || 'Finanzas'} ▾
                                </Text>
                            </TouchableOpacity>
                        ) : null}

                        <View style={pfStyles.rowWrap}>
                            {section !== 'home' && !isPhone ? (
                                <TouchableOpacity
                                    style={pfStyles.secondaryBtn}
                                    onPress={() => router.replace('/(designer)')}
                                >
                                    <Text style={pfStyles.secondaryBtnText}>Panel Atelier</Text>
                                </TouchableOpacity>
                            ) : null}
                            <TouchableOpacity
                                style={[
                                    pfStyles.secondaryBtn,
                                    isPhone &&
                                        section === 'home' && {
                                            paddingHorizontal: 10,
                                            paddingVertical: 6,
                                            minHeight: 30,
                                        },
                                ]}
                                onPress={() => void loadData(true)}
                            >
                                <Text
                                    style={[
                                        pfStyles.secondaryBtnText,
                                        isPhone && section === 'home' && { fontSize: 12 },
                                    ]}
                                >
                                    {isPhone ? '↻' : '↻ Actualizar'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Cabecera Obsidian Atelier: versión ultra-compacta en Celular Inicio para caber en 1 pantalla */}
                    {isPhone && section === 'home' ? (
                        <View
                            style={[
                                pfStyles.heroCard,
                                { padding: 11, gap: 8, borderRadius: 15 },
                            ]}
                        >
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                }}
                            >
                                <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text
                                        style={[pfStyles.heroEyebrow, { fontSize: 9.5 }]}
                                        numberOfLines={1}
                                    >
                                        M14 · {formatMonthTitleEs(currentMonthKey).toUpperCase()}
                                    </Text>
                                    <Text
                                        style={{
                                            fontSize: 15.5,
                                            fontWeight: '700',
                                            color: colors.ivoryWarm,
                                        }}
                                        numberOfLines={1}
                                    >
                                        Fácil Presupuesto · Privado
                                    </Text>
                                </View>
                                <View
                                    style={{
                                        backgroundColor: '#221D18',
                                        borderRadius: 10,
                                        paddingHorizontal: 9,
                                        paddingVertical: 5,
                                        borderWidth: 1,
                                        borderColor: '#3D342B',
                                        alignItems: 'flex-end',
                                    }}
                                >
                                    <Text style={{ fontSize: 9, color: '#B8ACA0', fontWeight: '600' }}>
                                        BALANCE MES
                                    </Text>
                                    <Text
                                        style={{
                                            fontSize: 13,
                                            fontWeight: '700',
                                            color: colors.champagneGold,
                                        }}
                                        numberOfLines={1}
                                    >
                                        {formatCardCurrency(
                                            overview?.currentMonth.netBalance || 0,
                                            currencyCode,
                                        )}
                                    </Text>
                                </View>
                            </View>

                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.quickExpenseBtn,
                                        {
                                            flex: 1,
                                            paddingVertical: 8,
                                            minHeight: 36,
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        },
                                    ]}
                                    onPress={() => openQuickCreate('expense')}
                                >
                                    <Text style={[pfStyles.quickExpenseBtnText, { fontSize: 12 }]}>
                                        + Registrar Gasto
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.quickIncomeBtn,
                                        {
                                            flex: 1,
                                            paddingVertical: 8,
                                            minHeight: 36,
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        },
                                    ]}
                                    onPress={() => openQuickCreate('income')}
                                >
                                    <Text style={[pfStyles.quickIncomeBtnText, { fontSize: 12 }]}>
                                        + Registrar Ingreso
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <HomePulseBar
                                income={overview?.currentMonth.income || 0}
                                expense={overview?.currentMonth.expense || 0}
                                currencyCode={currencyCode}
                                compact
                            />
                        </View>
                    ) : (
                        <View style={[pfStyles.heroCard, isPhone && { padding: 14, gap: 12 }]}>
                        <View style={pfStyles.heroTopRow}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={pfStyles.heroEyebrow}>
                                    {isPhone
                                        ? 'M14 · FINANZAS PERSONALES'
                                        : 'M14 · FINANZAS PERSONALES DE LA DISEÑADORA'}
                                </Text>
                                <Text style={[pfStyles.heroTitle, isPhone && { fontSize: 19 }]}>
                                    Fácil Presupuesto · Espacio Privado
                                </Text>
                                {!isPhone ? (
                                    <Text style={pfStyles.heroSubtitle}>
                                        Gestión personal de ingresos, gastos, cuentas y presupuesto
                                        de {profile?.full_name || 'Katherine Carroll'}.
                                        Completamente separado de la operación comercial del Atelier.
                                    </Text>
                                ) : null}
                            </View>
                            <View style={pfStyles.privacyBadge}>
                                <Text style={pfStyles.privacyBadgeText}>
                                    {isPhone ? 'Espacio Privado' : 'Solo visible para ti'}
                                </Text>
                            </View>
                        </View>

                        {/* Selector de Presupuesto / Libro de Trabajo & Modo Pruebas */}
                        {bundle && !bundle.schemaNotReady ? (
                            <View
                                style={{
                                    backgroundColor: activeWorkspace?.is_sandbox
                                        ? '#2B2114'
                                        : '#221D18',
                                    borderRadius: 12,
                                    paddingHorizontal: 12,
                                    paddingVertical: 10,
                                    borderWidth: 1,
                                    borderColor: activeWorkspace?.is_sandbox
                                        ? '#D49B4B'
                                        : '#362F28',
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: 10,
                                }}
                            >
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 9,
                                        flex: 1,
                                        minWidth: 180,
                                    }}
                                >
                                    <PersonalIconBadge
                                        icon={
                                            activeWorkspace?.is_sandbox
                                                ? 'sandbox'
                                                : activeWorkspace?.icon || 'workspace'
                                        }
                                        color={
                                            activeWorkspace?.is_sandbox
                                                ? '#D49B4B'
                                                : activeWorkspace?.color_hex ||
                                                  colors.champagneGold
                                        }
                                        size={34}
                                        iconSize={17}
                                        radius={10}
                                        darkSurface
                                    />
                                    <View style={{ flex: 1, minWidth: 0 }}>
                                        <Text
                                            style={{
                                                fontSize: 10,
                                                fontWeight: '700',
                                                letterSpacing: 0.9,
                                                color: activeWorkspace?.is_sandbox
                                                    ? '#F3C983'
                                                    : colors.champagneGold,
                                                textTransform: 'uppercase',
                                            }}
                                        >
                                            {activeWorkspace?.is_sandbox
                                                ? 'MODO PRUEBAS ACTIVO (BORRABLE)'
                                                : 'PRESUPUESTO DE TRABAJO ACTIVO'}
                                        </Text>
                                        <Text
                                            style={{
                                                fontSize: 13.5,
                                                fontWeight: '700',
                                                color: colors.ivoryWarm,
                                            }}
                                            numberOfLines={1}
                                        >
                                            {activeWorkspace?.name || 'Finanzas Personales'}
                                        </Text>
                                    </View>
                                </View>

                                <TouchableOpacity
                                    style={[
                                        pfStyles.goldBtn,
                                        { paddingHorizontal: 12, paddingVertical: 8 },
                                    ]}
                                    onPress={() => setWorkspaceModalVisible(true)}
                                >
                                    <Text style={pfStyles.goldBtnText}>
                                        {isPhone
                                            ? 'Espacios / Pruebas'
                                            : 'Cambiar / Crear Presupuesto o Pruebas'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : null}

                        <View style={[pfStyles.kpiGrid, isPhone && { gap: 8 }]}>
                            <View
                                style={[
                                    pfStyles.kpiCard,
                                    isPhone && {
                                        width: '48.2%',
                                        flexGrow: 0,
                                        flexBasis: 'auto',
                                        minWidth: 0,
                                        padding: 11,
                                    },
                                ]}
                            >
                                <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                                    Ingresos ({formatMonthTitleEs(currentMonthKey)})
                                </Text>
                                <Text
                                    style={[
                                        pfStyles.kpiValue,
                                        isPhone && { fontSize: 16 },
                                        { color: '#DFBD83' },
                                    ]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                >
                                    {formatPersonalCurrency(
                                        overview?.currentMonth.income || 0,
                                        currencyCode,
                                    )}
                                </Text>
                                {!isPhone ? (
                                    <Text style={pfStyles.kpiHint}>Entradas del mes actual</Text>
                                ) : null}
                            </View>

                            <View
                                style={[
                                    pfStyles.kpiCard,
                                    isPhone && {
                                        width: '48.2%',
                                        flexGrow: 0,
                                        flexBasis: 'auto',
                                        minWidth: 0,
                                        padding: 11,
                                    },
                                ]}
                            >
                                <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                                    Gastos ({formatMonthTitleEs(currentMonthKey)})
                                </Text>
                                <Text
                                    style={[
                                        pfStyles.kpiValue,
                                        isPhone && { fontSize: 16 },
                                        { color: '#D7B49E' },
                                    ]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                >
                                    {formatPersonalCurrency(
                                        overview?.currentMonth.expense || 0,
                                        currencyCode,
                                    )}
                                </Text>
                                {!isPhone ? (
                                    <Text style={pfStyles.kpiHint}>Salidas del mes actual</Text>
                                ) : null}
                            </View>

                            <View
                                style={[
                                    pfStyles.kpiCard,
                                    isPhone && {
                                        width: '48.2%',
                                        flexGrow: 0,
                                        flexBasis: 'auto',
                                        minWidth: 0,
                                        padding: 11,
                                    },
                                ]}
                            >
                                <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                                    Balance del Mes
                                </Text>
                                <Text
                                    style={[pfStyles.kpiValue, isPhone && { fontSize: 16 }]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                >
                                    {formatPersonalCurrency(
                                        overview?.currentMonth.netBalance || 0,
                                        currencyCode,
                                    )}
                                </Text>
                                {!isPhone ? (
                                    <Text style={pfStyles.kpiHint}>Ingresos − Gastos del mes</Text>
                                ) : null}
                            </View>

                            <View
                                style={[
                                    pfStyles.kpiCard,
                                    isPhone && {
                                        width: '48.2%',
                                        flexGrow: 0,
                                        flexBasis: 'auto',
                                        minWidth: 0,
                                        padding: 11,
                                    },
                                ]}
                            >
                                <Text style={pfStyles.kpiLabel} numberOfLines={1}>
                                    Saldo Cuentas ({accountSummary?.totals.activeCount || 0})
                                </Text>
                                <Text
                                    style={[
                                        pfStyles.kpiValue,
                                        isPhone && { fontSize: 16 },
                                        { color: colors.champagneGold },
                                    ]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                >
                                    {formatPersonalCurrency(
                                        accountSummary?.totals.activeBalance || 0,
                                        currencyCode,
                                    )}
                                </Text>
                                {!isPhone ? (
                                    <Text style={pfStyles.kpiHint}>
                                        {accountSummary?.totals.activeCount || 0} cuenta(s)
                                        activa(s)
                                    </Text>
                                ) : null}
                            </View>
                        </View>

                        <View style={pfStyles.heroActionsRow}>
                            <TouchableOpacity
                                style={[
                                    pfStyles.quickExpenseBtn,
                                    {
                                        flex: isPhone ? 1 : undefined,
                                        minHeight: 44,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    },
                                ]}
                                onPress={() => openQuickCreate('expense')}
                            >
                                <Text style={pfStyles.quickExpenseBtnText}>
                                    {isPhone ? '+ Gasto' : '+ Registrar Gasto'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    pfStyles.quickIncomeBtn,
                                    {
                                        flex: isPhone ? 1 : undefined,
                                        minHeight: 44,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    },
                                ]}
                                onPress={() => openQuickCreate('income')}
                            >
                                <Text style={pfStyles.quickIncomeBtnText}>
                                    {isPhone ? '+ Ingreso' : '+ Registrar Ingreso'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <HomePulseBar
                            income={overview?.currentMonth.income || 0}
                            expense={overview?.currentMonth.expense || 0}
                            currencyCode={currencyCode}
                        />
                    </View>
                    )}

                    {/* Estado de carga o migración pendiente */}
                    {loading ? (
                        <View style={[pfStyles.card, { alignItems: 'center', paddingVertical: 36 }]}>
                            <ActivityIndicator size="large" color={colors.champagneGold} />
                            <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                                Cargando tus finanzas personales...
                            </Text>
                        </View>
                    ) : globalError ? (
                        <View style={pfStyles.errorBanner}>
                            <Text style={pfStyles.errorBannerText}>{globalError}</Text>
                        </View>
                    ) : bundle?.schemaNotReady ? (
                        <View style={pfStyles.infoBanner}>
                            <Text style={pfStyles.infoBannerTitle}>
                                Base de datos M14 pendiente de aplicar en Supabase
                            </Text>
                            <Text style={pfStyles.infoBannerText}>
                                La migración SQL ya fue preparada en{' '}
                                supabase/migrations/20261216160000_m14_personal_finance_foundation.sql.
                                Una vez autorices ejecutar esa migración en Supabase, podrás crear
                                tus cuentas, categorías y movimientos reales aquí mismo.
                            </Text>
                        </View>
                    ) : bundle?.error ? (
                        <View style={pfStyles.errorBanner}>
                            <Text style={pfStyles.errorBannerText}>{bundle.error}</Text>
                        </View>
                    ) : null}

                    {/* Barra rápida entre secciones (wrap limpio sin recortes en móvil/tableta/PC) */}
                    {!loading && bundle && !bundle.schemaNotReady && section !== 'home' ? (
                        <View style={[pfStyles.subNavWrapCard, isPhone && pfStyles.subNavWrapCardMobile]}>
                            <View style={pfStyles.subNavRow}>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.chip,
                                        isPhone && pfStyles.subNavChipCompact,
                                        { flexDirection: 'row', alignItems: 'center', gap: 5 },
                                    ]}
                                    onPress={() => setSection('home')}
                                    activeOpacity={0.82}
                                >
                                    <PersonalAtelierIcon
                                        icon="home"
                                        color={colors.champagneGold}
                                        size={isPhone ? 12 : 14}
                                    />
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            isPhone && pfStyles.subNavChipTextCompact,
                                        ]}
                                    >
                                        Inicio M14
                                    </Text>
                                </TouchableOpacity>
                                {MENU_TILES.map((item) => {
                                    const isSel = section === item.key;
                                    return (
                                        <TouchableOpacity
                                            key={item.key}
                                            style={[
                                                pfStyles.chip,
                                                isPhone && pfStyles.subNavChipCompact,
                                                isSel && pfStyles.chipActive,
                                                { flexDirection: 'row', alignItems: 'center', gap: 5 },
                                            ]}
                                            onPress={() => {
                                                setSelectedLedgerAccountId(null);
                                                setSection(item.key);
                                            }}
                                            activeOpacity={0.82}
                                        >
                                            <PersonalAtelierIcon
                                                icon={item.icon}
                                                color={isSel ? colors.ivoryWarm : item.accentColor}
                                                size={isPhone ? 12 : 14}
                                            />
                                            <Text
                                                style={[
                                                    pfStyles.chipText,
                                                    isPhone && pfStyles.subNavChipTextCompact,
                                                    isSel && pfStyles.chipTextActive,
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {item.title}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    ) : null}

                    {/* Contenido por sección */}
                    {!loading && bundle && !bundle.schemaNotReady ? (
                        section === 'home' ? (
                            <View style={{ gap: 16 }}>
                                {bundle.accounts.length === 0 ? (
                                    <View style={pfStyles.infoBanner}>
                                        <Text style={pfStyles.infoBannerTitle}>
                                            Primer paso recomendado
                                        </Text>
                                        <Text style={pfStyles.infoBannerText}>
                                            Aún no tienes cuentas personales creadas. Entra a{' '}
                                            <Text style={{ fontWeight: '700' }}>Cuenta</Text> para
                                            registrar tus cuentas reales (Efectivo, Bancolombia,
                                            Nequi, etc.) y en{' '}
                                            <Text style={{ fontWeight: '700' }}>Más</Text> puedes
                                            cargar tus categorías personales en 1 clic.
                                        </Text>
                                    </View>
                                ) : null}

                                <View style={[pfStyles.menuGrid, isPhone && { gap: 7 }]}>
                                    {MENU_TILES.map((tile) => {
                                        const activeCount = accountSummary?.totals.activeCount || 0;
                                        const totalAccountsCount = bundle.accounts.length;
                                        const activeBalance =
                                            accountSummary?.totals.activeBalance || 0;
                                        const formatTileAmount = (val: number) =>
                                            formatCardCurrency(val, currencyCode);

                                        let liveFigure: string | null = null;
                                        let liveFigureColor = colors.atelierBlack;
                                        let liveSubtext = tile.desc;
                                        let compactTitle = tile.title;

                                        if (isPhone) {
                                            if (tile.key === 'overview') compactTitle = 'Visión';
                                            if (tile.key === 'settings') compactTitle = 'Config.';
                                        }

                                        if (tile.key === 'expenses') {
                                            liveFigure = formatTileAmount(
                                                homeLiveStats.expenseTotal,
                                            );
                                            liveFigureColor = '#6E5544';
                                            liveSubtext = isPhone
                                                ? `${homeLiveStats.expenseCount} mov. mes`
                                                : `Gastos del mes · ${homeLiveStats.expenseCount} mov.`;
                                        } else if (tile.key === 'income') {
                                            liveFigure = formatTileAmount(
                                                homeLiveStats.incomeTotal,
                                            );
                                            liveFigureColor = '#8A6A4A';
                                            liveSubtext = isPhone
                                                ? `${homeLiveStats.incomeCount} mov. mes`
                                                : `Ingresos del mes · ${homeLiveStats.incomeCount} mov.`;
                                        } else if (tile.key === 'accounts') {
                                            liveFigure = formatTileAmount(activeBalance);
                                            liveFigureColor = colors.atelierBlack;
                                            liveSubtext =
                                                totalAccountsCount === 0
                                                    ? 'Sin cuentas'
                                                    : isPhone
                                                      ? `${activeCount}/${totalAccountsCount} activas`
                                                      : `${activeCount} de ${totalAccountsCount} activa(s)`;
                                        } else if (tile.key === 'budget') {
                                            if (homeLiveStats.budgetCount > 0) {
                                                liveFigure = `${Math.round(homeLiveStats.budgetUsedPct)}% usado`;
                                                liveFigureColor = homeLiveStats.budgetIsOver
                                                    ? '#7D5A68'
                                                    : '#8A6A4A';
                                                liveSubtext = homeLiveStats.budgetIsOver
                                                    ? isPhone
                                                        ? `Exc. ${formatTileAmount(Math.abs(homeLiveStats.budgetAvailable))}`
                                                        : `Excedido ${formatTileAmount(Math.abs(homeLiveStats.budgetAvailable))}`
                                                    : isPhone
                                                      ? `Disp. ${formatTileAmount(homeLiveStats.budgetAvailable)}`
                                                      : `Disponible ${formatTileAmount(homeLiveStats.budgetAvailable)}`;
                                            } else {
                                                liveFigure = 'Sin tope';
                                                liveFigureColor = colors.textSecondary;
                                                liveSubtext = isPhone
                                                    ? 'Crear tope'
                                                    : 'Define tu tope mensual';
                                            }
                                        } else if (isPhone) {
                                            if (tile.key === 'overview') liveSubtext = 'Hoy, mes, año';
                                            if (tile.key === 'reports') liveSubtext = '7 análisis SVG';
                                            if (tile.key === 'calendar') liveSubtext = 'Diario / mes';
                                            if (tile.key === 'more') liveSubtext = 'Categ. y CSV';
                                            if (tile.key === 'settings') liveSubtext = 'Moneda y fecha';
                                        }

                                        return (
                                            <TouchableOpacity
                                                key={tile.key}
                                                style={[
                                                    pfStyles.menuTile,
                                                    isPhone
                                                        ? {
                                                              width: '31.7%',
                                                              flexGrow: 0,
                                                              flexBasis: 'auto',
                                                              minWidth: 0,
                                                              paddingHorizontal: 8,
                                                              paddingVertical: 9,
                                                              gap: 5,
                                                              borderRadius: 13,
                                                              justifyContent: 'space-between',
                                                          }
                                                        : isTablet
                                                          ? {
                                                                width: '31.6%',
                                                                flexGrow: 1,
                                                                flexBasis: '31%',
                                                                minWidth: 165,
                                                                padding: 13,
                                                                gap: 7,
                                                            }
                                                          : undefined,
                                                ]}
                                                activeOpacity={0.85}
                                                onPress={() => {
                                                    setSelectedLedgerAccountId(null);
                                                    setSection(tile.key);
                                                }}
                                            >
                                                <View
                                                    style={{
                                                        flexDirection: 'row',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        gap: 6,
                                                    }}
                                                >
                                                    <PersonalIconBadge
                                                        icon={tile.icon}
                                                        color={tile.accentColor}
                                                        size={isPhone ? 28 : isTablet ? 36 : 42}
                                                        iconSize={isPhone ? 15 : isTablet ? 18 : 21}
                                                        radius={isPhone ? 8 : 12}
                                                    />
                                                    {!isPhone && !isTablet && liveFigure ? (
                                                        <Text
                                                            style={{
                                                                flex: 1,
                                                                minWidth: 0,
                                                                textAlign: 'right',
                                                                fontSize: 16,
                                                                fontWeight: '700',
                                                                color: liveFigureColor,
                                                            }}
                                                            numberOfLines={1}
                                                            adjustsFontSizeToFit
                                                        >
                                                            {liveFigure}
                                                        </Text>
                                                    ) : null}
                                                </View>

                                                <View style={{ gap: isPhone ? 2 : 3 }}>
                                                    <Text
                                                        style={[
                                                            pfStyles.menuTileTitle,
                                                            isPhone && { fontSize: 11.5 },
                                                        ]}
                                                        numberOfLines={1}
                                                    >
                                                        {compactTitle}
                                                    </Text>
                                                    {(isPhone || isTablet) && liveFigure ? (
                                                        <Text
                                                            style={{
                                                                fontSize: isPhone ? 12.5 : 15,
                                                                fontWeight: '700',
                                                                color: liveFigureColor,
                                                            }}
                                                            numberOfLines={1}
                                                            adjustsFontSizeToFit
                                                        >
                                                            {liveFigure}
                                                        </Text>
                                                    ) : null}
                                                    {tile.key === 'budget' &&
                                                    homeLiveStats.budgetCount > 0 ? (
                                                        <View
                                                            style={{
                                                                height: isPhone ? 4 : 5,
                                                                borderRadius: 999,
                                                                backgroundColor: '#E5D8C5',
                                                                overflow: 'hidden',
                                                                marginVertical: 1,
                                                            }}
                                                        >
                                                            <View
                                                                style={{
                                                                    height: '100%',
                                                                    width: `${Math.min(100, Math.max(4, homeLiveStats.budgetUsedPct))}%`,
                                                                    backgroundColor:
                                                                        homeLiveStats.budgetIsOver
                                                                            ? '#7D5A68'
                                                                            : colors.champagneGold,
                                                                    borderRadius: 999,
                                                                }}
                                                            />
                                                        </View>
                                                    ) : null}
                                                    <Text
                                                        style={[
                                                            pfStyles.menuTileDesc,
                                                            isPhone && {
                                                                fontSize: 10,
                                                                lineHeight: 13,
                                                            },
                                                        ]}
                                                        numberOfLines={isPhone ? 1 : 2}
                                                    >
                                                        {liveSubtext}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>
                        ) : section === 'expenses' ? (
                            <MovementsListView
                                kind="expense"
                                movements={bundle.movements}
                                accounts={bundle.accounts}
                                categories={bundle.categories}
                                preferences={bundle.preferences}
                                onAddNew={() => openQuickCreate('expense')}
                                onEdit={openEditMovement}
                                onDelete={async (id) => {
                                    await deletePersonalMovement(id);
                                    await loadData(false);
                                }}
                                onOpenWorkspaceSwitcher={() => setWorkspaceModalVisible(true)}
                            />
                        ) : section === 'income' ? (
                            <MovementsListView
                                kind="income"
                                movements={bundle.movements}
                                accounts={bundle.accounts}
                                categories={bundle.categories}
                                preferences={bundle.preferences}
                                onAddNew={() => openQuickCreate('income')}
                                onEdit={openEditMovement}
                                onDelete={async (id) => {
                                    await deletePersonalMovement(id);
                                    await loadData(false);
                                }}
                                onOpenWorkspaceSwitcher={() => setWorkspaceModalVisible(true)}
                            />
                        ) : section === 'overview' ? (
                            <OverviewSection
                                accounts={bundle.accounts}
                                movements={bundle.movements}
                                currencyCode={bundle.preferences.currency_code}
                                onNavigateAccounts={() => setSection('accounts')}
                            />
                        ) : section === 'budget' ? (
                            <BudgetsSection
                                budgets={bundle.budgets}
                                movements={bundle.movements}
                                categories={bundle.categories}
                                currencyCode={bundle.preferences.currency_code}
                                onCreateBudget={async (dto) => {
                                    await createPersonalBudget({
                                        ...dto,
                                        workspace_id: bundle.activeWorkspaceId || null,
                                    });
                                    await loadData(false);
                                }}
                                onUpdateBudget={async (id, dto) => {
                                    await updatePersonalBudget(id, dto);
                                    await loadData(false);
                                }}
                                onDeleteBudget={async (id) => {
                                    await deletePersonalBudget(id);
                                    await loadData(false);
                                }}
                                onCopyFromPreviousMonth={async (fromMonth, toMonth) => {
                                    const res = await copyBudgetsFromPreviousMonth(
                                        bundle.activeWorkspaceId,
                                        fromMonth,
                                        toMonth,
                                    );
                                    await loadData(false);
                                    return res.copiedCount;
                                }}
                                onOpenWorkspaceSwitcher={() => setWorkspaceModalVisible(true)}
                            />
                        ) : section === 'accounts' ? (
                            selectedLedgerAccount ? (
                                <AccountLedgerView
                                    account={selectedLedgerAccount}
                                    allAccounts={bundle.accounts}
                                    movements={bundle.movements}
                                    categories={bundle.categories}
                                    preferences={bundle.preferences}
                                    onBack={() => setSelectedLedgerAccountId(null)}
                                    onAddExpense={(accId) => openQuickCreate('expense', undefined, accId)}
                                    onAddIncome={(accId) => openQuickCreate('income', undefined, accId)}
                                    onTransferOut={(accId) =>
                                        handleOpenTransferFromMenu('transfer_to', accId)
                                    }
                                    onEditAccount={(acc) => {
                                        setSelectedLedgerAccountId(null);
                                        setEditAccountSeed(acc);
                                        setEditAccountNonce((n) => n + 1);
                                    }}
                                    onEditEntry={(entry: AccountLedgerEntry) =>
                                        openEditMovement(entry.movement)
                                    }
                                    onDeleteMovement={async (movId) => {
                                        await deletePersonalMovement(movId);
                                        await loadData(false);
                                    }}
                                />
                            ) : (
                                <AccountsSection
                                    key={
                                        editAccountSeed
                                            ? `edit-${editAccountSeed.id}-${editAccountNonce}`
                                            : 'accounts-normal'
                                    }
                                    accounts={bundle.accounts}
                                    movements={bundle.movements}
                                    preferences={bundle.preferences}
                                    initialEditAccount={editAccountSeed}
                                    onCreateAccount={async (dto) => {
                                        setEditAccountSeed(null);
                                        await createPersonalAccount({
                                            ...dto,
                                            workspace_id: bundle.activeWorkspaceId || null,
                                        });
                                        await loadData(false);
                                    }}
                                    onUpdateAccount={async (id, dto) => {
                                        setEditAccountSeed(null);
                                        await updatePersonalAccount(id, dto);
                                        await loadData(false);
                                    }}
                                    onDeleteAccount={async (id) => {
                                        setEditAccountSeed(null);
                                        await deletePersonalAccount(id);
                                        await loadData(false);
                                    }}
                                    onReorderAccounts={async (orderedIds) => {
                                        await reorderPersonalAccounts(orderedIds);
                                        await loadData(false);
                                    }}
                                    onOpenAccountLedger={(acc) => setSelectedLedgerAccountId(acc.id)}
                                    onQuickExpenseForAccount={(accId) =>
                                        openQuickCreate('expense', undefined, accId)
                                    }
                                    onQuickIncomeForAccount={(accId) =>
                                        openQuickCreate('income', undefined, accId)
                                    }
                                    onOpenTransfer={handleOpenTransferFromMenu}
                                />
                            )
                        ) : section === 'reports' ? (
                            <ReportsView
                                movements={bundle.movements}
                                accounts={bundle.accounts}
                                categories={bundle.categories}
                                preferences={bundle.preferences}
                                onQuickAddMovement={() => openQuickCreate('expense')}
                                onOpenWorkspaceSwitcher={() => setWorkspaceModalVisible(true)}
                            />
                        ) : section === 'calendar' ? (
                            <CalendarView
                                movements={bundle.movements}
                                accounts={bundle.accounts}
                                categories={bundle.categories}
                                preferences={bundle.preferences}
                                onAddOnDate={(kind, dateIso) => openQuickCreate(kind, dateIso)}
                                onEditMovement={openEditMovement}
                            />
                        ) : section === 'more' ? (
                            <MoreSection
                                categories={bundle.categories}
                                contacts={bundle.contacts}
                                templates={bundle.templates}
                                recurrences={bundle.recurrences}
                                accounts={bundle.accounts}
                                movements={bundle.movements}
                                preferences={bundle.preferences}
                                onCreateCategory={async (dto) => {
                                    const created = await createPersonalCategory(dto);
                                    await loadData(false);
                                    return created;
                                }}
                                onUpdateCategory={async (id, dto) => {
                                    await updatePersonalCategory(id, dto);
                                    await loadData(false);
                                }}
                                onSeedSuggestedCategories={async () => {
                                    await createSuggestedStarterCategories();
                                    await loadData(false);
                                }}
                                onCreateContact={async (dto) => {
                                    await createPersonalContact(dto);
                                    await loadData(false);
                                }}
                                onUpdateContact={async (id, dto) => {
                                    await updatePersonalContact(id, dto);
                                    await loadData(false);
                                }}
                                onDeleteTemplate={async (id) => {
                                    await deletePersonalTemplate(id);
                                    await loadData(false);
                                }}
                                onUseTemplate={handleUseTemplate}
                                onUpdateRecurrence={async (id, dto) => {
                                    await updatePersonalRecurrence(id, dto);
                                    await loadData(false);
                                }}
                                onDeleteRecurrence={async (id) => {
                                    await deletePersonalRecurrence(id);
                                    await loadData(false);
                                }}
                                onSyncRecurrencesNow={async () => {
                                    const { generatedCount } = await syncDuePersonalRecurrences(
                                        bundle.recurrences,
                                        bundle.movements,
                                        getTodayIsoLocal(),
                                    );
                                    await loadData(false);
                                    return generatedCount;
                                }}
                            />
                        ) : (
                            <SettingsView
                                key={`${bundle.preferences.currency_code}-${bundle.preferences.date_format}-${bundle.preferences.first_day_of_week}-${bundle.preferences.show_inactive_accounts}`}
                                preferences={bundle.preferences}
                                onSavePreferences={async (dto) => {
                                    await upsertPersonalPreferences(dto);
                                    await loadData(false);
                                }}
                            />
                        )
                    ) : null}
                </View>
            </ScrollView>

            {bundle && modalVisible ? (
                <MovementFormModal
                    key={`${modalKind}-${editingMovement?.id || presetTemplate?.id || presetAccountId || 'new'}-${presetDateIso || 'today'}`}
                    visible={modalVisible}
                    kind={modalKind}
                    initialMovement={editingMovement}
                    presetDateIso={presetDateIso}
                    presetAccountId={presetAccountId}
                    presetTemplate={presetTemplate}
                    accounts={bundle.accounts}
                    movements={bundle.movements}
                    categories={bundle.categories}
                    contacts={bundle.contacts}
                    templates={bundle.templates}
                    currencyCode={bundle.preferences.currency_code}
                    onClose={() => setModalVisible(false)}
                    onSaveMovement={handleSaveMovement}
                    onQuickCreateCategory={async (dto) => {
                        const created = await createPersonalCategory(dto);
                        await loadData(false);
                        return created;
                    }}
                />
            ) : null}

            {bundle && transferModalState.visible ? (
                <AccountTransferModal
                    visible={transferModalState.visible}
                    mode={transferModalState.mode}
                    anchorAccountId={transferModalState.anchorAccountId}
                    editingTransfer={transferModalState.editingTransfer}
                    accounts={bundle.accounts}
                    movements={bundle.movements}
                    currencyCode={bundle.preferences.currency_code}
                    onClose={() =>
                        setTransferModalState((prev) => ({ ...prev, visible: false }))
                    }
                    onSaveTransfer={async (dto, editingGroupId) => {
                        if (editingGroupId) {
                            await updatePersonalTransfer(editingGroupId, dto);
                        } else {
                            await createPersonalTransfer({
                                ...dto,
                                workspace_id: bundle.activeWorkspaceId || null,
                            });
                        }
                        await loadData(false);
                    }}
                />
            ) : null}

            {bundle && workspaceModalVisible ? (
                <WorkspaceSwitcherModal
                    visible={workspaceModalVisible}
                    workspaces={bundle.workspaces}
                    activeWorkspaceId={bundle.activeWorkspaceId}
                    onClose={() => setWorkspaceModalVisible(false)}
                    onSelectWorkspace={async (workspaceId) => {
                        setSelectedLedgerAccountId(null);
                        await setActivePersonalWorkspace(workspaceId);
                        await loadData(true, workspaceId);
                    }}
                    onCreateWorkspace={async (dto, seedSampleIfSandbox) => {
                        const created = await createPersonalWorkspace(dto);
                        if (seedSampleIfSandbox && created.is_sandbox) {
                            await seedSandboxWorkspaceSampleData(created.id, bundle.categories);
                        }
                        await setActivePersonalWorkspace(created.id);
                        setSelectedLedgerAccountId(null);
                        await loadData(true, created.id);
                    }}
                    onUpdateWorkspace={async (id, dto) => {
                        await updatePersonalWorkspace(id, dto);
                        await loadData(false);
                    }}
                    onClearSandboxData={async (workspaceId) => {
                        setSelectedLedgerAccountId(null);
                        await clearSandboxWorkspaceData(workspaceId);
                        await loadData(false, workspaceId);
                    }}
                    onSeedSandboxData={async (workspaceId) => {
                        await seedSandboxWorkspaceSampleData(workspaceId, bundle.categories);
                        await loadData(false, workspaceId);
                    }}
                    onDeleteWorkspace={async (workspaceId) => {
                        const deletingActive = workspaceId === bundle.activeWorkspaceId;
                        await deletePersonalWorkspace(workspaceId);
                        setSelectedLedgerAccountId(null);
                        if (deletingActive) {
                            const fallbackDefault =
                                bundle.workspaces.find((w) => w.is_default)?.id || null;
                            await loadData(true, fallbackDefault);
                        } else {
                            await loadData(false);
                        }
                    }}
                />
            ) : null}
        </SafeAreaView>
    );
}

export function PersonalFinanceModule() {
    return (
        <PersonalFinanceViewportProvider>
            <PersonalFinanceModuleInner />
        </PersonalFinanceViewportProvider>
    );
}
