// ==============================================================================
// ATELIER DIGITAL — MÓDULO DE RECUPERACIÓN COMPLEMENTARIA Y VACÍOS (MÉTODO 3)
// Archivo: src/components/brandArchive/BrandArchiveComplementaryPanel.tsx
// ==============================================================================

import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BrandArchiveEntry, BrandArchivePeriod } from '../../types/brandArchive';
import { computeCompletenessAudit } from '../../utils/brandArchiveParsers';
import { archiveStyles } from './brandArchiveStyles';

interface BrandArchiveComplementaryPanelProps {
    entries: BrandArchiveEntry[];
    periods: BrandArchivePeriod[];
    onOpenEntry: (entry: BrandArchiveEntry) => void;
    onGoToImporter: () => void;
}

export const BrandArchiveComplementaryPanel: React.FC<
    BrandArchiveComplementaryPanelProps
> = ({ entries, periods, onOpenEntry, onGoToImporter }) => {
    const audit = useMemo(
        () => computeCompletenessAudit(entries, periods),
        [entries, periods]
    );

    return (
        <View style={{ gap: 16 }}>
            {/* 1. Mapa de Períodos Históricos con Vacíos */}
            <View style={archiveStyles.card}>
                <Text style={archiveStyles.sectionEyebrow}>
                    MÉTODO 3 · DIAGNÓSTICO DE COMPLETITUD HISTÓRICA
                </Text>
                <Text style={archiveStyles.sectionTitle}>
                    Períodos Históricos y Cobertura de Evidencia
                </Text>
                <Text style={archiveStyles.sectionSub}>
                    Identifica etapas con baja densidad de piezas o registros sin fotografía/fecha para orientar la recuperación complementaria sin suposiciones.
                </Text>

                <View style={compStyles.periodGrid}>
                    {audit.incompletePeriods.map((item) => {
                        const isGap = item.count === 0 || item.incompleteCount > 0;
                        return (
                            <View
                                key={item.period.id}
                                style={[
                                    compStyles.periodTile,
                                    isGap && compStyles.periodTileGap,
                                ]}
                            >
                                <Text style={compStyles.periodTitle}>{item.period.label}</Text>
                                <Text style={compStyles.periodMeta}>
                                    {item.count} registro(s) · {item.incompleteCount} incompleto(s)
                                </Text>
                                <Text style={compStyles.periodHint}>
                                    {item.count === 0
                                        ? 'Sin piezas recuperadas aún en este período'
                                        : item.incompleteCount > 0
                                        ? 'Requiere completar fotografía, fecha o colección'
                                        : 'Cobertura documental completa'}
                                </Text>
                            </View>
                        );
                    })}
                </View>

                <TouchableOpacity style={archiveStyles.primaryBtn} onPress={onGoToImporter}>
                    <Text style={archiveStyles.primaryBtnText}>
                        + Incorporar Material Faltante desde Método 3
                    </Text>
                </TouchableOpacity>
            </View>

            {/* 2. Registros sin Imágenes */}
            <View style={archiveStyles.card}>
                <Text style={archiveStyles.sectionEyebrow}>
                    BRECHA 1 · REGISTROS SIN FOTOGRAFÍA ({audit.entriesMissingMedia.length})
                </Text>
                <Text style={archiveStyles.sectionTitle}>
                    Piezas sin Imágenes Vinculadas
                </Text>
                {audit.entriesMissingMedia.length === 0 ? (
                    <Text style={archiveStyles.sectionSub}>
                        Todos los registros actuales tienen al menos una fotografía o video vinculado.
                    </Text>
                ) : (
                    <View style={{ gap: 8 }}>
                        {audit.entriesMissingMedia.map((e) => (
                            <TouchableOpacity
                                key={e.id}
                                style={compStyles.issueRow}
                                onPress={() => onOpenEntry(e)}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text style={compStyles.issueTitle}>{e.title}</Text>
                                    <Text style={compStyles.issueMeta}>
                                        Fuente: {e.source_label || e.source_method} ·{' '}
                                        {e.archive_year || e.approximate_period_label || 'Sin fecha'}
                                    </Text>
                                </View>
                                <Text style={compStyles.issueAction}>Adjuntar foto →</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}
            </View>

            {/* 3. Registros sin Fecha o Colección */}
            <View style={archiveStyles.card}>
                <Text style={archiveStyles.sectionEyebrow}>
                    BRECHA 2 · SIN FECHA O SIN COLECCIÓN ({audit.entriesMissingDateOrCollection.length})
                </Text>
                <Text style={archiveStyles.sectionTitle}>
                    Registros e Imágenes por Fechar o Clasificar
                </Text>
                {audit.entriesMissingDateOrCollection.length === 0 ? (
                    <Text style={archiveStyles.sectionSub}>
                        Todos los registros cuentan con año/época y colección asignada.
                    </Text>
                ) : (
                    <View style={{ gap: 8 }}>
                        {audit.entriesMissingDateOrCollection.map((e) => (
                            <TouchableOpacity
                                key={e.id}
                                style={compStyles.issueRow}
                                onPress={() => onOpenEntry(e)}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text style={compStyles.issueTitle}>{e.title}</Text>
                                    <Text style={compStyles.issueMeta}>
                                        {!e.archive_year && !e.approximate_period_label
                                            ? 'Falta fecha/época'
                                            : `Año: ${e.archive_year || e.approximate_period_label}`}
                                        {' · '}
                                        {e.collection_name ? `Col.: ${e.collection_name}` : 'Falta colección'}
                                    </Text>
                                </View>
                                <Text style={compStyles.issueAction}>Completar →</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}
            </View>

            {/* 4. Pendientes de Revisión / Publicación */}
            <View style={archiveStyles.card}>
                <Text style={archiveStyles.sectionEyebrow}>
                    BRECHA 3 · PUBLICACIONES QUE NECESITAN REVISIÓN ({audit.entriesPendingReview.length})
                </Text>
                <Text style={archiveStyles.sectionTitle}>
                    Cola de Validación y Curaduría Manual
                </Text>
                {audit.entriesPendingReview.length === 0 ? (
                    <Text style={archiveStyles.sectionSub}>
                        No hay publicaciones pendientes de revisión.
                    </Text>
                ) : (
                    <View style={{ gap: 8 }}>
                        {audit.entriesPendingReview.map((e) => (
                            <TouchableOpacity
                                key={e.id}
                                style={compStyles.issueRow}
                                onPress={() => onOpenEntry(e)}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text style={compStyles.issueTitle}>{e.title}</Text>
                                    <Text style={compStyles.issueMeta}>
                                        Estado: {e.review_status} · Fuente: {e.source_label || e.source_method}
                                    </Text>
                                </View>
                                <Text style={compStyles.issueAction}>Revisar y validar →</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}
            </View>

            {/* 5. Duplicados Binarios Detectados (SHA-256) */}
            {audit.duplicateImageGroups.length > 0 && (
                <View style={archiveStyles.card}>
                    <Text style={archiveStyles.sectionEyebrow}>
                        CONTROL ANTI-DUPLICADOS ({audit.duplicateImageGroups.length} GRUPOS)
                    </Text>
                    <Text style={archiveStyles.sectionTitle}>
                        Fotografías Repetidas Entre Registros
                    </Text>
                    {audit.duplicateImageGroups.map((grp) => (
                        <View key={grp.sha256Hash} style={compStyles.issueRow}>
                            <Text style={compStyles.issueMeta}>
                                Archivos: {grp.filenames.join(', ')} ({grp.entryIds.length} fichas comparten esta imagen — revisa para relacionarlas o limpiar copias)
                            </Text>
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
};

const compStyles = StyleSheet.create({
    periodGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    periodTile: {
        flexGrow: 1,
        flexBasis: 240,
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#D6C4A7',
        borderRadius: 10,
        padding: 12,
        gap: 4,
    },
    periodTileGap: {
        backgroundColor: '#FDF5EC',
        borderColor: '#D89F62',
    },
    periodTitle: {
        fontSize: 13,
        fontWeight: '800',
        color: '#171411',
    },
    periodMeta: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8D6A35',
    },
    periodHint: {
        fontSize: 11,
        color: '#5B4E41',
    },
    issueRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        padding: 11,
        borderRadius: 9,
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#E4D8C4',
    },
    issueTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
    },
    issueMeta: {
        fontSize: 11,
        color: '#6E6254',
    },
    issueAction: {
        fontSize: 12,
        fontWeight: '800',
        color: '#8D6A35',
    },
});
