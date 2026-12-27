// ==============================================================================
// ATELIER DIGITAL — M14: MODAL RÁPIDO DE REGISTRO / EDICIÓN DE MOVIMIENTO
// Archivo: src/components/personalFinance/MovementFormModal.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    Modal,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalAccount,
    PersonalCategory,
    PersonalContact,
    PersonalCurrencyCode,
    PersonalMovement,
    PersonalMovementKind,
    PersonalRecurrenceFrequency,
    PersonalTemplate,
    SavePersonalCategoryDTO,
    SavePersonalMovementDTO,
    SavePersonalRecurrenceDTO,
} from '../../types/personalFinance';
import {
    addDaysToIso,
    computeAccountBalances,
    formatPersonalCurrency,
    getTodayIsoLocal,
} from '../../utils/personalFinanceEngine';
import { PersonalAmountField } from './PersonalAmountCalculatorModal';
import { PersonalAtelierIcon } from './PersonalAtelierIcon';
import { AccountDropdownField, PersonalIconPicker } from './PersonalFinancePickers';
import {
    CATEGORY_ICON_CATALOG,
    FREQUENCY_LABELS,
    PersonalDateField,
    pfStyles,
    usePersonalFinanceLayout,
} from './personalFinanceStyles';
import { AtelierAiCopilotBar } from '../ai/AtelierAiCopilotBar';
import { parsePersonalMovementWithAi } from '../../services/atelierAiCopilotService';
import { PersonalMovementAiProposal } from '../../utils/atelierAiCopilotHelpers';

interface MovementFormModalProps {
    visible: boolean;
    kind: PersonalMovementKind;
    initialMovement?: PersonalMovement | null;
    presetDateIso?: string;
    presetAccountId?: string | null;
    presetTemplate?: PersonalTemplate | null;
    accounts: PersonalAccount[];
    movements: PersonalMovement[];
    categories: PersonalCategory[];
    contacts: PersonalContact[];
    templates: PersonalTemplate[];
    currencyCode: PersonalCurrencyCode;
    onClose: () => void;
    onSaveMovement: (
        dto: SavePersonalMovementDTO,
        editingId?: string | null,
        extra?: {
            saveAsTemplateName?: string | null;
            recurrenceConfig?: Omit<SavePersonalRecurrenceDTO, 'kind' | 'amount' | 'account_id'> | null;
            newContactName?: string | null;
        },
    ) => Promise<void>;
    onQuickCreateCategory: (dto: SavePersonalCategoryDTO) => Promise<PersonalCategory>;
}

export function MovementFormModal({
    visible,
    kind,
    initialMovement,
    presetDateIso,
    presetAccountId,
    presetTemplate,
    accounts,
    movements,
    categories,
    contacts,
    templates,
    currencyCode,
    onClose,
    onSaveMovement,
    onQuickCreateCategory,
}: MovementFormModalProps) {
    const { isPhone, realWidth, simulatedWidth } = usePersonalFinanceLayout();
    const isExpense = kind === 'expense';
    const contactRole = isExpense ? 'beneficiary' : 'payer';
    const contactLabel = isExpense ? 'Beneficiario (opcional)' : 'Pagador (opcional)';

    const firstActiveAccountId = accounts.find((a) => a.is_active)?.id || '';
    const initialSource = initialMovement || presetTemplate || null;

    const [amountText, setAmountText] = useState(() =>
        initialSource ? String(initialSource.amount) : '',
    );
    const [movementDate, setMovementDate] = useState(() =>
        initialMovement ? initialMovement.movement_date : presetDateIso || getTodayIsoLocal(),
    );
    const [accountId, setAccountId] = useState<string>(() =>
        initialMovement
            ? initialMovement.account_id
            : presetAccountId || presetTemplate?.account_id || firstActiveAccountId,
    );
    const [categoryId, setCategoryId] = useState<string | null>(() =>
        initialSource ? initialSource.category_id : null,
    );
    const [selectedContactId, setSelectedContactId] = useState<string | null>(() =>
        initialSource ? initialSource.contact_id : null,
    );
    const [contactNameText, setContactNameText] = useState(() =>
        initialSource?.contact_name || '',
    );
    const [notes, setNotes] = useState(() => initialSource?.notes || '');
    const [templateId, setTemplateId] = useState<string | null>(() =>
        initialMovement ? initialMovement.template_id : presetTemplate?.id || null,
    );

    // Plantilla y repetición opcionales (al crear)
    const [saveTemplate, setSaveTemplate] = useState(false);
    const [templateName, setTemplateName] = useState('');
    const [enableRecurrence, setEnableRecurrence] = useState(false);
    const [recFrequency, setRecFrequency] = useState<PersonalRecurrenceFrequency>('monthly');
    const [recInterval, setRecInterval] = useState('1');
    const [recEndDate, setRecEndDate] = useState('');

    // Creación rápida de categoría sin salir del modal
    const [showNewCat, setShowNewCat] = useState(false);
    const [newCatName, setNewCatName] = useState('');
    const [newCatIcon, setNewCatIcon] = useState(isExpense ? 'grocery' : 'fees');

    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [aiBusy, setAiBusy] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [aiProposal, setAiProposal] = useState<PersonalMovementAiProposal | null>(null);

    const activeAccounts = useMemo(
        () => accounts.filter((a) => a.is_active || a.id === initialMovement?.account_id),
        [accounts, initialMovement?.account_id],
    );

    const accountBalancesMap = useMemo(() => {
        const { items } = computeAccountBalances(accounts, movements);
        const map = new Map<string, number>();
        for (const item of items) map.set(item.account.id, item.currentBalance);
        return map;
    }, [accounts, movements]);

    const filteredCategories = useMemo(
        () =>
            categories.filter(
                (c) => c.kind === kind && (c.is_active || c.id === initialMovement?.category_id),
            ),
        [categories, kind, initialMovement?.category_id],
    );

    const filteredContacts = useMemo(
        () => contacts.filter((c) => c.contact_role === contactRole && c.is_active),
        [contacts, contactRole],
    );

    const filteredTemplates = useMemo(
        () => templates.filter((t) => t.kind === kind && t.is_active),
        [templates, kind],
    );

    const applyTemplate = (tpl: PersonalTemplate) => {
        setTemplateId(tpl.id);
        setAmountText(String(tpl.amount));
        if (tpl.category_id) setCategoryId(tpl.category_id);
        if (tpl.account_id) setAccountId(tpl.account_id);
        setSelectedContactId(tpl.contact_id);
        setContactNameText(tpl.contact_name || '');
        setNotes(tpl.notes || '');
    };

    const handleAddQuickCategory = async () => {
        const clean = newCatName.trim();
        if (!clean) return;
        try {
            setErrorMsg(null);
            const created = await onQuickCreateCategory({
                kind,
                name: clean,
                icon: newCatIcon,
                color_hex: isExpense ? '#9E3B3B' : '#3D6346',
            });
            setCategoryId(created.id);
            setNewCatName('');
            setShowNewCat(false);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear la categoría.');
        }
    };

    const handleSubmit = async () => {
        const normalizedAmount = Number(amountText.replace(/,/g, '.').trim());
        if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
            setErrorMsg('Ingresa un valor numérico mayor que cero.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(movementDate.trim())) {
            setErrorMsg('Selecciona una fecha válida (YYYY-MM-DD).');
            return;
        }
        if (!accountId) {
            setErrorMsg('Selecciona una cuenta personal (crea una en la sección Cuenta si aún no tienes).');
            return;
        }
        if (saveTemplate && !templateName.trim()) {
            setErrorMsg('Escribe un nombre para la plantilla antes de guardar.');
            return;
        }
        if (enableRecurrence && recEndDate.trim() && recEndDate.trim() < movementDate.trim()) {
            setErrorMsg('La fecha final de la repetición no puede ser anterior a la fecha inicial.');
            return;
        }

        const cleanContactText = contactNameText.trim();
        const matchedContact = cleanContactText
            ? filteredContacts.find(
                  (c) => c.name.toLowerCase() === cleanContactText.toLowerCase(),
              )
            : undefined;

        const dto: SavePersonalMovementDTO = {
            kind,
            amount: normalizedAmount,
            movement_date: movementDate.trim(),
            account_id: accountId,
            category_id: categoryId,
            contact_id: selectedContactId || matchedContact?.id || null,
            contact_name: cleanContactText || matchedContact?.name || null,
            notes: notes.trim() || null,
            template_id: templateId,
        };

        const intervalNum = Math.max(1, parseInt(recInterval, 10) || 1);
        const recurrenceTitle =
            (notes.trim() ||
                filteredCategories.find((c) => c.id === categoryId)?.name ||
                (isExpense ? 'Gasto recurrente' : 'Ingreso recurrente')).slice(0, 75);

        try {
            setSaving(true);
            setErrorMsg(null);
            await onSaveMovement(dto, initialMovement?.id || null, {
                saveAsTemplateName: !initialMovement && saveTemplate ? templateName.trim() : null,
                newContactName:
                    cleanContactText && !selectedContactId && !matchedContact
                        ? cleanContactText
                        : null,
                recurrenceConfig:
                    !initialMovement && enableRecurrence
                        ? {
                              title: recurrenceTitle,
                              category_id: categoryId,
                              contact_id: dto.contact_id,
                              contact_name: dto.contact_name,
                              notes: dto.notes,
                              frequency: recFrequency,
                              interval_count: intervalNum,
                              start_date: movementDate.trim(),
                              end_date: recEndDate.trim() || null,
                          }
                        : null,
            });
            onClose();
        } catch (err: unknown) {
            setErrorMsg(
                err instanceof Error ? err.message : 'No se pudo guardar el movimiento.',
            );
        } finally {
            setSaving(false);
        }
    };

    const todayIso = getTodayIsoLocal();
    const yesterdayIso = addDaysToIso(todayIso, -1);

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View
                style={[
                    pfStyles.modalBackdrop,
                    isPhone && { justifyContent: 'flex-end', padding: 0 },
                ]}
            >
                <View
                    style={[
                        pfStyles.modalCard,
                        isPhone && {
                            maxWidth: '100%',
                            maxHeight: '95%',
                            borderBottomLeftRadius: 0,
                            borderBottomRightRadius: 0,
                            borderTopLeftRadius: 20,
                            borderTopRightRadius: 20,
                        },
                        simulatedWidth
                            ? {
                                  maxWidth: Math.min(simulatedWidth, Math.max(320, realWidth - 20)),
                                  alignSelf: 'center',
                              }
                            : undefined,
                    ]}
                >
                    <View style={pfStyles.modalHeader}>
                        <View>
                            <Text style={pfStyles.modalTitle}>
                                {initialMovement
                                    ? isExpense
                                        ? 'Editar Gasto Personal'
                                        : 'Editar Ingreso Personal'
                                    : isExpense
                                      ? 'Registrar Nuevo Gasto'
                                      : 'Registrar Nuevo Ingreso'}
                            </Text>
                            <Text style={pfStyles.modalSubtitle}>
                                Registro rápido · 100% privado de Katherine Carroll
                            </Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={pfStyles.modalCloseBtn}>
                            <Text style={pfStyles.modalCloseText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={pfStyles.modalBody}>
                        {errorMsg ? (
                            <View style={pfStyles.errorBanner}>
                                <Text style={pfStyles.errorBannerText}>{errorMsg}</Text>
                            </View>
                        ) : null}

                        {/* Copiloto IA M14 (Voz / Texto / Foto de recibo -> precarga en 1 toque) */}
                        {!initialMovement ? (
                            <AtelierAiCopilotBar
                                eyebrow="M14 · REGISTRO RÁPIDO PRIVADO"
                                title={
                                    isExpense
                                        ? 'Dicta tu gasto o toma foto del recibo'
                                        : 'Dicta tu ingreso o sube comprobante'
                                }
                                placeholder={
                                    isExpense
                                        ? 'Ej: "Gasté 85 mil en supermercado con Nequi ayer"'
                                        : 'Ej: "Me pagaron 450 mil por asesoría en Bancolombia"'
                                }
                                actionLabel="Leer y prellenar"
                                allowImage
                                imageButtonLabel="📷 Recibo / Comprobante"
                                busy={aiBusy}
                                errorText={aiError}
                                onSubmit={async ({ text, image }) => {
                                    setAiBusy(true);
                                    setAiError(null);
                                    const res = await parsePersonalMovementWithAi({
                                        kind,
                                        text,
                                        imageBase64: image?.base64,
                                        imageMimeType: image?.mimeType,
                                        todayIso,
                                        currencyCode,
                                        accounts: activeAccounts.map((a) => ({ id: a.id, name: a.name })),
                                        categories: categories
                                            .filter((c) => c.kind === kind && c.is_active)
                                            .map((c) => ({ id: c.id, name: c.name })),
                                    });
                                    setAiBusy(false);
                                    if (!res.ok || !res.data) {
                                        setAiError(res.error || 'No fue posible extraer los datos.');
                                        return;
                                    }
                                    setAiProposal(res.data);
                                }}
                            >
                                {aiProposal ? (
                                    <View
                                        style={{
                                            backgroundColor: '#241F1A',
                                            borderWidth: 1,
                                            borderColor: 'rgba(223, 189, 131, 0.45)',
                                            borderRadius: 8,
                                            padding: 10,
                                            gap: 6,
                                        }}
                                    >
                                        <Text style={{ color: '#DFBD83', fontSize: 11.5, fontWeight: '800' }}>
                                            {aiProposal.amount !== null
                                                ? formatPersonalCurrency(aiProposal.amount, currencyCode)
                                                : 'Monto por confirmar'}{' '}
                                            · {aiProposal.movement_date}
                                        </Text>
                                        <Text style={{ color: '#FAF6EE', fontSize: 12 }}>
                                            {[
                                                aiProposal.contact_name,
                                                aiProposal.notes,
                                            ]
                                                .filter(Boolean)
                                                .join(' — ') || 'Sin nota adicional'}
                                        </Text>
                                        {aiProposal.confidence_note ? (
                                            <Text style={{ color: '#CBBBA2', fontSize: 11 }}>
                                                {aiProposal.confidence_note}
                                            </Text>
                                        ) : null}
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                                            <TouchableOpacity
                                                style={{
                                                    backgroundColor: '#DFBD83',
                                                    borderRadius: 6,
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 6,
                                                }}
                                                onPress={() => {
                                                    if (aiProposal.amount !== null) {
                                                        setAmountText(String(aiProposal.amount));
                                                    }
                                                    if (aiProposal.movement_date) {
                                                        setMovementDate(aiProposal.movement_date);
                                                    }
                                                    if (aiProposal.account_id) {
                                                        setAccountId(aiProposal.account_id);
                                                    }
                                                    if (aiProposal.category_id) {
                                                        setCategoryId(aiProposal.category_id);
                                                    }
                                                    if (aiProposal.contact_name) {
                                                        setContactNameText(aiProposal.contact_name);
                                                        setSelectedContactId(null);
                                                    }
                                                    if (aiProposal.notes) {
                                                        setNotes(aiProposal.notes);
                                                    }
                                                    setAiProposal(null);
                                                }}
                                            >
                                                <Text style={{ color: '#171411', fontSize: 11.5, fontWeight: '800' }}>
                                                    ✓ Aplicar al registro
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                                                onPress={() => setAiProposal(null)}
                                            >
                                                <Text style={{ color: '#D8B4B4', fontSize: 11.5, fontWeight: '700' }}>
                                                    Descartar
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ) : null}
                            </AtelierAiCopilotBar>
                        ) : null}

                        {/* Selector de plantilla rápida */}
                        {!initialMovement && filteredTemplates.length > 0 ? (
                            <View style={pfStyles.cardSubtle}>
                                <Text style={pfStyles.inputLabel}>Usar Plantilla Guardada (1 clic)</Text>
                                <View style={pfStyles.rowWrap}>
                                    {filteredTemplates.map((tpl) => (
                                        <TouchableOpacity
                                            key={tpl.id}
                                            style={[
                                                pfStyles.chip,
                                                templateId === tpl.id && pfStyles.chipGoldActive,
                                            ]}
                                            onPress={() => applyTemplate(tpl)}
                                        >
                                            <Text
                                                style={[
                                                    pfStyles.chipText,
                                                    templateId === tpl.id && pfStyles.chipTextActive,
                                                ]}
                                            >
                                                {tpl.template_name} ·{' '}
                                                {formatPersonalCurrency(tpl.amount, currencyCode)}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>
                        ) : null}

                        {/* Valor + Fecha */}
                        <View
                            style={[
                                pfStyles.rowWrap,
                                isPhone && { flexDirection: 'column', alignItems: 'stretch' },
                            ]}
                        >
                            <View
                                style={[
                                    pfStyles.fieldBlock,
                                    isPhone ? { width: '100%' } : { minWidth: 180 },
                                ]}
                            >
                                <PersonalAmountField
                                    label={`Valor (${currencyCode}) *`}
                                    value={amountText}
                                    onChangeText={setAmountText}
                                    currencyCode={currencyCode}
                                    large
                                />
                            </View>

                            <View
                                style={[
                                    pfStyles.fieldBlock,
                                    isPhone ? { width: '100%' } : { minWidth: 190 },
                                ]}
                            >
                                <PersonalDateField
                                    label="Fecha *"
                                    value={movementDate}
                                    onChange={setMovementDate}
                                />
                                <View style={pfStyles.rowWrap}>
                                    <TouchableOpacity
                                        style={[
                                            pfStyles.chip,
                                            movementDate === todayIso && pfStyles.chipActive,
                                        ]}
                                        onPress={() => setMovementDate(todayIso)}
                                    >
                                        <Text
                                            style={[
                                                pfStyles.chipText,
                                                movementDate === todayIso && pfStyles.chipTextActive,
                                            ]}
                                        >
                                            Hoy
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            pfStyles.chip,
                                            movementDate === yesterdayIso && pfStyles.chipActive,
                                        ]}
                                        onPress={() => setMovementDate(yesterdayIso)}
                                    >
                                        <Text
                                            style={[
                                                pfStyles.chipText,
                                                movementDate === yesterdayIso &&
                                                    pfStyles.chipTextActive,
                                            ]}
                                        >
                                            Ayer
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>

                        {/* Cuenta o Bolsillo asociado (Lista de valores desplegable) */}
                        <View style={pfStyles.fieldBlock}>
                            {activeAccounts.length === 0 ? (
                                <View style={pfStyles.infoBanner}>
                                    <Text style={pfStyles.infoBannerText}>
                                        Aún no tienes cuentas personales activas. Crea primero una en
                                        la sección Cuenta (ej. Efectivo, Bancolombia, Nequi).
                                    </Text>
                                </View>
                            ) : (
                                <AccountDropdownField
                                    label={
                                        isExpense
                                            ? 'Cuenta o Bolsillo desde el que se paga *'
                                            : 'Cuenta o Bolsillo donde ingresa el dinero *'
                                    }
                                    accounts={activeAccounts}
                                    balancesMap={accountBalancesMap}
                                    selectedAccountId={accountId}
                                    currencyCode={currencyCode}
                                    onSelect={setAccountId}
                                />
                            )}
                        </View>

                        {/* Categoría */}
                        <View style={pfStyles.fieldBlock}>
                            <View style={pfStyles.sectionHeaderRow}>
                                <Text style={pfStyles.inputLabel}>Categoría</Text>
                                <TouchableOpacity onPress={() => setShowNewCat((prev) => !prev)}>
                                    <Text
                                        style={{
                                            fontSize: 12,
                                            fontWeight: '700',
                                            color: colors.champagneGold,
                                        }}
                                    >
                                        {showNewCat ? 'Cancelar' : '+ Nueva categoría'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {showNewCat ? (
                                <View style={pfStyles.cardSubtle}>
                                    <View style={pfStyles.rowWrap}>
                                        <TextInput
                                            style={[pfStyles.input, { flex: 1, minWidth: 160 }]}
                                            value={newCatName}
                                            onChangeText={setNewCatName}
                                            placeholder="Nombre de categoría"
                                            placeholderTextColor={colors.textMuted}
                                        />
                                        <TouchableOpacity
                                            style={pfStyles.goldBtn}
                                            onPress={handleAddQuickCategory}
                                        >
                                            <Text style={pfStyles.goldBtnText}>Crear</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <PersonalIconPicker
                                        label="Icono de categoría"
                                        options={CATEGORY_ICON_CATALOG.slice(0, 12)}
                                        selectedIcon={newCatIcon}
                                        onSelect={setNewCatIcon}
                                    />
                                </View>
                            ) : null}

                            <View style={pfStyles.rowWrap}>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.chip,
                                        categoryId === null && pfStyles.chipActive,
                                    ]}
                                    onPress={() => setCategoryId(null)}
                                >
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            categoryId === null && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        Sin categoría
                                    </Text>
                                </TouchableOpacity>
                                {filteredCategories.map((cat) => {
                                    const selected = categoryId === cat.id;
                                    return (
                                        <TouchableOpacity
                                            key={cat.id}
                                            style={[
                                                pfStyles.chip,
                                                selected && pfStyles.chipActive,
                                                { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                            ]}
                                            onPress={() => setCategoryId(cat.id)}
                                        >
                                            <PersonalAtelierIcon
                                                icon={cat.icon}
                                                color={selected ? colors.ivoryWarm : cat.color_hex || colors.bronze}
                                                size={14}
                                            />
                                            <Text
                                                style={[
                                                    pfStyles.chipText,
                                                    selected && pfStyles.chipTextActive,
                                                ]}
                                            >
                                                {cat.name}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        {/* Beneficiario o Pagador opcional */}
                        <View style={pfStyles.fieldBlock}>
                            <Text style={pfStyles.inputLabel}>{contactLabel}</Text>
                            {filteredContacts.length > 0 ? (
                                <View style={pfStyles.rowWrap}>
                                    {filteredContacts.map((c) => {
                                        const selected = selectedContactId === c.id;
                                        return (
                                            <TouchableOpacity
                                                key={c.id}
                                                style={[
                                                    pfStyles.chip,
                                                    selected && pfStyles.chipActive,
                                                ]}
                                                onPress={() => {
                                                    if (selected) {
                                                        setSelectedContactId(null);
                                                        setContactNameText('');
                                                    } else {
                                                        setSelectedContactId(c.id);
                                                        setContactNameText(c.name);
                                                    }
                                                }}
                                            >
                                                <Text
                                                    style={[
                                                        pfStyles.chipText,
                                                        selected && pfStyles.chipTextActive,
                                                    ]}
                                                >
                                                    {c.name}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            ) : null}
                            <TextInput
                                style={pfStyles.input}
                                value={contactNameText}
                                onChangeText={(val) => {
                                    setContactNameText(val);
                                    setSelectedContactId(null);
                                }}
                                placeholder={
                                    isExpense
                                        ? 'Selecciona arriba o escribe un nuevo beneficiario...'
                                        : 'Selecciona arriba o escribe un nuevo pagador...'
                                }
                                placeholderTextColor={colors.textMuted}
                            />
                        </View>

                        {/* Notas opcionales */}
                        <View style={pfStyles.fieldBlock}>
                            <Text style={pfStyles.inputLabel}>Notas (opcional)</Text>
                            <TextInput
                                style={[pfStyles.input, { minHeight: 62, textAlignVertical: 'top' }]}
                                multiline
                                value={notes}
                                onChangeText={setNotes}
                                placeholder="Detalle breve del movimiento..."
                                placeholderTextColor={colors.textMuted}
                            />
                        </View>

                        {/* Opciones de Plantilla y Repetición */}
                        {!initialMovement ? (
                            <View style={pfStyles.cardSubtle}>
                                <View style={pfStyles.rowWrap}>
                                    <TouchableOpacity
                                        style={[
                                            pfStyles.chip,
                                            saveTemplate && pfStyles.chipGoldActive,
                                        ]}
                                        onPress={() => setSaveTemplate((p) => !p)}
                                    >
                                        <Text
                                            style={[
                                                pfStyles.chipText,
                                                saveTemplate && pfStyles.chipTextActive,
                                            ]}
                                        >
                                            {saveTemplate ? '✓ Guardar como plantilla' : '⚡ Guardar como plantilla'}
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            pfStyles.chip,
                                            enableRecurrence && pfStyles.chipActive,
                                        ]}
                                        onPress={() => setEnableRecurrence((p) => !p)}
                                    >
                                        <Text
                                            style={[
                                                pfStyles.chipText,
                                                enableRecurrence && pfStyles.chipTextActive,
                                            ]}
                                        >
                                            {enableRecurrence
                                                ? '✓ Configurar repetición'
                                                : '↻ Configurar repetición'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                {saveTemplate ? (
                                    <View style={pfStyles.fieldBlock}>
                                        <Text style={pfStyles.inputLabel}>Nombre de la plantilla *</Text>
                                        <TextInput
                                            style={pfStyles.input}
                                            value={templateName}
                                            onChangeText={setTemplateName}
                                            placeholder="Ej: Mercado semanal, Arriendo apartamento"
                                            placeholderTextColor={colors.textMuted}
                                        />
                                    </View>
                                ) : null}

                                {enableRecurrence ? (
                                    <View style={{ gap: 10 }}>
                                        <Text style={pfStyles.inputLabel}>Frecuencia de repetición</Text>
                                        <View style={pfStyles.rowWrap}>
                                            {(Object.keys(FREQUENCY_LABELS) as PersonalRecurrenceFrequency[]).map(
                                                (freq) => (
                                                    <TouchableOpacity
                                                        key={freq}
                                                        style={[
                                                            pfStyles.chip,
                                                            recFrequency === freq &&
                                                                pfStyles.chipActive,
                                                        ]}
                                                        onPress={() => setRecFrequency(freq)}
                                                    >
                                                        <Text
                                                            style={[
                                                                pfStyles.chipText,
                                                                recFrequency === freq &&
                                                                    pfStyles.chipTextActive,
                                                            ]}
                                                        >
                                                            {FREQUENCY_LABELS[freq]}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ),
                                            )}
                                        </View>
                                        <View style={pfStyles.rowWrap}>
                                            <View style={[pfStyles.fieldBlock, { minWidth: 110 }]}>
                                                <Text style={pfStyles.inputLabel}>Cada (intervalo)</Text>
                                                <TextInput
                                                    style={pfStyles.input}
                                                    value={recInterval}
                                                    onChangeText={setRecInterval}
                                                    keyboardType="numeric"
                                                    placeholder="1"
                                                />
                                            </View>
                                            <View style={[pfStyles.fieldBlock, { minWidth: 180 }]}>
                                                <PersonalDateField
                                                    label="Fecha fin (opcional)"
                                                    value={recEndDate}
                                                    onChange={setRecEndDate}
                                                />
                                            </View>
                                        </View>
                                    </View>
                                ) : null}
                            </View>
                        ) : null}
                    </ScrollView>

                    <View style={pfStyles.modalFooter}>
                        <TouchableOpacity
                            style={[pfStyles.secondaryBtn, isPhone && { flex: 1, minHeight: 44 }]}
                            onPress={onClose}
                        >
                            <Text style={pfStyles.secondaryBtnText}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[
                                isExpense ? pfStyles.quickExpenseBtn : pfStyles.quickIncomeBtn,
                                {
                                    minHeight: 44,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                },
                                isPhone && { flex: 1.4 },
                            ]}
                            disabled={saving || activeAccounts.length === 0}
                            onPress={handleSubmit}
                        >
                            <Text
                                style={
                                    isExpense
                                        ? pfStyles.quickExpenseBtnText
                                        : pfStyles.quickIncomeBtnText
                                }
                            >
                                {saving
                                    ? 'Guardando...'
                                    : initialMovement
                                      ? 'Guardar Cambios'
                                      : isExpense
                                        ? 'Guardar Gasto'
                                        : 'Guardar Ingreso'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}
