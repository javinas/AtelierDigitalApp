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
import { styles } from './patternModuleStyles';

const PATTERN_HERO_IMAGE = require('../../../assets/service_couture.jpg');
const PATTERN_CLIENTS_IMAGE = require('../../../assets/patterns/pattern_clients.jpg');
const PATTERN_DIRECT_IMAGE = require('../../../assets/patterns/pattern_direct.jpg');
const PATTERN_CREATIONS_IMAGE = require('../../../assets/patterns/pattern_creations.jpg');
const PATTERN_ARCHIVE_IMAGE = require('../../../assets/patterns/pattern_archive.jpg');
const PATTERN_FREE_IMAGE = require('../../../assets/patterns/pattern_free.jpg');

export interface PatternStudioHubProps {
    onNavigateMeasurements: () => void;
    onNavigateDirectPattern: () => void;
    onNavigateCreationPattern: () => void;
    onNavigateFreePattern: () => void;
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
        created_at: string;
        creation_id: string | null;
        clientName: string | null;
        creationName: string | null;
    } | null;
}

export const PatternStudioHub: React.FC<PatternStudioHubProps> = ({
    onNavigateMeasurements,
    onNavigateDirectPattern,
    onNavigateCreationPattern,
    onNavigateFreePattern,
}) => {
    const { width: windowWidth } = useWindowDimensions();
    const isMobile = windowWidth < 720;
    const isTablet = windowWidth >= 720 && windowWidth < 1120;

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
                        .select('id, garment_type, status, created_at, creation_id, client_id')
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
                              created_at: string;
                              creation_id: string | null;
                              client_id: string | null;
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
                              created_at: latestRow.created_at,
                              creation_id: latestRow.creation_id || null,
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

    return (
        <View style={styles.hubContainer}>
            {/* 1. HERO EDITORIAL + 4 KPIs EN VIVO */}
            <View style={[styles.hubHeroCard, (isMobile || isTablet) && styles.hubHeroCardMobile]}>
                <View style={styles.hubHeroContent}>
                    <View style={styles.hubHeroEyebrowRow}>
                        <Text style={styles.hubHeroStar}>✦</Text>
                        <Text style={styles.hubHeroEyebrow}>ATELIER DIGITAL · BY KATHERINE CARROLL</Text>
                        <View style={styles.hubHeroTag}>
                            <Text style={styles.hubHeroTagText}>MÓDULO 02 · PATRONAJE CAD</Text>
                        </View>
                    </View>

                    <Text style={styles.hubHeroTitle}>Del cuerpo al patrón.</Text>
                    <Text style={styles.hubHeroSubtitle}>
                        Precisión anatómica, geometría paramétrica y trazabilidad técnica.
                    </Text>
                    <Text style={styles.hubHeroDescription}>
                        Transforma medidas corporales y referencias de diseño en moldes certificados listos
                        para corte, fitting y exportación vectorial DXF / SVG / PDF.
                    </Text>

                    <View style={hubLocal.kpiGrid}>
                        <View style={hubLocal.kpiCard}>
                            <Text style={hubLocal.kpiValue}>{metrics.patternsCount}</Text>
                            <Text style={hubLocal.kpiLabel}>PATRONES EN BANCO</Text>
                        </View>
                        <View style={hubLocal.kpiCard}>
                            <Text style={hubLocal.kpiValue}>{metrics.creationsWithCadCount}</Text>
                            <Text style={hubLocal.kpiLabel}>CREACIONES CON CAD</Text>
                        </View>
                        <View style={hubLocal.kpiCard}>
                            <Text style={hubLocal.kpiValue}>{metrics.sessionsCount}</Text>
                            <Text style={hubLocal.kpiLabel}>SESIONES ANATÓMICAS</Text>
                        </View>
                        <View
                            style={[
                                hubLocal.kpiCard,
                                metrics.openFittingAlerts > 0 && hubLocal.kpiCardAlert,
                            ]}
                        >
                            <Text
                                style={[
                                    hubLocal.kpiValue,
                                    metrics.openFittingAlerts > 0 && { color: '#9E3B3B' },
                                ]}
                            >
                                {metrics.openFittingAlerts}
                            </Text>
                            <Text style={hubLocal.kpiLabel}>AJUSTES FITTING (M06)</Text>
                        </View>
                    </View>
                </View>

                <View
                    style={[
                        styles.hubHeroImageWrapper,
                        (isMobile || isTablet) && styles.hubHeroImageWrapperMobile,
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
                    <View style={{ flex: 1, minWidth: 220 }}>
                        <Text style={hubLocal.resumeEyebrow}>✦ ACTIVIDAD RECIENTE EN TALLER CAD</Text>
                        <Text style={hubLocal.resumeTitle}>
                            {metrics.latestExecution.creationName ||
                                metrics.latestExecution.garment_type ||
                                'Ejecución CAD reciente'}
                            {metrics.latestExecution.clientName
                                ? ` · ${metrics.latestExecution.clientName}`
                                : ''}
                        </Text>
                        <Text style={hubLocal.resumeMeta}>
                            Estado: {(metrics.latestExecution.status || 'draft').toUpperCase()} · Último registro{' '}
                            {metrics.latestExecution.created_at.slice(0, 10)}
                        </Text>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, maxWidth: '100%' }}>
                        {metrics.latestExecution.creation_id && (
                            <TouchableOpacity
                                style={hubLocal.resumeSecondaryBtn}
                                onPress={() =>
                                    router.push({
                                        pathname: '/(designer)/creations',
                                        params: { creation_id: metrics.latestExecution?.creation_id || '' },
                                    })
                                }
                                activeOpacity={0.85}
                            >
                                <Text style={hubLocal.resumeSecondaryBtnText}>Ver Creación (M03)</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={hubLocal.resumePrimaryBtn}
                            onPress={() => router.push('/(designer)/pattern-bank')}
                            activeOpacity={0.85}
                        >
                            <Text style={hubLocal.resumePrimaryBtnText}>Abrir en Banco CAD →</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* 3. EXPERIENCIAS PRINCIPALES DE PATRONAJE (01–03) */}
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

            <View
                style={[
                    styles.hubCardsGridProtagonists,
                    (isMobile || isTablet) && { flexDirection: 'column' },
                ]}
            >
                {/* 01 · MIS CLIENTAS */}
                <TouchableOpacity
                    style={styles.hubCoProtagonistCard}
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
                        <View style={styles.hubProtagonistEyebrowRow}>
                            <Text style={styles.hubPrimaryCardEyebrow}>01 · MIS CLIENTAS</Text>
                            <View style={styles.hubCoutureTag}>
                                <Text style={styles.hubCoutureTagText}>MEDIDAS</Text>
                            </View>
                        </View>
                        <Text style={styles.hubCoProtagonistCardTitle}>Mis Clientas</Text>
                        <Text style={styles.hubCoProtagonistCardSub}>
                            Gestiona medidas y sesiones corporales.
                        </Text>
                        <Text style={styles.hubCoProtagonistCardDesc}>
                            Consulta, registra y rectifica las cotas anatómicas de tus clientas para
                            alimentar el motor paramétrico.
                        </Text>
                    </View>

                    <View style={styles.hubCoProtagonistCardFooter}>
                        <View style={styles.hubCoProtagonistActionBtn}>
                            <Text style={styles.hubCoProtagonistActionBtnText}>ENTRAR AL REGISTRO →</Text>
                        </View>
                    </View>
                </TouchableOpacity>

                {/* 02 · PATRONAJE DIRECTO (PROTAGONISTA) */}
                <TouchableOpacity
                    style={styles.hubProtagonistCard}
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

                    <View style={styles.hubProtagonistCardFooter}>
                        <View style={styles.hubProtagonistActionBtn}>
                            <Text style={styles.hubProtagonistActionBtnText}>ABRIR MOTOR DE PATRONAJE →</Text>
                        </View>
                    </View>
                </TouchableOpacity>

                {/* 03 · PATRONES DE CREACIONES */}
                <TouchableOpacity
                    style={styles.hubCoProtagonistCard}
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

                    <View style={styles.hubCoProtagonistCardFooter}>
                        <View style={styles.hubCoProtagonistActionBtn}>
                            <Text style={styles.hubCoProtagonistActionBtnText}>
                                CONSTRUIR PATRÓN DE CREACIÓN →
                            </Text>
                        </View>
                    </View>
                </TouchableOpacity>
            </View>

            {/* 4. ARCHIVO CENTRAL & EXPERIMENTACIÓN CAD (04–05) */}
            <View style={styles.hubSecondaryHeaderRow}>
                <View style={styles.hubSecondaryDivider} />
                <Text style={styles.hubSecondarySectionTitle}>
                    ARCHIVO CENTRAL & EXPERIMENTACIÓN CAD
                </Text>
                <View style={styles.hubSecondaryDivider} />
            </View>

            <View
                style={[
                    styles.hubCardsGridSecondary,
                    isMobile && { flexDirection: 'column' },
                ]}
            >
                <TouchableOpacity
                    style={styles.hubSecondaryCard}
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

                    <View style={styles.hubSecondaryCardFooter}>
                        <View style={styles.hubCardSecondaryActionBtn}>
                            <Text style={styles.hubCardSecondaryActionBtnText}>Abrir Banco →</Text>
                        </View>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.hubSecondaryCard}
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
                        style={hubLocal.ecoTile}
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
                        style={hubLocal.ecoTile}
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
                        style={hubLocal.ecoTile}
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
                        style={hubLocal.ecoTile}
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
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 14,
    },
    kpiCard: {
        flexGrow: 1,
        flexBasis: 115,
        minWidth: 112,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 8,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    kpiCardAlert: {
        backgroundColor: '#FAF2F2',
        borderColor: '#E8C5C5',
    },
    kpiValue: {
        fontFamily: 'serif',
        fontSize: 20,
        fontWeight: '700',
        color: '#171411',
    },
    kpiLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.7,
        color: '#766B62',
        marginTop: 2,
    },
    resumeBanner: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DFC9A4',
        borderRadius: 10,
        padding: 16,
        marginBottom: 20,
    },
    resumeEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: '#A78350',
    },
    resumeTitle: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: '#171411',
        marginTop: 2,
    },
    resumeMeta: {
        fontSize: 12,
        color: '#6E6359',
        marginTop: 2,
    },
    resumePrimaryBtn: {
        backgroundColor: '#171411',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 6,
    },
    resumePrimaryBtnText: {
        color: '#FAF8F4',
        fontSize: 12,
        fontWeight: '700',
    },
    resumeSecondaryBtn: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#D6C6B2',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 6,
    },
    resumeSecondaryBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '600',
    },
    ecosystemCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#EBE5DC',
        borderRadius: 12,
        padding: 20,
        marginTop: 8,
    },
    ecosystemEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#A78350',
    },
    ecosystemTitle: {
        fontFamily: 'serif',
        fontSize: 18,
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
        gap: 10,
    },
    ecoTile: {
        flexGrow: 1,
        flexBasis: 210,
        minWidth: 190,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 8,
        padding: 14,
    },
    ecoTag: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: '#A78350',
    },
    ecoTitle: {
        fontFamily: 'serif',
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
