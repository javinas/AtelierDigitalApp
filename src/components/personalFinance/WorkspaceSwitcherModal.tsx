// ==============================================================================
// ATELIER DIGITAL — M14 3.0: GESTOR DE ESPACIOS / PRESUPUESTOS Y MODO PRUEBAS
// Archivo: src/components/personalFinance/WorkspaceSwitcherModal.tsx
// ==============================================================================
// Permite a Katherine decidir en qué presupuesto o libro trabajar, crear
// libros independientes (ej. Presupuesto 2027, Viaje, Pruebas) y cargar o
// borrar por completo datos de prueba sin afectar las finanzas reales.
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import {
    PersonalWorkspace,
    SavePersonalWorkspaceDTO,
} from '../../types/personalFinance';
import { PersonalAtelierIcon, PersonalIconBadge } from './PersonalAtelierIcon';
import { PersonalColorPicker } from './PersonalFinancePickers';
import { pfStyles, usePersonalFinanceLayout } from './personalFinanceStyles';

interface WorkspaceSwitcherModalProps {
    visible: boolean;
    workspaces: PersonalWorkspace[];
    activeWorkspaceId: string | null;
    onClose: () => void;
    onSelectWorkspace: (workspaceId: string) => Promise<void>;
    onCreateWorkspace: (dto: SavePersonalWorkspaceDTO, seedSampleIfSandbox?: boolean) => Promise<void>;
    onUpdateWorkspace: (id: string, dto: Partial<SavePersonalWorkspaceDTO>) => Promise<void>;
    onClearSandboxData: (workspaceId: string) => Promise<void>;
    onSeedSandboxData: (workspaceId: string) => Promise<void>;
    onDeleteWorkspace: (workspaceId: string) => Promise<void>;
}

const WORKSPACE_PRESETS: { label: string; isSandbox: boolean; color: string; desc: string }[] = [
    {
        label: 'Espacio de Pruebas',
        isSandbox: true,
        color: '#D49B4B',
        desc: 'Entorno seguro para ensayar movimientos, traslados y gráficas sin tocar datos reales.',
    },
    {
        label: 'Presupuesto 2027',
        isSandbox: false,
        color: '#2F528F',
        desc: 'Planificación anual independiente.',
    },
    {
        label: 'Viaje Especial',
        isSandbox: false,
        color: '#2E7D6B',
        desc: 'Control separado de gastos y ahorros del viaje.',
    },
    {
        label: 'Proyecto Hogar',
        isSandbox: false,
        color: '#8A6A4A',
        desc: 'Presupuesto independiente para remodelación o compras.',
    },
];

function WorkspaceModalBody({
    workspaces,
    activeWorkspaceId,
    onClose,
    onSelectWorkspace,
    onCreateWorkspace,
    onClearSandboxData,
    onSeedSandboxData,
    onDeleteWorkspace,
}: Omit<WorkspaceSwitcherModalProps, 'visible'>) {
    const { isPhone, realWidth, simulatedWidth } = usePersonalFinanceLayout();
    const [showCreator, setShowCreator] = useState(false);
    const [newName, setNewName] = useState('');
    const [newDesc, setNewDesc] = useState('');
    const [newColor, setNewColor] = useState('#D49B4B');
    const [isSandbox, setIsSandbox] = useState(true);
    const [seedOnCreate, setSeedOnCreate] = useState(true);

    const [busyAction, setBusyAction] = useState(false);
    const [confirmAction, setConfirmAction] = useState<{
        workspaceId: string;
        action: 'clear' | 'delete';
    } | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);

    const handleCreate = async () => {
        const clean = newName.trim();
        if (!clean) {
            setErrorMsg('Escribe un nombre para tu presupuesto o espacio de trabajo.');
            return;
        }
        try {
            setBusyAction(true);
            setErrorMsg(null);
            await onCreateWorkspace(
                {
                    name: clean,
                    description: newDesc.trim() || null,
                    icon: isSandbox ? 'sandbox' : 'workspace',
                    color_hex: newColor,
                    is_sandbox: isSandbox,
                },
                isSandbox && seedOnCreate,
            );
            setShowCreator(false);
            setNewName('');
            setNewDesc('');
            onClose();
        } catch (err: unknown) {
            setErrorMsg(
                err instanceof Error ? err.message : 'No se pudo crear el espacio de trabajo.',
            );
        } finally {
            setBusyAction(false);
        }
    };

    const runAction = async (fn: () => Promise<void>, successNote?: string, closeAfter?: boolean) => {
        try {
            setBusyAction(true);
            setErrorMsg(null);
            await fn();
            setConfirmAction(null);
            if (successNote) setStatusMsg(successNote);
            if (closeAfter) onClose();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Error ejecutando la acción.');
        } finally {
            setBusyAction(false);
        }
    };

    return (
        <View
            style={[
                pfStyles.modalBackdrop,
                isPhone && { justifyContent: 'flex-end', padding: 0 },
            ]}
        >
            <View
                style={[
                    pfStyles.modalCard,
                    { maxWidth: 640 },
                    isPhone && {
                        maxWidth: '100%',
                        maxHeight: '94%',
                        borderBottomLeftRadius: 0,
                        borderBottomRightRadius: 0,
                        borderTopLeftRadius: 22,
                        borderTopRightRadius: 22,
                    },
                    simulatedWidth
                        ? {
                              maxWidth: Math.min(640, simulatedWidth, Math.max(320, realWidth - 20)),
                              alignSelf: 'center',
                          }
                        : undefined,
                ]}
            >
                <View style={pfStyles.modalHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <PersonalIconBadge
                            icon="workspace"
                            color={colors.champagneGold}
                            size={38}
                            iconSize={20}
                            radius={11}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={pfStyles.modalTitle}>
                                Espacios de Trabajo &amp; Modo Pruebas
                            </Text>
                            <Text style={pfStyles.modalSubtitle}>
                                Elige en qué presupuesto trabajar o crea un entorno de pruebas
                                independiente y borrable.
                            </Text>
                        </View>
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
                    {statusMsg ? (
                        <View style={pfStyles.successBanner}>
                            <Text style={pfStyles.successBannerText}>{statusMsg}</Text>
                        </View>
                    ) : null}

                    {/* Botón abrir creador */}
                    <View style={pfStyles.sectionHeaderRow}>
                        <Text style={pfStyles.inputLabel}>
                            Tus Presupuestos / Espacios ({workspaces.length})
                        </Text>
                        <TouchableOpacity
                            style={pfStyles.goldBtn}
                            disabled={busyAction}
                            onPress={() => {
                                setShowCreator((prev) => !prev);
                                setErrorMsg(null);
                            }}
                        >
                            <Text style={pfStyles.goldBtnText}>
                                {showCreator ? 'Cancelar creación' : '+ Nuevo Presupuesto / Pruebas'}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* Creador de nuevo espacio */}
                    {showCreator ? (
                        <View style={[pfStyles.cardSubtle, { gap: 12 }]}>
                            <Text style={pfStyles.sectionTitle}>
                                Crear Nuevo Espacio de Trabajo
                            </Text>

                            <View style={pfStyles.fieldBlock}>
                                <Text style={pfStyles.inputLabel}>Sugerencias rápidas (1 clic)</Text>
                                <View style={pfStyles.rowWrap}>
                                    {WORKSPACE_PRESETS.map((p) => (
                                        <TouchableOpacity
                                            key={p.label}
                                            style={[
                                                pfStyles.chip,
                                                newName === p.label && pfStyles.chipGoldActive,
                                            ]}
                                            onPress={() => {
                                                setNewName(p.label);
                                                setNewDesc(p.desc);
                                                setNewColor(p.color);
                                                setIsSandbox(p.isSandbox);
                                            }}
                                        >
                                            <Text
                                                style={[
                                                    pfStyles.chipText,
                                                    newName === p.label && pfStyles.chipTextActive,
                                                ]}
                                            >
                                                {p.isSandbox ? 'Modo Pruebas · ' : ''}
                                                {p.label}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            <View style={pfStyles.fieldBlock}>
                                <Text style={pfStyles.inputLabel}>Nombre del presupuesto *</Text>
                                <TextInput
                                    style={pfStyles.input}
                                    value={newName}
                                    onChangeText={setNewName}
                                    placeholder="Ej: Pruebas Marzo, Presupuesto 2027, Viaje..."
                                    placeholderTextColor={colors.textMuted}
                                />
                            </View>

                            <View style={pfStyles.fieldBlock}>
                                <Text style={pfStyles.inputLabel}>Descripción (opcional)</Text>
                                <TextInput
                                    style={pfStyles.input}
                                    value={newDesc}
                                    onChangeText={setNewDesc}
                                    placeholder="Para qué usarás este presupuesto..."
                                    placeholderTextColor={colors.textMuted}
                                />
                            </View>

                            {/* Tipo de espacio: Pruebas vs Real */}
                            <View style={pfStyles.rowWrap}>
                                <TouchableOpacity
                                    style={[
                                        pfStyles.chip,
                                        isSandbox && pfStyles.chipGoldActive,
                                        { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                    ]}
                                    onPress={() => setIsSandbox(true)}
                                >
                                    <PersonalAtelierIcon
                                        icon="sandbox"
                                        color={isSandbox ? colors.atelierBlack : '#B57A3D'}
                                        size={15}
                                    />
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            isSandbox && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        Espacio de Pruebas (vaciable / borrable)
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        pfStyles.chip,
                                        !isSandbox && pfStyles.chipActive,
                                        { flexDirection: 'row', alignItems: 'center', gap: 6 },
                                    ]}
                                    onPress={() => setIsSandbox(false)}
                                >
                                    <PersonalAtelierIcon
                                        icon="workspace"
                                        color={!isSandbox ? colors.ivoryWarm : colors.champagneGold}
                                        size={15}
                                    />
                                    <Text
                                        style={[
                                            pfStyles.chipText,
                                            !isSandbox && pfStyles.chipTextActive,
                                        ]}
                                    >
                                        Presupuesto de Trabajo Normal
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {isSandbox ? (
                                <TouchableOpacity
                                    activeOpacity={0.8}
                                    onPress={() => setSeedOnCreate((prev) => !prev)}
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 10,
                                        padding: 10,
                                        borderRadius: 10,
                                        backgroundColor: '#FAF2E4',
                                        borderWidth: 1,
                                        borderColor: colors.champagneGold,
                                    }}
                                >
                                    <View
                                        style={{
                                            width: 22,
                                            height: 22,
                                            borderRadius: 6,
                                            borderWidth: 2,
                                            borderColor: colors.champagneGold,
                                            backgroundColor: seedOnCreate
                                                ? colors.champagneGold
                                                : colors.surface,
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        }}
                                    >
                                        {seedOnCreate ? (
                                            <PersonalAtelierIcon
                                                icon="check"
                                                color={colors.atelierBlack}
                                                size={14}
                                            />
                                        ) : null}
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text
                                            style={{
                                                fontSize: 12.5,
                                                fontWeight: '700',
                                                color: colors.atelierBlack,
                                            }}
                                        >
                                            Cargar datos de ensayo al crear (recomendado para probar gráficas)
                                        </Text>
                                        <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                                            Incluye cuentas, bolsillo, traslado y 3 meses de movimientos
                                            borrables en 1 clic.
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ) : null}

                            <PersonalColorPicker
                                label="Color identificador del espacio"
                                selectedColor={newColor}
                                onSelect={setNewColor}
                            />

                            <TouchableOpacity
                                style={[pfStyles.primaryBtn, { minHeight: 44 }]}
                                disabled={busyAction}
                                onPress={handleCreate}
                            >
                                <Text style={pfStyles.primaryBtnText}>
                                    {busyAction
                                        ? 'Creando espacio...'
                                        : 'Crear y Abrir este Espacio'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {/* Lista de espacios existentes */}
                    <View style={{ gap: 10 }}>
                        {workspaces.map((ws) => {
                            const isActive = ws.id === activeWorkspaceId;
                            const confirmingClear =
                                confirmAction?.workspaceId === ws.id &&
                                confirmAction.action === 'clear';
                            const confirmingDelete =
                                confirmAction?.workspaceId === ws.id &&
                                confirmAction.action === 'delete';

                            return (
                                <View
                                    key={ws.id}
                                    style={{
                                        borderRadius: 14,
                                        padding: 14,
                                        backgroundColor: isActive ? '#FAF2E4' : colors.surface,
                                        borderWidth: isActive ? 2 : 1,
                                        borderColor: isActive
                                            ? colors.champagneGold
                                            : colors.border,
                                        gap: 10,
                                    }}
                                >
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 10,
                                        }}
                                    >
                                        <View
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: 10,
                                                flex: 1,
                                                minWidth: 0,
                                            }}
                                        >
                                            <PersonalIconBadge
                                                icon={ws.is_sandbox ? 'sandbox' : ws.icon || 'workspace'}
                                                color={ws.color_hex || colors.champagneGold}
                                                size={40}
                                                iconSize={20}
                                                radius={12}
                                            />
                                            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                                <View
                                                    style={{
                                                        flexDirection: 'row',
                                                        alignItems: 'center',
                                                        flexWrap: 'wrap',
                                                        gap: 6,
                                                    }}
                                                >
                                                    <Text
                                                        style={{
                                                            fontSize: 15,
                                                            fontWeight: '700',
                                                            color: colors.atelierBlack,
                                                        }}
                                                    >
                                                        {ws.name}
                                                    </Text>
                                                    {ws.is_default ? (
                                                        <View
                                                            style={{
                                                                paddingHorizontal: 8,
                                                                paddingVertical: 2,
                                                                borderRadius: 999,
                                                                backgroundColor: colors.atelierBlack,
                                                            }}
                                                        >
                                                            <Text
                                                                style={{
                                                                    fontSize: 10,
                                                                    fontWeight: '700',
                                                                    color: colors.champagneGold,
                                                                }}
                                                            >
                                                                PRINCIPAL REAL
                                                            </Text>
                                                        </View>
                                                    ) : null}
                                                    {ws.is_sandbox ? (
                                                        <View
                                                            style={{
                                                                paddingHorizontal: 8,
                                                                paddingVertical: 2,
                                                                borderRadius: 999,
                                                                backgroundColor: '#FDF0D5',
                                                                borderWidth: 1,
                                                                borderColor: '#D49B4B',
                                                            }}
                                                        >
                                                            <Text
                                                                style={{
                                                                    fontSize: 10,
                                                                    fontWeight: '700',
                                                                    color: '#8B5A12',
                                                                }}
                                                            >
                                                                MODO PRUEBAS
                                                            </Text>
                                                        </View>
                                                    ) : null}
                                                </View>
                                                <Text
                                                    style={{
                                                        fontSize: 12,
                                                        color: colors.textSecondary,
                                                    }}
                                                    numberOfLines={2}
                                                >
                                                    {ws.description ||
                                                        (ws.is_sandbox
                                                            ? 'Espacio de simulación independiente y borrable.'
                                                            : 'Libro de presupuesto independiente.')}
                                                </Text>
                                            </View>
                                        </View>

                                        {isActive ? (
                                            <View
                                                style={{
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 6,
                                                    borderRadius: 999,
                                                    backgroundColor: '#EAF5EE',
                                                    borderWidth: 1,
                                                    borderColor: colors.success,
                                                }}
                                            >
                                                <Text
                                                    style={{
                                                        fontSize: 11,
                                                        fontWeight: '700',
                                                        color: colors.success,
                                                    }}
                                                >
                                                    Activo
                                                </Text>
                                            </View>
                                        ) : (
                                            <TouchableOpacity
                                                style={pfStyles.primaryBtn}
                                                disabled={busyAction}
                                                onPress={() =>
                                                    void runAction(
                                                        () => onSelectWorkspace(ws.id),
                                                        undefined,
                                                        true,
                                                    )
                                                }
                                            >
                                                <Text style={pfStyles.primaryBtnText}>
                                                    Trabajar aquí
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>

                                    {/* Acciones específicas para espacios sandbox o no-default */}
                                    {!ws.is_default ? (
                                        <View style={[pfStyles.rowWrap, { paddingTop: 4 }]}>
                                            {ws.is_sandbox ? (
                                                <>
                                                    <TouchableOpacity
                                                        style={pfStyles.secondaryBtn}
                                                        disabled={busyAction}
                                                        onPress={() =>
                                                            void runAction(
                                                                () => onSeedSandboxData(ws.id),
                                                                'Datos de ensayo cargados en este espacio de pruebas.',
                                                            )
                                                        }
                                                    >
                                                        <Text style={pfStyles.secondaryBtnText}>
                                                            Cargar datos de ensayo
                                                        </Text>
                                                    </TouchableOpacity>

                                                    {confirmingClear ? (
                                                        <View style={pfStyles.rowWrap}>
                                                            <TouchableOpacity
                                                                style={pfStyles.dangerBtn}
                                                                disabled={busyAction}
                                                                onPress={() =>
                                                                    void runAction(
                                                                        () =>
                                                                            onClearSandboxData(
                                                                                ws.id,
                                                                            ),
                                                                        'Todos los datos de prueba fueron vaciados.',
                                                                    )
                                                                }
                                                            >
                                                                <Text style={pfStyles.dangerBtnText}>
                                                                    Confirmar vaciar pruebas
                                                                </Text>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                style={pfStyles.secondaryBtn}
                                                                onPress={() => setConfirmAction(null)}
                                                            >
                                                                <Text
                                                                    style={pfStyles.secondaryBtnText}
                                                                >
                                                                    Cancelar
                                                                </Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                    ) : (
                                                        <TouchableOpacity
                                                            style={pfStyles.secondaryBtn}
                                                            disabled={busyAction}
                                                            onPress={() =>
                                                                setConfirmAction({
                                                                    workspaceId: ws.id,
                                                                    action: 'clear',
                                                                })
                                                            }
                                                        >
                                                            <Text style={pfStyles.secondaryBtnText}>
                                                                Vaciar pruebas
                                                            </Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </>
                                            ) : null}

                                            {confirmingDelete ? (
                                                <View style={pfStyles.rowWrap}>
                                                    <TouchableOpacity
                                                        style={pfStyles.dangerBtn}
                                                        disabled={busyAction}
                                                        onPress={() =>
                                                            void runAction(
                                                                () => onDeleteWorkspace(ws.id),
                                                                'Espacio eliminado por completo.',
                                                            )
                                                        }
                                                    >
                                                        <Text style={pfStyles.dangerBtnText}>
                                                            Confirmar eliminar espacio
                                                        </Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={pfStyles.secondaryBtn}
                                                        onPress={() => setConfirmAction(null)}
                                                    >
                                                        <Text style={pfStyles.secondaryBtnText}>
                                                            Cancelar
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>
                                            ) : (
                                                <TouchableOpacity
                                                    style={pfStyles.dangerBtn}
                                                    disabled={busyAction}
                                                    onPress={() =>
                                                        setConfirmAction({
                                                            workspaceId: ws.id,
                                                            action: 'delete',
                                                        })
                                                    }
                                                >
                                                    <Text style={pfStyles.dangerBtnText}>
                                                        Eliminar espacio
                                                    </Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    ) : null}
                                </View>
                            );
                        })}
                    </View>

                    {busyAction ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <ActivityIndicator size="small" color={colors.champagneGold} />
                            <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                                Aplicando cambios en tu espacio privado...
                            </Text>
                        </View>
                    ) : null}
                </ScrollView>
            </View>
        </View>
    );
}

export function WorkspaceSwitcherModal(props: WorkspaceSwitcherModalProps) {
    if (!props.visible) return null;
    return (
        <Modal visible transparent animationType="fade" onRequestClose={props.onClose}>
            <WorkspaceModalBody
                workspaces={props.workspaces}
                activeWorkspaceId={props.activeWorkspaceId}
                onClose={props.onClose}
                onSelectWorkspace={props.onSelectWorkspace}
                onCreateWorkspace={props.onCreateWorkspace}
                onUpdateWorkspace={props.onUpdateWorkspace}
                onClearSandboxData={props.onClearSandboxData}
                onSeedSandboxData={props.onSeedSandboxData}
                onDeleteWorkspace={props.onDeleteWorkspace}
            />
        </Modal>
    );
}
