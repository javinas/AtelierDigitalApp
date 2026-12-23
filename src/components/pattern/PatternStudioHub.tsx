// ==============================================================================
// ATELIER DIGITAL — SUBCOMPONENTE MODULAR: HUB PRINCIPAL Y VÍAS EDITORIALES (M02)
// Archivo: src/components/pattern/PatternStudioHub.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { supabase } from '../../supabase';
import { typography } from '../../theme/typography';
import { resolveCanonicalGarmentTitle } from '../../utils/clientPatternLineageHelper';
import { styles } from './patternModuleStyles';

const PATTERN_HERO_IMAGE = require('../../../assets/service_couture.jpg');
const PATTERN_CLIENTS_IMAGE = require('../../../assets/patterns/pattern_clients.jpg');
const PATTERN_DIRECT_IMAGE = require('../../../assets/patterns/pattern_direct.jpg');
const PATTERN_CREATIONS_IMAGE = require('../../../assets/patterns/pattern_creations.jpg');
const PATTERN_ARCHIVE_IMAGE = require('../../../assets/patterns/pattern_archive.jpg');
const PATTERN_FREE_IMAGE = require('../../../assets/patterns/pattern_free.jpg');

export interface HubRecentExecutionTarget {
    executionId: string;
    garmentType: string | null;
    clientId: string | null;
    sessionId: string | null;
    creationId: string | null;
}

export interface PatternStudioHubProps {
    onNavigateMeasurements: () => void;
    onNavigateDirectPattern: () => void;
    onNavigateCreationPattern: () => void;
    onNavigateFreePattern: () => void;
    onOpenRecentExecution?: (target: HubRecentExecutionTarget) => void;
}

interface HubLiveMetrics {
    patternsCount: number;
    creationsWithCadCount: number;
    sessionsCount: number;
    openFittingAlerts: number;
    latestExecution: {
        id: string;
        garment_type: string | null;
        status: string | null;
        version_label: string | null;
        created_at: string;
        creation_id: string | null;
        client_id: string | null;
        session_id: string | null;
        clientName: string | null;
        creationName: string | null;
    } | null;
}

function formatExecutionStatusEs(rawStatus?: string | null): {
    label: string;
    bg: string;
    text: string;
    border: string;
} {
    switch (rawStatus) {
        case 'approved_by_designer':
            return {
                label: 'APROBADO · VIGENTE',
                bg: '#EEF7F0',
                text: '#215B32',
                border: '#B9DEC2',
            };
        case 'pending_fitting':
            return {
                label: 'EN FITTING',
                bg: '#FDF6E9',
                text: '#8D611E',
                border: '#E5CFA2',
            };
        case 'needs_revision':
            return {
                label: 'EN REVISIÓN',
                bg: '#FDF0F1',
                text: '#A81E2B',
                border: '#EFC2C6',
            };
        case 'generated':
            return {
                label: 'GENERADO',
                bg: '#EEF4FA',
                text: '#244E78',
                border: '#C1D8EC',
            };
        default:
            return {
                label: 'BORRADOR',
                bg: '#F4F1EB',
                text: '#5A4D3E',
                border: '#DDD3C4',
            };
    }
}

export const PatternStudioHub: React.FC<PatternStudioHubProps> = ({
    onNavigateMeasurements,
    onNavigateDirectPattern,
    onNavigateCreationPattern,
    onNavigateFreePattern,
    onOpenRecentExecution,
}) => {
    const { width: windowWidth } = useWindowDimensions();
    const isMobile = windowWidth < 680;
    const isHeroStacked = windowWidth < 880;
    const isDesktopThreeCol = windowWidth >= 940;
    const isTabletTwoCol = windowWidth >= 680 && windowWidth < 940;

    const [metrics, setMetrics] = useState<HubLiveMetrics>({
        patternsCount: 0,
        creationsWithCadCount: 0,
        sessionsCount: 0,
        openFittingAlerts: 0,
        latestExecution: null,
    });

    useEffect(() => {
        let mounted = true;

        async function loadHubMetrics() {
            try {
                const [patRes, creRes, sesRes, fitRes, latestRes] = await Promise.allSettled([
                    supabase.from('pattern_executions').select('id', { count: 'exact', head: true }),
                    supabase
                        .from('creations')
                        .select('id', { count: 'exact', head: true })
                        .not('active_pattern_execution_id', 'is', null),
                    supabase.from('measurement_sessions').select('id', { count: 'exact', head: true }),
                    supabase
                        .from('fitting_adjustments')
                        .select('id', { count: 'exact', head: true })
                        .in('status', ['open', 'in_progress']),
                    supabase
                        .from('pattern_executions')
                        .select('id, garment_type, status, version_label, created_at, creation_id, client_id, session_id')
                        .order('created_at', { ascending: false })
                        .limit(1)
                        .maybeSingle(),
                ]);

                if (!mounted) return;

                const latestRow =
                    latestRes.status === 'fulfilled' && latestRes.value.data
                        ? (latestRes.value.data as {
                              id: string;
                              garment_type: string | null;
                              status: string | null;
                              version_label: string | null;
                              created_at: string;
                              creation_id: string | null;
                              client_id: string | null;
                              session_id: string | null;
                          })
                        : null;

                let latestClientName: string | null = null;
                let latestCreationName: string | null = null;

                if (latestRow) {
                    const [clientLookup, creationLookup] = await Promise.allSettled([
                        latestRow.client_id
                            ? supabase
                                  .from('clients')
                                  .select('full_name')
                                  .eq('id', latestRow.client_id)
                                  .maybeSingle()
                            : Promise.resolve({ data: null }),
                        latestRow.creation_id
                            ? supabase
                                  .from('creations')
                                  .select('name')
                                  .eq('id', latestRow.creation_id)
                                  .maybeSingle()
                            : Promise.resolve({ data: null }),
                    ]);

                    if (!mounted) return;
                    latestClientName =
                        clientLookup.status === 'fulfilled'
                            ? ((clientLookup.value as any).data?.full_name ?? null)
                            : null;
                    latestCreationName =
                        creationLookup.status === 'fulfilled'
                            ? ((creationLookup.value as any).data?.name ?? null)
                            : null;
                }

                setMetrics({
                    patternsCount: patRes.status === 'fulfilled' ? patRes.value.count || 0 : 0,
                    creationsWithCadCount: creRes.status === 'fulfilled' ? creRes.value.count || 0 : 0,
                    sessionsCount: sesRes.status === 'fulfilled' ? sesRes.value.count || 0 : 0,
                    openFittingAlerts: fitRes.status === 'fulfilled' ? fitRes.value.count || 0 : 0,
                    latestExecution: latestRow
                        ? {
                              id: latestRow.id,
                              garment_type: latestRow.garment_type || null,
                              status: latestRow.status || null,
                              version_label: latestRow.version_label || null,
                              created_at: latestRow.created_at,
                              creation_id: latestRow.creation_id || null,
                              client_id: latestRow.client_id || null,
                              session_id: latestRow.session_id || null,
                              clientName: latestClientName,
                              creationName: latestCreationName,
                          }
                        : null,
                });
            } catch {
                // Fallback silencioso sin bloquear el hub
            }
        }

        loadHubMetrics();
        return () => {
            mounted = false;
        };
    }, []);

    const latestStatusMeta = metrics.latestExecution
        ? formatExecutionStatusEs(metrics.latestExecution.status)
        : null;

    const latestDisplayTitle = metrics.latestExecution
        ? metrics.latestExecution.creationName ||
          (metrics.latestExecution.garment_type
              ? resolveCanonicalGarmentTitle(metrics.latestExecution.garment_type)
              : 'Ejecución CAD reciente')
        : '';

    const handleOpenLatestInCad = () => {
        const latest = metrics.latestExecution;
        if (!latest) return;
        if (onOpenRecentExecution) {
            onOpenRecentExecution({
                executionId: latest.id,
                garmentType: latest.garment_type,
                clientId: latest.client_id,
                sessionId: latest.session_id,
                creationId: latest.creation_id,
            });
            return;
        }
        const workflow = latest.creation_id
            ? 'creation_pattern'
            : latest.client_id
            ? 'direct_pattern'
            : 'free_pattern';
        router.push({
            pathname: '/(designer)/patterns',
            params: {
                workflow,
                execution_id: latest.id,
                client_id: latest.client_id || '',
                session_id: latest.session_id || '',
                creation_id: latest.creation_id || '',
                garment_type: latest.garment_type || '',
                tab: 'cad',
                returnTo: '/(designer)/patterns?workflow=hub',
                returnLabel: '← Volver a Módulo 02',
            },
        });
    };

    const kpiWidth = isMobile ? '48.2%' : '23.4%';
    const primaryCardWidth = isDesktopThreeCol
        ? '31.9%'
        : isTabletTwoCol
        ? '48.6%'
        : '100%';
    const secondaryCardWidth = isMobile ? '100%' : '48.7%';
    const ecoTileWidth = windowWidth >= 940 ? '23.8%' : isMobile ? '100%' : '48.5%';

    return (
        <View style={styles.hubContainer}>
            {/* 1. HERO EDITORIAL OBSIDIAN + 4 KPIs INTERACTIVOS */}
            <View style={[hubLocal.heroObsidianCard, isHeroStacked && hubLocal.heroObsidianCardStacked]}>
                <View style={[hubLocal.heroObsidianContent, isMobile && hubLocal.heroObsidianContentMobile]}>
                    <View style={styles.hubHeroEyebrowRow}>
                        <Text style={hubLocal.heroStar}>✦</Text>
                        <Text style={hubLocal.heroEyebrow}>ATELIER DIGITAL · BY KATHERINE CARROLL</Text>
                        <View style={hubLocal.heroTag}>
                            <Text style={hubLocal.heroTagText}>MÓDULO 02 · PATRONAJE CAD</Text>
                        </View>
                    </View>

                    <Text style={[hubLocal.heroTitle, isMobile && hubLocal.heroTitleMobile]}>
                        Del cuerpo al patrón.
                    </Text>
                    <Text style={hubLocal.heroSubtitle}>
                        Precisión anatómica, geometría paramétrica y trazabilidad técnica.
                    </Text>
                    <Text style={hubLocal.heroDescription}>
                        Transforma medidas corporales y referencias de diseño en moldes certificados listos
                        para corte 1:1, pruebas de calce y exportación vectorial DXF / SVG / PDF.
                    </Text>

                    <View style={hubLocal.kpiGrid}>
                        <TouchableOpacity
                            style={[hubLocal.kpiCard, { width: kpiWidth }]}
                            onPress={() => router.push('/(designer)/pattern-bank')}
                            activeOpacity={0.84}
                        >
                            <Text style={hubLocal.kpiValue}>{metrics.patternsCount}</Text>
                            <Text style={hubLocal.kpiLabel}>PATRONES EN BANCO</Text>
                            <Text style={hubLocal.kpiLink}>Ver archivo →</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[hubLocal.kpiCard, { width: kpiWidth }]}
                            onPress={() => router.push('/(designer)/creations')}
                            activeOpacity={0.84}
                        >
                            <Text style={hubLocal.kpiValue}>{metrics.creationsWithCadCount}</Text>
                            <Text style={hubLocal.kpiLabel}>CREACIONES CON CAD</Text>
                            <Text style={hubLocal.kpiLink}>Ir a M03 →</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[hubLocal.kpiCard, { width: kpiWidth }]}
                            onPress={onNavigateMeasurements}
                            activeOpacity={0.84}
                        >
                            <Text style={hubLocal.kpiValue}>{metrics.sessionsCount}</Text>
                            <Text style={hubLocal.kpiLabel}>SESIONES ANATÓMICAS</Text>
                            <Text style={hubLocal.kpiLink}>Ir a Medidas →</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                hubLocal.kpiCard,
                                { width: kpiWidth },
                                metrics.openFittingAlerts > 0 && hubLocal.kpiCardAlert,
                            ]}
                            onPress={() => router.push('/(designer)/fittings')}
                            activeOpacity={0.84}
                        >
                            <Text
                                style={[
                                    hubLocal.kpiValue,
                                    metrics.openFittingAlerts > 0 && { color: '#FF9E9E' },
                                ]}
                            >
                                {metrics.openFittingAlerts}
                            </Text>
                            <Text style={hubLocal.kpiLabel}>AJUSTES FITTING (M06)</Text>
                            <Text style={hubLocal.kpiLink}>Ir a M06 →</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <View
                    style={[
                        hubLocal.heroImageFrame,
                        isHeroStacked ? hubLocal.heroImageFrameStacked : hubLocal.heroImageFrameSide,
                    ]}
                >
                    <Image
                        source={PATTERN_HERO_IMAGE}
                        style={styles.hubHeroImage}
                        resizeMode="cover"
                    />
                    <View style={styles.hubHeroImageOverlay} />
                    <View style={styles.hubHeroImageCaption}>
                        <Text style={styles.hubHeroImageCaptionEyebrow}>MESA DE CORTE & MODELADO CAD</Text>
                        <Text style={styles.hubHeroImageCaptionTitle}>
                            Estudio de Patronaje de Alta Costura
                        </Text>
                    </View>
                </View>
            </View>

            {/* 2. ACCESO RÁPIDO: RETOMAR ÚLTIMO TRABAJO */}
            {metrics.latestExecution && (
                <View style={hubLocal.resumeBanner}>
                    <View style={hubLocal.resumeTextCol}>
                        <View style={hubLocal.resumeEyebrowRow}>
                            <Text style={hubLocal.resumeEyebrow}>✦ ACTIVIDAD RECIENTE EN TALLER CAD</Text>
                            {latestStatusMeta && (
                                <View
                                    style={[
                                        hubLocal.resumeStatusPill,
                                        {
                                            backgroundColor: latestStatusMeta.bg,
                                            borderColor: latestStatusMeta.border,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            hubLocal.resumeStatusText,
                                            { color: latestStatusMeta.text },
                                        ]}
                                    >
                                        {metrics.latestExecution.version_label
                                            ? `${metrics.latestExecution.version_label} · `
                                            : ''}
                                        {latestStatusMeta.label}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <Text style={hubLocal.resumeTitle}>
                            {latestDisplayTitle}
                            {metrics.latestExecution.clientName
                                ? ` · ${metrics.latestExecution.clientName}`
                                : ''}
                        </Text>
                        <Text style={hubLocal.resumeMeta}>
                            Última corrida paramétrica registrada el{' '}
                            {metrics.latestExecution.created_at.slice(0, 10)}
                        </Text>
                    </View>

                    <View style={hubLocal.resumeActionsRow}>
                        {metrics.latestExecution.creation_id && (
                            <TouchableOpacity
                                style={hubLocal.resumeSecondaryBtn}
                                onPress={() =>
                                    router.push({
                                        pathname: '/(designer)/creations',
                                        params: {
                                            creation_id: metrics.latestExecution?.creation_id || '',
                                            returnTo: '/(designer)/patterns?workflow=hub',
                                            returnLabel: '← Volver a Módulo 02',
                                        },
                                    })
                                }
                                activeOpacity={0.85}
                            >
                                <Text style={hubLocal.resumeSecondaryBtnText}>Ver Creación (M03)</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={hubLocal.resumeSecondaryBtn}
                            onPress={() => router.push('/(designer)/pattern-bank')}
                            activeOpacity={0.85}
                        >
                            <Text style={hubLocal.resumeSecondaryBtnText}>📚 Ver Banco CAD</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={hubLocal.resumePrimaryBtn}
                            onPress={handleOpenLatestInCad}
                            activeOpacity={0.85}
                        >
                            <Text style={hubLocal.resumePrimaryBtnText}>Abrir en Mesa CAD →</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* 3. EXPERIENCIAS PRINCIPALES DE PATRONAJE (01–03 SIMÉTRICO) */}
            <View style={styles.hubSectionHeader}>
                <View style={styles.hubSectionHeaderLine} />
                <View style={styles.hubSectionHeaderContent}>
                    <Text style={styles.hubSectionEyebrow}>ESTUDIO TÉCNICO DE PATRONAJE</Text>
                    <Text style={styles.hubSectionTitle}>Experiencias de Patronaje</Text>
                    <Text style={styles.hubSectionSubtitle}>
                        Selecciona la vía de trabajo para modelar y certificar patrones de alta costura
                    </Text>
                </View>
                <View style={styles.hubSectionHeaderLine} />
            </View>

            <View style={hubLocal.symmetricalGrid}>
                {/* 01 · MIS CLIENTAS */}
                <TouchableOpacity
                    style={[
                        styles.hubCoProtagonistCard,
                        hubLocal.symmetricalCardReset,
                        { width: primaryCardWidth },
                    ]}
                    onPress={onNavigateMeasurements}
                    activeOpacity={0.92}
                >
                    <View style={styles.hubCardImageWrapperProtagonist}>
                        <Image
                            source={PATTERN_CLIENTS_IMAGE}
                            style={styles.hubCardImage}
                            resizeMode="cover"
                        />
                        <View style={styles.hubCardImageOverlay} />
                        <View style={styles.hubCardBadgeFloating}>
                            <Text style={styles.hubCardBadgeFloatingText}>01 · MEDIDAS & ANATOMÍA</Text>
                        </View>
                    </View>

                    <View style={styles.hubCoProtagonistCardBody}>
                        <View>
                            <View style={styles.hubProtagonistEyebrowRow}>
                                <Text style={styles.hubPrimaryCardEyebrow}>01 · MEDIDAS & SESIONES</Text>
                                <View style={styles.hubCoutureTag}>
                                    <Text style={styles.hubCoutureTagText}>MEDIDAS</Text>
                                </View>
                            </View>
                            <Text style={styles.hubCoProtagonistCardTitle}>Gestión de Medidas y Sesiones Corporales</Text>
                            <Text style={styles.hubCoProtagonistCardSub}>
                                Gestiona medidas y sesiones corporales.
                            </Text>
                            <Text style={styles.hubCoProtagonistCardDesc}>
                                Consulta, registra y rectifica las cotas anatómicas de tus clientas para
                                alimentar el motor paramétrico.
                            </Text>
                        </View>
                    </View>

                    <View style={styles.hubCoProtagonistCardFooter}>
                        <View style={styles.hubCoProtagonistActionBtn}>
                            <Text style={styles.hubCoProtagonistActionBtnText}>ENTRAR AL REGISTRO →</Text>
                        </View>
                    </View>
                </TouchableOpacity>

                {/* 02 · PATRONAJE DIRECTO (PROTAGONISTA) */}
                <TouchableOpacity
                    style={[
                        styles.hubProtagonistCard,
                        hubLocal.symmetricalCardReset,
                        { width: primaryCardWidth },
                    ]}
                    onPress={onNavigateDirectPattern}
                    activeOpacity={0.92}
                >
                    <View style={styles.hubCardImageWrapperProtagonist}>
                        <Image
                            source={PATTERN_DIRECT_IMAGE}
                            style={styles.hubCardImage}
                            resizeMode="cover"
                        />
                        <View style={styles.hubProtagonistImageOverlay} />
                        <View style={styles.hubProtagonistBadgeFloating}>
                            <Text style={styles.hubProtagonistBadgeFloatingText}>
                                ★ EXPERIENCIA PROTAGONISTA · ALTA COSTURA
                            </Text>
                        </View>
                    </View>

                    <View style={styles.hubProtagonistCardBody}>
                        <View>
                            <View style={styles.hubProtagonistEyebrowRow}>
                                <Text style={styles.hubProtagonistEyebrow}>02 · PATRONAJE DIRECTO</Text>
                                <View style={styles.hubCoutureTag}>
                                    <Text style={styles.hubCoutureTagText}>DIRECTO A CAD</Text>
                                </View>
                            </View>
                            <Text style={styles.hubProtagonistCardTitle}>Patronaje Directo</Text>
                            <Text style={styles.hubProtagonistCardSub}>
                                Crea un patrón desde una clienta, sus medidas y una prenda.
                            </Text>
                            <Text style={styles.hubProtagonistCardDesc}>
                                Transforma de inmediato las medidas tomadas en el maniquí o clienta en un
                                patrón técnico calibrado, sin requerir ficha previa de Creación.
                            </Text>
                        </View>
                    </View>

                    <View style={styles.hubProtagonistCardFooter}>
                        <View style={styles.hubProtagonistActionBtn}>
                            <Text style={styles.hubProtagonistActionBtnText}>
                                ABRIR MOTOR DE PATRONAJE →
                            </Text>
                        </View>
                    </View>
                </TouchableOpacity>

                {/* 03 · PATRONES DE CREACIONES */}
                <TouchableOpacity
                    style={[
                        styles.hubCoProtagonistCard,
                        hubLocal.symmetricalCardReset,
                        { width: isTabletTwoCol ? '100%' : primaryCardWidth },
                    ]}
                    onPress={onNavigateCreationPattern}
                    activeOpacity={0.92}
                >
                    <View style={styles.hubCardImageWrapperProtagonist}>
                        <Image
                            source={PATTERN_CREATIONS_IMAGE}
                            style={styles.hubCardImage}
                            resizeMode="cover"
                        />
                        <View style={styles.hubCardImageOverlay} />
                        <View style={styles.hubCardBadgeFloating}>
                            <Text style={styles.hubCardBadgeFloatingText}>03 · CREACIONES & FITTINGS</Text>
                        </View>
                    </View>

                    <View style={styles.hubCoProtagonistCardBody}>
                        <View>
                            <View style={styles.hubProtagonistEyebrowRow}>
                                <Text style={styles.hubPrimaryCardEyebrow}>03 · PATRONES DE CREACIONES</Text>
                                <View style={styles.hubCoutureTag}>
                                    <Text style={styles.hubCoutureTagText}>VINCULADO</Text>
                                </View>
                            </View>
                            <Text style={styles.hubCoProtagonistCardTitle}>Patrones de Creaciones</Text>
                            <Text style={styles.hubCoProtagonistCardSub}>
                                Construye patrones vinculados a encargos (M03).
                            </Text>
                            <Text style={styles.hubCoProtagonistCardDesc}>
                                Conecta automáticamente referencias de Moodboard (M04), trazabilidad de
                                versiones y ajustes de Fitting (M06).
                            </Text>
                        </View>
                    </View>

                    <View style={styles.hubCoProtagonistCardFooter}>
                        <View style={styles.hubCoProtagonistActionBtn}>
                            <Text style={styles.hubCoProtagonistActionBtnText}>
                                CONSTRUIR PATRÓN DE CREACIÓN →
                            </Text>
                        </View>
                    </View>
                </TouchableOpacity>
            </View>

            {/* 4. ARCHIVO CENTRAL & EXPERIMENTACIÓN CAD (04–05 SIMÉTRICO) */}
            <View style={styles.hubSecondaryHeaderRow}>
                <View style={styles.hubSecondaryDivider} />
                <Text style={styles.hubSecondarySectionTitle}>
                    ARCHIVO CENTRAL & EXPERIMENTACIÓN CAD
                </Text>
                <View style={styles.hubSecondaryDivider} />
            </View>

            <View style={hubLocal.symmetricalGrid}>
                <TouchableOpacity
                    style={[
                        styles.hubSecondaryCard,
                        hubLocal.symmetricalCardReset,
                        { width: secondaryCardWidth },
                    ]}
                    onPress={() => router.push('/(designer)/pattern-bank')}
                    activeOpacity={0.92}
                >
                    <View style={styles.hubSecondaryCardImageWrapper}>
                        <Image
                            source={PATTERN_ARCHIVE_IMAGE}
                            style={styles.hubSecondaryCardImage}
                            resizeMode="cover"
                        />
                        <View style={styles.hubCardImageOverlay} />
                        <View style={styles.hubArchivePill}>
                            <Text style={styles.hubArchivePillText}>04 · ARCHIVO CENTRAL CAD</Text>
                        </View>
                    </View>

                    <View style={styles.hubSecondaryCardBody}>
                        <View>
                            <Text style={styles.hubSecondaryCardEyebrow}>04 · BANCO DE PATRONES</Text>
                            <Text style={styles.hubSecondaryCardTitle}>Banco de Patrones</Text>
                            <Text style={styles.hubSecondaryCardSub}>
                                Tu biblioteca técnica de patrones, versiones y trazabilidad.
                            </Text>
                            <Text style={styles.hubSecondaryCardDesc}>
                                Historial centralizado y linaje técnico de todas las ejecuciones (Creaciones,
                                Directos y Libres) con certificación C13.
                            </Text>
                        </View>
                    </View>

                    <View style={styles.hubSecondaryCardFooter}>
                        <View style={styles.hubCardSecondaryActionBtn}>
                            <Text style={styles.hubCardSecondaryActionBtnText}>Abrir Banco →</Text>
                        </View>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[
                        styles.hubSecondaryCard,
                        hubLocal.symmetricalCardReset,
                        { width: secondaryCardWidth },
                    ]}
                    onPress={onNavigateFreePattern}
                    activeOpacity={0.92}
                >
                    <View style={styles.hubSecondaryCardImageWrapper}>
                        <Image
                            source={PATTERN_FREE_IMAGE}
                            style={styles.hubSecondaryCardImage}
                            resizeMode="cover"
                        />
                        <View style={styles.hubCardImageOverlay} />
                        <View style={styles.hubArchivePill}>
                            <Text style={styles.hubArchivePillText}>05 · EXPERIMENTACIÓN LIBRE</Text>
                        </View>
                    </View>

                    <View style={styles.hubSecondaryCardBody}>
                        <View>
                            <Text style={styles.hubSecondaryCardEyebrow}>05 · PATRÓN LIBRE</Text>
                            <Text style={styles.hubSecondaryCardTitle}>Patrón Libre</Text>
                            <Text style={styles.hubSecondaryCardSub}>
                                Crea patrones sin clienta ni Creación.
                            </Text>
                            <Text style={styles.hubSecondaryCardDesc}>
                                Genera moldes base, realiza pruebas técnicas y experimenta con tallas de
                                referencia sin vincular datos de clientas.
                            </Text>
                        </View>
                    </View>

                    <View style={styles.hubSecondaryCardFooter}>
                        <View style={styles.hubCardSecondaryActionBtn}>
                            <Text style={styles.hubCardSecondaryActionBtnText}>Iniciar Patrón Libre →</Text>
                        </View>
                    </View>
                </TouchableOpacity>
            </View>

            {/* 5. ECOSISTEMA E INTEGRACIONES DEL ATELIER */}
            <View style={hubLocal.ecosystemCard}>
                <View style={{ marginBottom: 14 }}>
                    <Text style={hubLocal.ecosystemEyebrow}>✦ ECOSISTEMA INTEGRADO DEL ATELIER</Text>
                    <Text style={hubLocal.ecosystemTitle}>Herramientas Conectadas al Motor CAD</Text>
                    <Text style={hubLocal.ecosystemSub}>
                        Accede directamente al estudio 3D, pruebas físicas de calce, biblioteca de diseño o
                        expedientes de clientas.
                    </Text>
                </View>

                <View style={hubLocal.ecosystemGrid}>
                    <TouchableOpacity
                        style={[hubLocal.ecoTile, { width: ecoTileWidth }]}
                        onPress={() => router.push('/mannequin-preview')}
                        activeOpacity={0.85}
                    >
                        <Text style={hubLocal.ecoTag}>VISUALIZADOR 3D</Text>
                        <Text style={hubLocal.ecoTitle}>Maniquí 3D Sartorial</Text>
                        <Text style={hubLocal.ecoDesc}>
                            Deformación paramétrica 360° sobre medidas anatómicas reales.
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[hubLocal.ecoTile, { width: ecoTileWidth }]}
                        onPress={() => router.push('/(designer)/fittings')}
                        activeOpacity={0.85}
                    >
                        <Text style={hubLocal.ecoTag}>MÓDULO 06 · CALCE</Text>
                        <Text style={hubLocal.ecoTitle}>Fitting & Ajustes</Text>
                        <Text style={hubLocal.ecoDesc}>
                            Bandeja de pruebas físicas, deltas mm y ceremonial de entrega.
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[hubLocal.ecoTile, { width: ecoTileWidth }]}
                        onPress={() => router.push('/(designer)/library')}
                        activeOpacity={0.85}
                    >
                        <Text style={hubLocal.ecoTag}>MÓDULO 04 · DISEÑO</Text>
                        <Text style={hubLocal.ecoTitle}>Biblioteca & Siluetas</Text>
                        <Text style={hubLocal.ecoDesc}>
                            Guía de siluetas, escotes, mangas y armonías de firma.
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[hubLocal.ecoTile, { width: ecoTileWidth }]}
                        onPress={() => router.push('/(designer)/clients')}
                        activeOpacity={0.85}
                    >
                        <Text style={hubLocal.ecoTag}>MÓDULO 01 · CLIENTAS</Text>
                        <Text style={hubLocal.ecoTitle}>Directorio de Clientas</Text>
                        <Text style={hubLocal.ecoDesc}>
                            Expedientes corporales, historial de sesiones y encargos.
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
};

const hubLocal = StyleSheet.create({
    heroObsidianCard: {
        flexDirection: 'row',
        backgroundColor: '#171411',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.42)',
        marginBottom: 24,
        overflow: 'hidden',
    },
    heroObsidianCardStacked: {
        flexDirection: 'column',
    },
    heroObsidianContent: {
        flex: 1.25,
        padding: 28,
        justifyContent: 'center',
    },
    heroObsidianContentMobile: {
        padding: 18,
    },
    heroStar: {
        fontSize: 12,
        color: '#C8A870',
    },
    heroEyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.8,
        color: '#C8A870',
    },
    heroTag: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 4,
        backgroundColor: 'rgba(200, 168, 112, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.38)',
    },
    heroTagText: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.8,
        color: '#EAD6B2',
    },
    heroTitle: {
        fontSize: 34,
        fontWeight: '700',
        fontFamily: typography.serif,
        color: '#FBF8F3',
        lineHeight: 40,
        marginBottom: 10,
    },
    heroTitleMobile: {
        fontSize: 27,
        lineHeight: 33,
    },
    heroSubtitle: {
        fontSize: 15,
        color: '#E5D8C5',
        lineHeight: 22,
        marginBottom: 8,
        maxWidth: 560,
    },
    heroDescription: {
        fontSize: 12,
        color: '#BFB2A3',
        lineHeight: 18,
        marginBottom: 18,
        maxWidth: 560,
    },
    heroImageFrame: {
        position: 'relative',
        backgroundColor: '#171411',
    },
    heroImageFrameSide: {
        flex: 0.9,
        minHeight: 310,
    },
    heroImageFrameStacked: {
        width: '100%',
        height: 220,
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 10,
        marginTop: 6,
    },
    kpiCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.28)',
        borderRadius: 10,
        paddingVertical: 11,
        paddingHorizontal: 12,
        minHeight: 88,
        justifyContent: 'space-between',
    },
    kpiCardAlert: {
        backgroundColor: 'rgba(165, 34, 44, 0.22)',
        borderColor: 'rgba(255, 155, 165, 0.5)',
    },
    kpiValue: {
        fontFamily: typography.serif,
        fontSize: 24,
        fontWeight: '700',
        color: '#FBF8F3',
    },
    kpiLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.7,
        color: '#D5C7B2',
        marginTop: 2,
    },
    kpiLink: {
        fontSize: 10,
        fontWeight: '700',
        color: '#C8A870',
        marginTop: 6,
    },
    resumeBanner: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DECBA8',
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
    },
    resumeTextCol: {
        flex: 1,
        minWidth: 230,
        gap: 4,
    },
    resumeEyebrowRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    resumeEyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#8D6A35',
    },
    resumeStatusPill: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 5,
        borderWidth: 1,
    },
    resumeStatusText: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.6,
    },
    resumeTitle: {
        fontFamily: typography.serif,
        fontSize: 18,
        fontWeight: '700',
        color: '#171411',
    },
    resumeMeta: {
        fontSize: 12,
        color: '#6E6359',
    },
    resumeActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        maxWidth: '100%',
    },
    resumePrimaryBtn: {
        backgroundColor: '#171411',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#C8A870',
    },
    resumePrimaryBtnText: {
        color: '#FBF8F3',
        fontSize: 12,
        fontWeight: '700',
    },
    resumeSecondaryBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#D6C6B2',
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 8,
    },
    resumeSecondaryBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '600',
    },
    symmetricalGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 16,
        marginBottom: 32,
        width: '100%',
    },
    symmetricalCardReset: {
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto',
        minWidth: 0,
    },
    ecosystemCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E3D7C3',
        borderRadius: 14,
        padding: 20,
        marginTop: 4,
    },
    ecosystemEyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#8D6A35',
    },
    ecosystemTitle: {
        fontFamily: typography.serif,
        fontSize: 19,
        fontWeight: '700',
        color: '#171411',
        marginTop: 4,
    },
    ecosystemSub: {
        fontSize: 12,
        color: '#6E6359',
        marginTop: 4,
    },
    ecosystemGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 10,
    },
    ecoTile: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 10,
        padding: 14,
        minHeight: 106,
    },
    ecoTag: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.8,
        color: '#8D6A35',
    },
    ecoTitle: {
        fontFamily: typography.serif,
        fontSize: 15,
        fontWeight: '700',
        color: '#171411',
        marginTop: 4,
    },
    ecoDesc: {
        fontSize: 11,
        color: '#6E6359',
        marginTop: 4,
        lineHeight: 16,
    },
});
