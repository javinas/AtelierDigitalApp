// ==============================================================================
// ATELIER DIGITAL — MODAL DE FICHA TÉCNICA, LINAJE Y COMPARADOR CAD (MÓDULO 02)
// Archivo: src/components/pattern/PatternBankInspectorModal.tsx
// ==============================================================================
// Modal modernizado en 4 pestañas para evitar scroll excesivo en móvil y tableta:
//   1. Resumen & Contexto (con saltos directos a Clienta M01 y Creación M03)
//   2. Linaje & Comparador (cadena v1.0 → v1.1 + deltas frente a versión padre)
//   3. Piezas CAD (dimensiones en mm y piquetes)
//   4. Medidas & Fitting (valores reales en cm usando MEASUREMENT_MAP + ajustes)
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { GARMENT_PACKAGES } from '../../engine/pattern/catalog/garmentPackages';
import { MEASUREMENT_MAP } from '../../engine/pattern/catalog/masterCatalog';
import {
    GarmentType,
    PatternAdjustment,
    PatternExecution,
    PatternStatus,
} from '../../types/pattern/pattern';
import { resolveCanonicalGarmentTitle } from '../../utils/clientPatternLineageHelper';

export type InspectorTab = 'resumen' | 'linaje' | 'piezas' | 'medidas';

export interface PatternBankInspectorModalProps {
    execution: PatternExecution | null;
    allExecutions: PatternExecution[];
    adjustments: PatternAdjustment[];
    loadingAdjustments: boolean;
    photoSource: any;
    onSelectExecution: (exec: PatternExecution) => void;
    onClose: () => void;
    onOpenCad: (exec: PatternExecution) => void;
    onOpenClientDossier?: (clientId: string) => void;
    onOpenCreation?: (creationId: string) => void;
}

export function formatSnapshotMeasurementCm(rawMm: unknown): string {
    const num = typeof rawMm === 'number' ? rawMm : Number(rawMm);
    if (!Number.isFinite(num) || num <= 0) return '—';
    const cm = Math.round((num / 10) * 10) / 10;
    return Number.isInteger(cm) ? `${cm} cm` : `${cm.toFixed(1)} cm`;
}

export function resolveMeasurementDisplayName(code: string): string {
    const entry = MEASUREMENT_MAP[code];
    if (entry?.name) return entry.name;
    return code
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getStatusMeta(status: PatternStatus): {
    label: string;
    bg: string;
    color: string;
    border: string;
} {
    switch (status) {
        case 'approved_by_designer':
            return {
                label: 'APROBADO · VIGENTE',
                bg: 'rgba(43, 94, 53, 0.22)',
                color: '#A7E0B1',
                border: 'rgba(167, 224, 177, 0.45)',
            };
        case 'pending_fitting':
            return {
                label: 'EN FITTING',
                bg: 'rgba(200, 168, 112, 0.2)',
                color: '#E5C890',
                border: 'rgba(200, 168, 112, 0.5)',
            };
        case 'needs_revision':
            return {
                label: 'EN REVISIÓN',
                bg: 'rgba(207, 19, 34, 0.2)',
                color: '#FFA39E',
                border: 'rgba(255, 163, 158, 0.45)',
            };
        case 'generated':
            return {
                label: 'GENERADO',
                bg: 'rgba(47, 82, 112, 0.24)',
                color: '#A9CBE8',
                border: 'rgba(169, 203, 232, 0.45)',
            };
        case 'draft':
        default:
            return {
                label: 'BORRADOR',
                bg: 'rgba(255, 255, 255, 0.1)',
                color: '#D4C8B8',
                border: 'rgba(212, 200, 184, 0.35)',
            };
    }
}

function formatDateEs(dateStr?: string | null): string {
    if (!dateStr) return '—';
    try {
        return new Date(dateStr).toLocaleDateString('es-CO', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    } catch {
        return String(dateStr);
    }
}

export const PatternBankInspectorModal: React.FC<PatternBankInspectorModalProps> = ({
    execution,
    allExecutions,
    adjustments,
    loadingAdjustments,
    photoSource,
    onSelectExecution,
    onClose,
    onOpenCad,
    onOpenClientDossier,
    onOpenCreation,
}) => {
    const { width, height } = useWindowDimensions();
    const isDesktopOrTablet = width >= 720;
    const [activeTab, setActiveTab] = useState<InspectorTab>('resumen');
    const [prevExecId, setPrevExecId] = useState<string | null>(execution?.id ?? null);

    if (execution?.id && execution.id !== prevExecId) {
        setPrevExecId(execution.id);
    }

    const lineageChain = useMemo(() => {
        if (!execution) return [];
        let root = execution;
        const visited = new Set<string>([root.id]);
        while (root.parent_execution_id) {
            const parent = allExecutions.find((e) => e.id === root.parent_execution_id);
            if (parent && !visited.has(parent.id)) {
                visited.add(parent.id);
                root = parent;
            } else {
                break;
            }
        }
        const chain: PatternExecution[] = [root];
        const queue = [root.id];
        while (queue.length > 0) {
            const currId = queue.shift()!;
            const children = allExecutions.filter((e) => e.parent_execution_id === currId);
            for (const child of children) {
                if (!chain.some((x) => x.id === child.id)) {
                    chain.push(child);
                    queue.push(child.id);
                }
            }
        }
        return chain;
    }, [execution, allExecutions]);

    const parentExecution = useMemo(() => {
        if (!execution?.parent_execution_id) return null;
        return allExecutions.find((e) => e.id === execution.parent_execution_id) || null;
    }, [execution, allExecutions]);

    const measurementDeltas = useMemo(() => {
        if (!execution || !parentExecution) return [];
        const currMap = execution.measurement_snapshot || {};
        const prevMap = parentExecution.measurement_snapshot || {};
        const allKeys = Array.from(new Set([...Object.keys(prevMap), ...Object.keys(currMap)]));
        const diffs: {
            code: string;
            label: string;
            prevCm: string;
            currCm: string;
            deltaCm: string;
        }[] = [];

        for (const key of allKeys) {
            const prevVal = Number(prevMap[key] ?? 0);
            const currVal = Number(currMap[key] ?? 0);
            if (Math.abs(currVal - prevVal) >= 0.5) {
                const diffCm = Math.round(((currVal - prevVal) / 10) * 10) / 10;
                diffs.push({
                    code: key,
                    label: resolveMeasurementDisplayName(key),
                    prevCm: formatSnapshotMeasurementCm(prevVal),
                    currCm: formatSnapshotMeasurementCm(currVal),
                    deltaCm: `${diffCm > 0 ? '+' : ''}${diffCm} cm`,
                });
            }
        }
        return diffs;
    }, [execution, parentExecution]);

    if (!execution) return null;

    const pieces = execution.geometry_result?.pieces || [];
    const measurementEntries = execution.measurement_snapshot
        ? Object.entries(execution.measurement_snapshot)
        : [];
    const statusMeta = getStatusMeta(execution.status);
    const garmentTitle =
        GARMENT_PACKAGES[execution.garment_type as GarmentType]?.name ||
        resolveCanonicalGarmentTitle(execution.garment_type);

    const tabs: { id: InspectorTab; label: string }[] = [
        { id: 'resumen', label: 'Resumen' },
        { id: 'linaje', label: `Linaje (${lineageChain.length})` },
        { id: 'piezas', label: `Piezas CAD (${pieces.length})` },
        {
            id: 'medidas',
            label: `Medidas & Fitting (${measurementEntries.length})`,
        },
    ];

    return (
        <Modal
            visible={Boolean(execution)}
            animationType="fade"
            transparent
            onRequestClose={onClose}
        >
            <View style={styles.overlay}>
                <View
                    style={[
                        styles.container,
                        { maxHeight: Math.min(height * 0.92, 780) },
                    ]}
                >
                    {/* Cabecera Obsidian Editorial */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <Image
                                source={photoSource}
                                style={styles.headerThumb}
                                resizeMode="cover"
                            />
                            <View style={styles.headerTitlesCol}>
                                <View style={styles.headerBadgesRow}>
                                    <View style={styles.versionBadge}>
                                        <Text style={styles.versionBadgeText}>
                                            {execution.version_label || 'v1.0'}
                                        </Text>
                                    </View>
                                    <View
                                        style={[
                                            styles.statusBadge,
                                            {
                                                backgroundColor: statusMeta.bg,
                                                borderColor: statusMeta.border,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.statusBadgeText,
                                                { color: statusMeta.color },
                                            ]}
                                        >
                                            {statusMeta.label}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.headerTitle} numberOfLines={2}>
                                    {garmentTitle}
                                </Text>
                                <Text style={styles.headerSubtitle} numberOfLines={1}>
                                    {execution.client?.full_name || 'Sin clienta · Banco Experimental'}
                                </Text>
                            </View>
                        </View>

                        <TouchableOpacity
                            onPress={onClose}
                            style={styles.closeBtn}
                            accessibilityLabel="Cerrar ficha técnica"
                        >
                            <Text style={styles.closeBtnText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Barra de 4 Pestañas (flexWrap sin recorte horizontal) */}
                    <View style={styles.tabBar}>
                        <View style={styles.tabBarScroll}>
                            {tabs.map((tab) => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <TouchableOpacity
                                        key={tab.id}
                                        onPress={() => setActiveTab(tab.id)}
                                        style={[styles.tabPill, isActive && styles.tabPillActive]}
                                        activeOpacity={0.82}
                                    >
                                        <Text
                                            style={[
                                                styles.tabPillText,
                                                isActive && styles.tabPillTextActive,
                                            ]}
                                        >
                                            {tab.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {/* Cuerpo con scroll limpio por pestaña */}
                    <ScrollView
                        style={styles.scrollBody}
                        contentContainerStyle={styles.scrollBodyContent}
                        showsVerticalScrollIndicator
                    >
                        {activeTab === 'resumen' && (
                            <View style={styles.tabStack}>
                                <View style={styles.inmutabilityCard}>
                                    <Text style={styles.inmutabilityTitle}>
                                        🛡️ EJECUCIÓN HISTÓRICA INMUTABLE
                                    </Text>
                                    <Text style={styles.inmutabilityDesc}>
                                        Esta revisión CAD preserva intacta la geometría y medidas de su
                                        momento de generación. Cualquier modificación posterior genera
                                        una versión hija derivada tras prueba de calce.
                                    </Text>
                                </View>

                                <View style={styles.sectionCard}>
                                    <Text style={styles.sectionCardTitle}>
                                        CONTEXTO & ACCESOS DIRECTOS
                                    </Text>

                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Clienta:</Text>
                                        {execution.client_id && onOpenClientDossier ? (
                                            <TouchableOpacity
                                                onPress={() => {
                                                    const id = execution.client_id!;
                                                    onClose();
                                                    onOpenClientDossier(id);
                                                }}
                                                style={styles.inlineJumpBtn}
                                            >
                                                <Text style={styles.inlineJumpBtnText}>
                                                    👤 {execution.client?.full_name || 'Abrir expediente'} →
                                                </Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <Text style={styles.detailValue}>
                                                Sin clienta (Patrón Libre / Referencia)
                                            </Text>
                                        )}
                                    </View>

                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Creación:</Text>
                                        {execution.creation_id && onOpenCreation ? (
                                            <TouchableOpacity
                                                onPress={() => {
                                                    const id = execution.creation_id!;
                                                    onClose();
                                                    onOpenCreation(id);
                                                }}
                                                style={styles.inlineJumpBtn}
                                            >
                                                <Text style={styles.inlineJumpBtnTextGold}>
                                                    💎 {execution.creation?.name || 'Abrir creación'} →
                                                </Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <Text style={styles.detailValue}>
                                                Sin Creación (Patronaje Directo o Libre)
                                            </Text>
                                        )}
                                    </View>

                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Sesión Medidas:</Text>
                                        <Text style={styles.detailValue}>
                                            {execution.session?.session_date
                                                ? `v${execution.session.version_number || 1} · ${formatDateEs(
                                                      execution.session.session_date
                                                  )}`
                                                : execution.session_id
                                                  ? `ID ${execution.session_id.slice(0, 8)}...`
                                                  : 'Medidas de referencia'}
                                        </Text>
                                    </View>

                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Holgura / Ease:</Text>
                                        <Text style={styles.detailValue}>
                                            {execution.ease_profile_snapshot?.name || 'Clásico Atelier'}
                                        </Text>
                                    </View>

                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Plantilla CAD:</Text>
                                        <Text style={styles.detailValue}>
                                            {execution.template?.name || garmentTitle}
                                        </Text>
                                    </View>

                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Generación:</Text>
                                        <Text style={styles.detailValue}>
                                            {formatDateEs(execution.created_at)}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.miniKpisRow}>
                                    <TouchableOpacity
                                        style={styles.miniKpiCard}
                                        onPress={() => setActiveTab('piezas')}
                                    >
                                        <Text style={styles.miniKpiValue}>{pieces.length}</Text>
                                        <Text style={styles.miniKpiLabel}>Piezas CAD</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.miniKpiCard}
                                        onPress={() => setActiveTab('medidas')}
                                    >
                                        <Text style={styles.miniKpiValue}>
                                            {measurementEntries.length}
                                        </Text>
                                        <Text style={styles.miniKpiLabel}>Medidas (cm)</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.miniKpiCard}
                                        onPress={() => setActiveTab('linaje')}
                                    >
                                        <Text style={styles.miniKpiValue}>
                                            {lineageChain.length}
                                        </Text>
                                        <Text style={styles.miniKpiLabel}>En Linaje</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}

                        {activeTab === 'linaje' && (
                            <View style={styles.tabStack}>
                                <View style={styles.sectionCard}>
                                    <Text style={styles.sectionCardTitle}>
                                        ÁRBOL GENEALÓGICO DE VERSIONES (TOCA PARA INSPECCIONAR)
                                    </Text>
                                    <View style={styles.lineageWrap}>
                                        {lineageChain.map((node, idx) => {
                                            const isCurrent = node.id === execution.id;
                                            return (
                                                <View key={node.id} style={styles.lineageNodeWrap}>
                                                    <TouchableOpacity
                                                        onPress={() => onSelectExecution(node)}
                                                        style={[
                                                            styles.lineageChip,
                                                            isCurrent && styles.lineageChipActive,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.lineageChipText,
                                                                isCurrent && styles.lineageChipTextActive,
                                                            ]}
                                                        >
                                                            {node.version_label || 'v1.0'} ·{' '}
                                                            {formatDateEs(node.created_at)}
                                                        </Text>
                                                    </TouchableOpacity>
                                                    {idx < lineageChain.length - 1 ? (
                                                        <Text style={styles.lineageArrow}>→</Text>
                                                    ) : null}
                                                </View>
                                            );
                                        })}
                                    </View>
                                </View>

                                <View style={styles.sectionCard}>
                                    <Text style={styles.sectionCardTitle}>
                                        COMPARATIVA CON VERSIÓN PADRE
                                    </Text>
                                    {!parentExecution ? (
                                        <Text style={styles.emptyNotice}>
                                            Esta es la versión raíz original de la cadena; no tiene
                                            una versión padre anterior para comparar.
                                        </Text>
                                    ) : (
                                        <View style={styles.diffContainer}>
                                            <Text style={styles.diffSummaryText}>
                                                Comparando{' '}
                                                <Text style={styles.boldText}>
                                                    {execution.version_label}
                                                </Text>{' '}
                                                frente a padre{' '}
                                                <Text style={styles.boldText}>
                                                    {parentExecution.version_label}
                                                </Text>
                                                :
                                            </Text>
                                            <View style={styles.diffPillRow}>
                                                <View style={styles.diffPill}>
                                                    <Text style={styles.diffPillText}>
                                                        Piezas: {parentExecution.geometry_result?.pieces?.length || 0}{' '}
                                                        → {pieces.length}
                                                    </Text>
                                                </View>
                                                <View style={styles.diffPill}>
                                                    <Text style={styles.diffPillText}>
                                                        Holgura:{' '}
                                                        {parentExecution.ease_profile_snapshot?.name || '—'}{' '}
                                                        → {execution.ease_profile_snapshot?.name || '—'}
                                                    </Text>
                                                </View>
                                            </View>

                                            {measurementDeltas.length === 0 ? (
                                                <Text style={styles.emptyNotice}>
                                                    Las medidas base se mantuvieron idénticas; los
                                                    cambios corresponden a ajustes de fitting o
                                                    parámetros de diseño.
                                                </Text>
                                            ) : (
                                                measurementDeltas.map((d) => (
                                                    <View key={d.code} style={styles.deltaRow}>
                                                        <Text style={styles.deltaLabel}>{d.label}</Text>
                                                        <Text style={styles.deltaValues}>
                                                            {d.prevCm} → {d.currCm} ({d.deltaCm})
                                                        </Text>
                                                    </View>
                                                ))
                                            )}
                                        </View>
                                    )}
                                </View>
                            </View>
                        )}

                        {activeTab === 'piezas' && (
                            <View style={styles.sectionCard}>
                                <Text style={styles.sectionCardTitle}>
                                    PIEZAS GEOMÉTRICAS GENERADAS ({pieces.length})
                                </Text>
                                {pieces.length === 0 ? (
                                    <Text style={styles.emptyNotice}>
                                        Sin geometría almacenada en este snapshot.
                                    </Text>
                                ) : (
                                    <View
                                        style={[
                                            styles.piecesGrid,
                                            isDesktopOrTablet && styles.piecesGridTwoCol,
                                        ]}
                                    >
                                        {pieces.map((piece, idx) => (
                                            <View
                                                key={`${piece.name}-${idx}`}
                                                style={[
                                                    styles.pieceCard,
                                                    isDesktopOrTablet && styles.pieceCardTwoCol,
                                                ]}
                                            >
                                                <Text style={styles.pieceName}>{piece.name}</Text>
                                                <Text style={styles.pieceMeta}>
                                                    {Math.round(piece.boundingBox?.width || 0)} ×{' '}
                                                    {Math.round(piece.boundingBox?.height || 0)} mm ·
                                                    Piquetes: {piece.notches?.length || 0}
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </View>
                        )}

                        {activeTab === 'medidas' && (
                            <View style={styles.tabStack}>
                                <View style={styles.sectionCard}>
                                    <Text style={styles.sectionCardTitle}>
                                        MEDIDAS ANATÓMICAS DE ESTA VERSIÓN (CM REALES)
                                    </Text>
                                    {measurementEntries.length === 0 ? (
                                        <Text style={styles.emptyNotice}>
                                            Sin snapshot de medidas disponible.
                                        </Text>
                                    ) : (
                                        <View style={styles.measurementsGrid}>
                                            {measurementEntries.map(([code, val]) => (
                                                <View
                                                    key={code}
                                                    style={[
                                                        styles.measureCard,
                                                        isDesktopOrTablet && styles.measureCardWide,
                                                    ]}
                                                >
                                                    <Text
                                                        style={styles.measureKey}
                                                        numberOfLines={2}
                                                    >
                                                        {resolveMeasurementDisplayName(code)}
                                                    </Text>
                                                    <Text style={styles.measureVal}>
                                                        {formatSnapshotMeasurementCm(val)}
                                                    </Text>
                                                    <Text style={styles.measureMmHint}>
                                                        {Math.round(Number(val) || 0)} mm
                                                    </Text>
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                </View>

                                <View style={styles.sectionCard}>
                                    <Text style={styles.sectionCardTitle}>
                                        AJUSTES DE FITTING REGISTRADOS ({adjustments.length})
                                    </Text>
                                    {loadingAdjustments ? (
                                        <ActivityIndicator
                                            size="small"
                                            color={colors.champagneGold}
                                        />
                                    ) : adjustments.length === 0 ? (
                                        <Text style={styles.emptyNotice}>
                                            No se registraron ajustes de fitting en esta ejecución.
                                        </Text>
                                    ) : (
                                        <View style={styles.tabStack}>
                                            {adjustments.map((adj) => (
                                                <View key={adj.id} style={styles.adjCard}>
                                                    <View style={styles.adjTopRow}>
                                                        <Text style={styles.adjTitle}>
                                                            {adj.adjustment_type.toUpperCase()} ·{' '}
                                                            {adj.target_piece}
                                                        </Text>
                                                        <Text style={styles.adjDelta}>
                                                            {adj.delta_mm > 0
                                                                ? `+${adj.delta_mm}`
                                                                : adj.delta_mm}{' '}
                                                            mm
                                                        </Text>
                                                    </View>
                                                    {adj.description ? (
                                                        <Text style={styles.adjDesc}>
                                                            {adj.description}
                                                        </Text>
                                                    ) : null}
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                </View>
                            </View>
                        )}
                    </ScrollView>

                    {/* Footer de acciones */}
                    <View style={styles.footer}>
                        <TouchableOpacity onPress={onClose} style={styles.footerSecondaryBtn}>
                            <Text style={styles.footerSecondaryBtnText}>Cerrar Ficha</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => {
                                onClose();
                                onOpenCad(execution);
                            }}
                            style={styles.footerPrimaryBtn}
                        >
                            <Text style={styles.footerPrimaryBtnText}>Abrir en Mesa CAD →</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.72)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 14,
    },
    container: {
        width: '100%',
        maxWidth: 780,
        backgroundColor: '#FBF8F3',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
        overflow: 'hidden',
        flexShrink: 1,
    },
    header: {
        backgroundColor: '#171411',
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(200, 168, 112, 0.35)',
    },
    headerLeft: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    headerThumb: {
        width: 56,
        height: 56,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#C8A870',
        backgroundColor: '#2A231C',
    },
    headerTitlesCol: {
        flex: 1,
        gap: 3,
    },
    headerBadgesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    versionBadge: {
        backgroundColor: '#C8A870',
        borderRadius: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    versionBadgeText: {
        color: '#171411',
        fontSize: 10,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    statusBadge: {
        borderRadius: 4,
        borderWidth: 1,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    statusBadgeText: {
        fontSize: 9.5,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 17,
        fontFamily: typography.serif,
        fontWeight: '700',
    },
    headerSubtitle: {
        color: '#D4C8B8',
        fontSize: 12,
        fontFamily: typography.sans,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: {
        color: '#F5EFE6',
        fontSize: 15,
        fontWeight: '700',
    },
    tabBar: {
        backgroundColor: '#1E1A16',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.25)',
    },
    tabBarScroll: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 14,
        paddingVertical: 10,
        gap: 8,
    },
    tabPill: {
        paddingVertical: 7,
        paddingHorizontal: 13,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.3)',
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
    },
    tabPillActive: {
        backgroundColor: '#C8A870',
        borderColor: '#C8A870',
    },
    tabPillText: {
        color: '#D4C8B8',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    tabPillTextActive: {
        color: '#171411',
        fontWeight: '700',
    },
    scrollBody: {
        flexGrow: 0,
        flexShrink: 1,
    },
    scrollBodyContent: {
        padding: 16,
    },
    tabStack: {
        gap: 12,
    },
    inmutabilityCard: {
        backgroundColor: '#F5EFE4',
        borderWidth: 1,
        borderColor: '#DEC9A4',
        borderRadius: 8,
        padding: 12,
        gap: 4,
    },
    inmutabilityTitle: {
        color: '#7A5622',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.6,
        fontFamily: typography.sans,
    },
    inmutabilityDesc: {
        color: '#5C5044',
        fontSize: 12,
        lineHeight: 17,
        fontFamily: typography.sans,
    },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        borderRadius: 8,
        padding: 14,
        gap: 10,
    },
    sectionCardTitle: {
        color: '#7A6046',
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 1.2,
        fontFamily: typography.sans,
    },
    detailRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 5,
        borderBottomWidth: 1,
        borderBottomColor: '#F3EDE3',
    },
    detailLabel: {
        color: '#6E6256',
        fontSize: 12.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    detailValue: {
        color: '#171411',
        fontSize: 12.5,
        fontWeight: '600',
        fontFamily: typography.sans,
        textAlign: 'right',
        flexShrink: 1,
    },
    inlineJumpBtn: {
        backgroundColor: '#FAF5EC',
        borderWidth: 1,
        borderColor: '#D6C4A4',
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    inlineJumpBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    inlineJumpBtnTextGold: {
        color: '#8B6220',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    miniKpisRow: {
        flexDirection: 'row',
        gap: 10,
    },
    miniKpiCard: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        borderRadius: 8,
        padding: 12,
        alignItems: 'center',
    },
    miniKpiValue: {
        color: '#171411',
        fontSize: 20,
        fontWeight: '700',
        fontFamily: typography.serif,
    },
    miniKpiLabel: {
        color: '#7A6046',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    lineageWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    lineageNodeWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    lineageChip: {
        backgroundColor: '#FAF5EC',
        borderWidth: 1,
        borderColor: '#D8C7AB',
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    lineageChipActive: {
        backgroundColor: '#171411',
        borderColor: '#C8A870',
    },
    lineageChipText: {
        color: '#4B4138',
        fontSize: 11.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    lineageChipTextActive: {
        color: '#E5C890',
        fontWeight: '700',
    },
    lineageArrow: {
        color: '#A78350',
        fontSize: 14,
        fontWeight: '700',
    },
    diffContainer: {
        gap: 8,
    },
    diffSummaryText: {
        color: '#4B4138',
        fontSize: 12.5,
        fontFamily: typography.sans,
    },
    boldText: {
        color: '#171411',
        fontWeight: '700',
    },
    diffPillRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    diffPill: {
        backgroundColor: '#FAF5EC',
        borderWidth: 1,
        borderColor: '#E4D5BC',
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    diffPillText: {
        color: '#4B4138',
        fontSize: 11.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    deltaRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 6,
        borderBottomWidth: 1,
        borderBottomColor: '#F3EDE3',
    },
    deltaLabel: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '600',
        flex: 1,
        fontFamily: typography.sans,
    },
    deltaValues: {
        color: '#8B6220',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    piecesGrid: {
        flexDirection: 'column',
        gap: 8,
    },
    piecesGridTwoCol: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    pieceCard: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        borderRadius: 6,
        padding: 10,
        gap: 3,
    },
    pieceCardTwoCol: {
        width: '48.8%',
    },
    pieceName: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    pieceMeta: {
        color: '#6E6256',
        fontSize: 11,
        fontFamily: typography.sans,
    },
    measurementsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    measureCard: {
        width: '48%',
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        borderRadius: 6,
        padding: 9,
        gap: 2,
    },
    measureCardWide: {
        width: '31.8%',
    },
    measureKey: {
        color: '#6E6256',
        fontSize: 10.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    measureVal: {
        color: '#171411',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: typography.serif,
    },
    measureMmHint: {
        color: '#9A8E80',
        fontSize: 9.5,
        fontFamily: typography.sans,
    },
    adjCard: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        borderRadius: 6,
        padding: 10,
        gap: 4,
    },
    adjTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    adjTitle: {
        color: '#171411',
        fontSize: 11.5,
        fontWeight: '700',
        flex: 1,
        fontFamily: typography.sans,
    },
    adjDelta: {
        color: '#8B6220',
        fontSize: 11.5,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    adjDesc: {
        color: '#5C5044',
        fontSize: 11.5,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },
    emptyNotice: {
        color: '#7A6D60',
        fontSize: 12,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },
    footer: {
        backgroundColor: '#FAF6F0',
        borderTopWidth: 1,
        borderTopColor: '#E5DAC8',
        padding: 14,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
    },
    footerSecondaryBtn: {
        borderWidth: 1,
        borderColor: '#CFC2AE',
        backgroundColor: '#FFFFFF',
        borderRadius: 6,
        paddingVertical: 9,
        paddingHorizontal: 16,
    },
    footerSecondaryBtnText: {
        color: '#5C5044',
        fontSize: 12.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    footerPrimaryBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 6,
        paddingVertical: 9,
        paddingHorizontal: 18,
    },
    footerPrimaryBtnText: {
        color: '#E5C890',
        fontSize: 12.5,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
});
