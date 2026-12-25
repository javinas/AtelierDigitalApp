import React, { useEffect, useState } from 'react';
import {
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { useAtelierSettings } from '../../src/context/AtelierSettingsContext';
import { useJournalShowcaseSummary } from '../../src/hooks/useJournalShowcaseSummary';
import { usePendingRegistrationsCount } from '../../src/hooks/usePendingRegistrationsCount';
import { supabase } from '../../src/supabase';
import { colors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';

// Fotografías editoriales únicas por módulo (cero imágenes repetidas)
const HERO_IMAGE = require('../../assets/service_couture.jpg');
const CARD_CLIENTS = require('../../assets/cards/card_clients.jpg');
const CARD_DESIGN = require('../../assets/editorial/legal_atelier_workspace.jpg');
const CARD_CREATIONS = require('../../assets/cards/card_creations.jpg');
const CARD_PATTERNS = require('../../assets/cards/card_patterns.jpg');
const CARD_FABRICS = require('../../assets/cards/card_fabrics.jpg');
const CARD_FITTING = require('../../assets/cards/card_fitting.jpg');
const CARD_FINANCES = require('../../assets/editorial/legal_editorial_archive.jpg');
const CARD_AGENDA = require('../../assets/creation/atelier_clients_satisfaction.jpg');
const CARD_PORTAL = require('../../assets/editorial/legal_privacy_custody.jpg');
const CARD_SECURITY = require('../../assets/cards/card_security.jpg');
const CARD_M11_EXECUTIVE = require('../../assets/cards/card_m11_executive.jpg');
const CARD_M13_ANALYTICS = require('../../assets/cards/card_m13_analytics.jpg');
const CARD_M14_PERSONAL = require('../../assets/cards/card_m14_personal_finance.jpg');
const RUNWAY7_POSTER = require('../../assets/journal/runway7/save-the-date-courtyard.jpg');

interface AtelierPulseSnapshot {
    clientsCount: number | null;
    creationsCount: number | null;
    upcomingAppointmentsCount: number | null;
    pendingPortalInteractionsCount: number | null;
}

interface ModuleCardConfig {
    num: string;
    tag: string;
    title: string;
    tagline: string;
    summary: string;
    cta: string;
    image: any;
    featured?: boolean;
    onPress: () => void;
    secondaryAction?: {
        label: string;
        onPress: () => void;
    };
}

export default function DesignerHomeScreen() {
    const { user, profile, signOut } = useAuth();
    const { publicSettings } = useAtelierSettings();
    const { width } = useWindowDimensions();
    const journalShowcase = useJournalShowcaseSummary();
    const { pendingCount: pendingRegistrationsCount } = usePendingRegistrationsCount();

    const [pulse, setPulse] = useState<AtelierPulseSnapshot>({
        clientsCount: null,
        creationsCount: null,
        upcomingAppointmentsCount: null,
        pendingPortalInteractionsCount: null,
    });

    useEffect(() => {
        let active = true;

        const loadAtelierPulse = async () => {
            try {
                const nowIso = new Date().toISOString();
                const [clientsRes, creationsRes, apptsRes, p4Res] = await Promise.all([
                    supabase.from('clients').select('id', { count: 'exact', head: true }),
                    supabase.from('creations').select('id', { count: 'exact', head: true }),
                    supabase
                        .from('atelier_appointments')
                        .select('id', { count: 'exact', head: true })
                        .gte('starts_at', nowIso)
                        .neq('status', 'cancelled'),
                    supabase
                        .from('client_portal_interactions')
                        .select('id', { count: 'exact', head: true })
                        .eq('status', 'pending_review'),
                ]);

                if (!active) return;
                setPulse({
                    clientsCount: typeof clientsRes.count === 'number' ? clientsRes.count : null,
                    creationsCount: typeof creationsRes.count === 'number' ? creationsRes.count : null,
                    upcomingAppointmentsCount:
                        typeof apptsRes.count === 'number' ? apptsRes.count : null,
                    pendingPortalInteractionsCount:
                        !p4Res.error && typeof p4Res.count === 'number' ? p4Res.count : 0,
                });
            } catch {
                // Degradación silenciosa sin afectar la experiencia visual
            }
        };

        void loadAtelierPulse();
        return () => {
            active = false;
        };
    }, []);

    const handleSignOut = async () => {
        await signOut();
    };

    const displayName = profile?.full_name || user?.user_metadata?.full_name || 'Diseñadora';
    const displayEmail = profile?.email || user?.email || '';

    const isMobile = width < 720;
    const isTablet = width >= 720 && width < 1120;
    const isDesktop = width >= 1120;

    const gridFourStyle = [
        styles.workGrid,
        Platform.OS === 'web' &&
            ({
                display: 'grid',
                gridTemplateColumns: isDesktop
                    ? 'repeat(4, minmax(0, 1fr))'
                    : isTablet
                    ? 'repeat(2, minmax(0, 1fr))'
                    : '1fr',
                gap: 20,
                alignItems: 'stretch',
            } as any),
    ];

    const gridTwoStyle = [
        styles.twoColGrid,
        Platform.OS === 'web' &&
            ({
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                gap: 20,
                alignItems: 'stretch',
            } as any),
    ];

    const gridThreeStyle = [
        styles.twoColGrid,
        styles.threeColGridMargin,
        Platform.OS === 'web' &&
            ({
                display: 'grid',
                gridTemplateColumns: isDesktop
                    ? 'repeat(3, minmax(0, 1fr))'
                    : isTablet
                    ? 'repeat(2, minmax(0, 1fr))'
                    : '1fr',
                gap: 20,
                alignItems: 'stretch',
            } as any),
    ];

    const pulseGridStyle = [
        styles.pulseGrid,
        Platform.OS === 'web' &&
            ({
                display: 'grid',
                gridTemplateColumns: isDesktop
                    ? 'repeat(4, minmax(0, 1fr))'
                    : isTablet
                    ? 'repeat(2, minmax(0, 1fr))'
                    : 'repeat(2, minmax(0, 1fr))',
                gap: 14,
            } as any),
    ];

    const creationDesignModules: ModuleCardConfig[] = [
        {
            num: '01',
            tag: 'M01 · EXPEDIENTES & MEDIDAS',
            title: 'CLIENTAS',
            tagline: '“Conoce sus medidas, preferencias e historia.”',
            summary:
                'Directorio confidencial, toma histórica de medidas anatómicas en cm, grupos, jornadas rápidas y acceso al Portal M09.',
            cta: 'ABRIR CLIENTAS',
            image: CARD_CLIENTS,
            onPress: () => router.push('/(designer)/clients'),
        },
        {
            num: '02',
            tag: 'M02 · MOTOR PARAMÉTRICO CAD',
            title: 'PATRONAJE CAD',
            tagline: '“Precisión matemática para cada silueta.”',
            summary:
                'Trazado paramétrico a medida, auditoría técnica de 11 criterios, linaje histórico y exportación lista para mesa de corte (DXF/SVG/PDF).',
            cta: 'ABRIR PATRONAJE',
            image: CARD_PATTERNS,
            featured: true,
            onPress: () =>
                router.push({ pathname: '/(designer)/patterns', params: { workflow: 'hub' } }),
            secondaryAction: {
                label: '✦ Banco de Patrones CAD →',
                onPress: () => router.push('/(designer)/pattern-bank'),
            },
        },
        {
            num: '03',
            tag: 'M03 · COTIZACIONES A4 & TALLER',
            title: 'CREACIONES',
            tagline: '“Convierte una idea en una prenda única.”',
            summary:
                'Encargos a medida, propuestas textiles, cotizaciones A4 con numeración atómica (COT/PRJ) y seguimiento de 8 etapas.',
            cta: 'EXPLORAR CREACIONES',
            image: CARD_CREATIONS,
            onPress: () => router.push('/(designer)/creations'),
        },
        {
            num: '04',
            tag: 'M04 · BIBLIOTECA DE AUTOR',
            title: 'DISEÑO & MOODBOARD',
            tagline: '“Da forma al concepto antes del primer trazo.”',
            summary:
                'Tableros conceptuales por creación, arquitectura de siluetas, armonías cromáticas de firma y archivo permanente de autor.',
            cta: 'ABRIR BIBLIOTECA',
            image: CARD_DESIGN,
            onPress: () => router.push('/(designer)/library'),
        },
    ];

    const operationModules: ModuleCardConfig[] = [
        {
            num: '05',
            tag: 'M05 · PROVEEDORES, STOCK & TRM',
            title: 'MATERIALES & TELAS',
            tagline: '“La nobleza del textil define la caída.”',
            summary:
                'Catálogo visual de telas e insumos, proveedores de confianza, bitácora de inventario, selector visual de color y TRM oficial en vivo.',
            cta: 'ABRIR MATERIALES',
            image: CARD_FABRICS,
            onPress: () => router.push('/(designer)/materials'),
        },
        {
            num: '06',
            tag: 'M06 · CALCE & ENTREGA SOLEMNE',
            title: 'PRUEBAS & AJUSTES',
            tagline: '“Cada alfiler perfecciona la silueta final.”',
            summary:
                'Bandeja transversal de rondas de prueba sobre glasilla, ajustes en mm, enlace CAD y ceremonial de entrega con checklist configurable.',
            cta: 'ABRIR PRUEBAS',
            image: CARD_FITTING,
            onPress: () => router.push('/(designer)/fittings'),
        },
        {
            num: '07',
            tag: 'M07 · RECAUDOS & COSTOS COP/USD',
            title: 'FINANZAS DEL ATELIER',
            tagline: '“Claridad económica al servicio del arte.”',
            summary:
                'Anticipos del 50 %, abonos, cartera por cobrar, gastos de taller bimoneda con TRM referencial visual y paz y salvo de entrega.',
            cta: 'ABRIR FINANZAS',
            image: CARD_FINANCES,
            onPress: () => router.push('/(designer)/finances'),
        },
        {
            num: '08',
            tag: 'M08 · CITAS & CALENDARIOS',
            title: 'AGENDA UNIFICADA',
            tagline: '“Cada encuentro en el atelier, sin traslapes.”',
            summary:
                'Vistas Día, Semana y Mes en hora Colombia (-05:00), prevención de choques y exportación editorial A4, Excel y calendarios (.ics).',
            cta: 'ABRIR AGENDA',
            image: CARD_AGENDA,
            onPress: () => router.push('/(designer)/agenda'),
        },
    ];

    const renderModuleCard = (mod: ModuleCardConfig) => (
        <View
            key={mod.num}
            style={[
                styles.experienceCard,
                mod.featured && styles.experienceCardFeatured,
                isDesktop ? styles.colFourth : isTablet ? styles.colHalf : styles.colFull,
            ]}
        >
            <TouchableOpacity
                onPress={mod.onPress}
                activeOpacity={0.9}
                style={styles.experienceImageWrapper}
                accessibilityLabel={`Abrir ${mod.title}`}
            >
                <Image source={mod.image} style={styles.experienceImage} resizeMode="cover" />
                <View style={styles.experienceImageDimmer} />
                <View
                    style={[
                        styles.experienceTag,
                        mod.featured && styles.experienceTagFeatured,
                    ]}
                >
                    <Text
                        style={[
                            styles.experienceTagText,
                            mod.featured && styles.experienceTagTextFeatured,
                        ]}
                    >
                        {mod.tag}
                    </Text>
                </View>
            </TouchableOpacity>

            <View style={styles.experienceBody}>
                <View style={styles.experienceTextTop}>
                    <View style={styles.cardWatermarkRow}>
                        <Text
                            style={[
                                styles.cardWatermarkText,
                                mod.featured && styles.cardWatermarkFeatured,
                            ]}
                        >
                            {mod.num}
                        </Text>
                    </View>
                    <Text style={styles.experienceTitle}>{mod.title}</Text>
                    <Text style={styles.experienceTagline}>{mod.tagline}</Text>
                    <Text style={styles.experienceSummary}>{mod.summary}</Text>
                </View>

                <View style={styles.experienceCardFooterGroup}>
                    <TouchableOpacity
                        onPress={mod.onPress}
                        style={[
                            styles.experienceButton,
                            mod.featured && styles.experienceButtonFeatured,
                        ]}
                        activeOpacity={0.88}
                        accessibilityLabel={mod.cta}
                    >
                        <Text
                            style={[
                                styles.experienceButtonText,
                                mod.featured && styles.experienceButtonTextFeatured,
                            ]}
                        >
                            {mod.cta}
                        </Text>
                        <Text
                            style={[
                                styles.experienceButtonArrow,
                                mod.featured && styles.experienceButtonTextFeatured,
                            ]}
                        >
                            →
                        </Text>
                    </TouchableOpacity>

                    {mod.secondaryAction ? (
                        <TouchableOpacity
                            onPress={mod.secondaryAction.onPress}
                            style={styles.experienceSecondaryButton}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.experienceSecondaryButtonText}>
                                {mod.secondaryAction.label}
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            </View>
        </View>
    );

    const pendingP4 = pulse.pendingPortalInteractionsCount ?? 0;

    return (
        <View style={styles.container}>
            <StatusBar style="dark" />

            {/* ============================================================== */}
            {/* 1. HEADER EDITORIAL — Entrada Digital de la Casa de Autor       */}
            {/* ============================================================== */}
            <View style={styles.headerWrapper} accessibilityRole="header">
                <View style={[styles.headerInner, isMobile && styles.headerInnerMobile]}>
                    <View style={[styles.headerTopRow, isMobile && styles.headerTopRowMobile]}>
                        <View style={styles.brandBox}>
                            <View style={styles.monogramRow}>
                                <Text style={styles.goldStar}>✦</Text>
                                <Text style={styles.brandEyebrow}>
                                    {publicSettings.commercial_name.toUpperCase()}
                                </Text>
                            </View>
                            <Text style={styles.brandTitle}>ATELIER DIGITAL</Text>
                            <Text style={styles.brandSubtitle}>
                                Atelier de Autor · Alta Costura & Sastrería
                            </Text>
                        </View>

                        <View style={[styles.userSection, isMobile && styles.userSectionMobile]}>
                            <View style={styles.userProfileInfo}>
                                <View style={styles.avatarCircle}>
                                    <Text style={styles.avatarText}>
                                        {displayName.charAt(0).toUpperCase()}
                                    </Text>
                                </View>
                                <View style={styles.userTextCol}>
                                    <View style={styles.rolePill}>
                                        <Text style={styles.rolePillText}>DISEÑADORA</Text>
                                    </View>
                                    <Text style={styles.userName} numberOfLines={1}>
                                        {displayName}
                                    </Text>
                                    {displayEmail ? (
                                        <Text style={styles.userEmail} numberOfLines={1}>
                                            {displayEmail}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                        </View>
                    </View>

                    <View style={styles.headerActions}>
                        <View style={styles.headerNavGroup}>
                            <TouchableOpacity
                                style={styles.journalHeaderBtn}
                                onPress={() => router.push('/(designer)/journal-studio' as any)}
                                activeOpacity={0.85}
                                accessibilityLabel="Administrar The Journal, eventos y prensa"
                            >
                                <Text style={styles.journalHeaderBtnText}>✦ The Journal</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.journalHeaderBtn}
                                onPress={() => router.push('/(designer)/brand-archive' as any)}
                                activeOpacity={0.85}
                                accessibilityLabel="Abrir Archivo Histórico By Katherine Carroll"
                            >
                                <Text style={styles.journalHeaderBtnText}>🏛 Archivo Histórico</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.analyticsHeaderBtn}
                                onPress={() => router.push('/(designer)/executive-dashboard' as any)}
                                activeOpacity={0.85}
                                accessibilityLabel="Abrir Módulo 11 Tablero Ejecutivo e Integraciones"
                            >
                                <Text style={styles.analyticsHeaderBtnText}>✦ Ejecutivo M11</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.analyticsHeaderBtn}
                                onPress={() => router.push('/(designer)/analytics' as any)}
                                activeOpacity={0.85}
                                accessibilityLabel="Abrir Módulo 13 de Analítica Web y Marketing"
                            >
                                <Text style={styles.analyticsHeaderBtnText}>📊 Analítica M13</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.analyticsHeaderBtn}
                                onPress={() => router.push('/(designer)/personal-finance' as any)}
                                activeOpacity={0.85}
                                accessibilityLabel="Abrir Módulo 14 de Finanzas Personales"
                            >
                                <Text style={styles.analyticsHeaderBtnText}>💼 Finanzas M14</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.analyticsHeaderBtn}
                                onPress={() => router.push('/(designer)/campaigns' as any)}
                                activeOpacity={0.85}
                                accessibilityLabel="Abrir Módulo 15 de Campañas y Boletines"
                            >
                                <Text style={styles.analyticsHeaderBtnText}>✉ Campañas M15</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.publicNavBtn}
                                onPress={() => router.push('/inicio' as any)}
                                activeOpacity={0.85}
                                accessibilityLabel="Ir a la Landing Page pública"
                            >
                                <Text style={styles.publicNavBtnText}>🌐 Web Pública ↗</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.publicNavBtn}
                                onPress={() =>
                                    router.push({
                                        pathname: '/legado' as any,
                                        params: {
                                            returnTo: '/(designer)',
                                            returnLabel: '← Volver al Atelier',
                                        },
                                    })
                                }
                                activeOpacity={0.85}
                                accessibilityLabel="Abrir página pública de Legado e Historia"
                            >
                                <Text style={styles.publicNavBtnText}>✦ Legado</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.accountActionsRow}>
                            <TouchableOpacity
                                style={styles.settingsButton}
                                onPress={() => router.push('/(designer)/settings')}
                                activeOpacity={0.8}
                                accessibilityLabel="Abrir configuración del atelier"
                            >
                                <Text style={styles.settingsButtonText}>⚙ Configuración</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.signOutButton}
                                onPress={handleSignOut}
                                activeOpacity={0.8}
                                accessibilityLabel="Cerrar sesión"
                            >
                                <Text style={styles.signOutButtonText}>⎋ Cerrar Sesión</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* ============================================================== */}
                {/* 2. HERO PRINCIPAL ASIMÉTRICO — Lujo, Autoría & Alta Costura    */}
                {/* ============================================================== */}
                <View style={styles.heroCard}>
                    <View style={[styles.heroLayout, isMobile && styles.heroLayoutMobile]}>
                        <View style={[styles.heroTextCol, isMobile && styles.heroTextColMobile]}>
                            <View style={styles.heroPrebadge}>
                                <Text style={styles.heroPrebadgeStar}>✦</Text>
                                <Text style={styles.heroPrebadgeText}>
                                    {publicSettings.commercial_name.toUpperCase()} · ATELIER DIGITAL
                                </Text>
                            </View>

                            <Text
                                style={[styles.heroHeadline, isMobile && styles.heroHeadlineMobile]}
                            >
                                El arte de crear prendas que llevan tu firma.
                            </Text>

                            <Text style={styles.heroSubtitle}>
                                Diseño, medidas, patronaje CAD, textiles, pruebas, finanzas, agenda,
                                portal de clientas y prensa internacional. Todo tu atelier en un solo
                                lienzo editorial.
                            </Text>

                            <View style={styles.heroDividerLine} />

                            <View style={styles.heroGreetingRow}>
                                <Text style={styles.heroGreetingLabel}>BIENVENIDA AL ATELIER</Text>
                                <Text style={styles.heroGreetingName}>{displayName}</Text>
                            </View>

                            <View style={styles.heroQuickCtaRow}>
                                <TouchableOpacity
                                    style={styles.heroPrimaryBtn}
                                    onPress={() => router.push('/(designer)/creations')}
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.heroPrimaryBtnText}>
                                        Ir a Creaciones →
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.heroSecondaryBtn}
                                    onPress={() => router.push('/(designer)/agenda')}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.heroSecondaryBtnText}>
                                        Agenda del Día
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={[styles.heroImageCol, isMobile && styles.heroImageColMobile]}>
                            <View style={styles.imageFrame}>
                                <Image
                                    source={HERO_IMAGE}
                                    style={styles.heroImage}
                                    resizeMode="cover"
                                />
                                <View style={styles.imageOverlayGradient}>
                                    <View style={styles.imageOverlayTopBar}>
                                        <Text style={styles.imageCaptionBrand}>
                                            ATELIER DE ALTA COSTURA
                                        </Text>
                                        <Text style={styles.imageCaptionDot}>✦</Text>
                                    </View>
                                    <Text style={styles.imageCaptionAuthor}>
                                        Katherine Carroll · Haute Couture
                                    </Text>
                                    <Text style={styles.imageCaptionSub}>
                                        Confección artesanal · Piezas de autor · M01–M09 & M13 activos
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </View>
                </View>

                {pendingRegistrationsCount > 0 ? (
                    <TouchableOpacity
                        style={styles.pendingRegAlertBanner}
                        onPress={() =>
                            router.push('/(designer)/clients?tab=pending_registrations' as any)
                        }
                        activeOpacity={0.86}
                    >
                        <View style={styles.pendingRegAlertTextCol}>
                            <Text style={styles.pendingRegAlertEyebrow}>
                                🔔 SEGURIDAD M09 · SOLICITUDES DE INGRESO
                            </Text>
                            <Text style={styles.pendingRegAlertTitle}>
                                Tienes {pendingRegistrationsCount} registro
                                {pendingRegistrationsCount === 1 ? '' : 's'} pendiente
                                {pendingRegistrationsCount === 1 ? '' : 's'} de aprobación
                            </Text>
                            <Text style={styles.pendingRegAlertSub}>
                                Cuentas creadas desde la landing web esperando vinculación en M01 y
                                autorización de Portal M09.
                            </Text>
                        </View>
                        <View style={styles.pendingRegAlertCta}>
                            <Text style={styles.pendingRegAlertCtaText}>Revisar Bandeja →</Text>
                        </View>
                    </TouchableOpacity>
                ) : null}

                {/* ============================================================== */}
                {/* 3. PULSO EN VIVO DEL ATELIER (4 KPIs elegantes en tiempo real) */}
                {/* ============================================================== */}
                <View style={styles.pulseBand}>
                    <View style={styles.pulseHeaderRow}>
                        <Text style={styles.pulseEyebrow}>✦ PULSO EN VIVO DEL ATELIER</Text>
                        <Text style={styles.pulseMeta}>Sincronizado en tiempo real</Text>
                    </View>

                    <View style={pulseGridStyle}>
                        <TouchableOpacity
                            style={styles.pulseKpiCard}
                            onPress={() => router.push('/(designer)/clients')}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.pulseKpiLabel}>CLIENTAS REGISTRADAS</Text>
                            <Text style={styles.pulseKpiValue}>
                                {pulse.clientsCount !== null ? pulse.clientsCount : '—'}
                            </Text>
                            <Text style={styles.pulseKpiSub}>Expedientes y Portales M09 →</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.pulseKpiCard}
                            onPress={() => router.push('/(designer)/creations')}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.pulseKpiLabel}>CREACIONES EN ATELIER</Text>
                            <Text style={styles.pulseKpiValue}>
                                {pulse.creationsCount !== null ? pulse.creationsCount : '—'}
                            </Text>
                            <Text style={styles.pulseKpiSub}>Ciclo comercial y taller →</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.pulseKpiCard}
                            onPress={() => router.push('/(designer)/agenda')}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.pulseKpiLabel}>CITAS PRÓXIMAS (M08)</Text>
                            <Text style={styles.pulseKpiValue}>
                                {pulse.upcomingAppointmentsCount !== null
                                    ? pulse.upcomingAppointmentsCount
                                    : '—'}
                            </Text>
                            <Text style={styles.pulseKpiSub}>Agenda sin traslapes →</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.pulseKpiCard,
                                pendingP4 > 0 && styles.pulseKpiCardHighlight,
                            ]}
                            onPress={() => router.push('/(designer)/clients')}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    styles.pulseKpiLabel,
                                    pendingP4 > 0 && styles.pulseKpiLabelHighlight,
                                ]}
                            >
                                PORTAL M09 P4 POR REVISAR
                            </Text>
                            <Text
                                style={[
                                    styles.pulseKpiValue,
                                    pendingP4 > 0 && styles.pulseKpiValueHighlight,
                                ]}
                            >
                                {pulse.pendingPortalInteractionsCount !== null
                                    ? pulse.pendingPortalInteractionsCount
                                    : '—'}
                            </Text>
                            <Text style={styles.pulseKpiSub}>
                                {pendingP4 > 0
                                    ? '✦ Aprobaciones/notas nuevas →'
                                    : 'Aprobaciones y notas al día →'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* ============================================================== */}
                {/* 4. BLOQUE 1 — CREACIÓN Y DISEÑO DE AUTOR (M01, M04, M03, M02)  */}
                {/* ============================================================== */}
                <View style={styles.sectionHeader}>
                    <View style={styles.sectionHeaderLine} />
                    <View style={styles.sectionHeaderTitleBox}>
                        <Text style={styles.sectionEyebrow}>✦ CREACIÓN & DISEÑO DE AUTOR</Text>
                        <Text style={styles.sectionTitle}>Del Concepto al Patrón Maestro</Text>
                        <Text style={styles.sectionSubtitle}>
                            Clientas, ingeniería paramétrica CAD, encargos a medida y biblioteca de
                            diseño de autor en un flujo limpio y armonioso.
                        </Text>
                    </View>
                    <View style={styles.sectionHeaderLine} />
                </View>

                <View style={gridFourStyle}>{creationDesignModules.map(renderModuleCard)}</View>

                {/* ============================================================== */}
                {/* 5. BLOQUE 2 — OPERACIÓN, TALLER Y FINANZAS (M05, M06, M07, M08)*/}
                {/* ============================================================== */}
                <View style={styles.sectionHeader}>
                    <View style={styles.sectionHeaderLine} />
                    <View style={styles.sectionHeaderTitleBox}>
                        <Text style={styles.sectionEyebrow}>✦ OPERACIÓN, TALLER & FINANZAS</Text>
                        <Text style={styles.sectionTitle}>
                            Textiles, Pruebas, Control Económico y Agenda
                        </Text>
                        <Text style={styles.sectionSubtitle}>
                            Cada módulo operativo con su propia casa visual: proveedores, calce sobre
                            glasilla, recaudos COP/USD y citas.
                        </Text>
                    </View>
                    <View style={styles.sectionHeaderLine} />
                </View>

                <View style={gridFourStyle}>{operationModules.map(renderModuleCard)}</View>

                {/* ============================================================== */}
                {/* 6. ESCAPARATE EDITORIAL — THE JOURNAL · RUNWAY 7 NYFW          */}
                {/* ============================================================== */}
                <View style={styles.journalShowcaseCard}>
                    <View
                        style={[
                            styles.journalShowcaseLayout,
                            isMobile && styles.journalShowcaseLayoutMobile,
                        ]}
                    >
                        <View
                            style={[
                                styles.journalPosterStage,
                                isMobile && styles.journalPosterStageMobile,
                            ]}
                        >
                            <Image
                                source={journalShowcase.posterSource || RUNWAY7_POSTER}
                                style={styles.journalPosterImg}
                                resizeMode="contain"
                            />
                        </View>

                        <View style={styles.journalShowcaseContent}>
                            <View style={styles.journalBadgesRow}>
                                <View style={styles.journalGoldBadge}>
                                    <Text style={styles.journalGoldBadgeText}>
                                        ✦ THE JOURNAL · PRENSA & EVENTOS
                                    </Text>
                                </View>
                                <View
                                    style={[
                                        styles.journalLiveBadge,
                                        !journalShowcase.isPublished && styles.journalDraftBadge,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.journalLiveBadgeText,
                                            !journalShowcase.isPublished && styles.journalDraftBadgeText,
                                        ]}
                                    >
                                        {journalShowcase.isPublished ? '● PUBLICADO EN WEB' : '● BORRADOR INTERNO'}
                                    </Text>
                                </View>
                            </View>

                            <Text style={styles.journalShowcaseTitle}>
                                {journalShowcase.title}
                            </Text>
                            {journalShowcase.subtitle ? (
                                <Text style={styles.journalShowcaseItalic}>
                                    {journalShowcase.subtitle}
                                </Text>
                            ) : null}
                            <Text style={styles.journalShowcaseText}>
                                {journalShowcase.description}
                            </Text>

                            {journalShowcase.loaded ? (
                                <View style={styles.journalStatsRow}>
                                    <View style={styles.journalStatChip}>
                                        <Text style={styles.journalStatChipText}>
                                            {journalShowcase.publishedEventsCount}{' '}
                                            {journalShowcase.publishedEventsCount === 1 ? 'evento publicado' : 'eventos publicados'}
                                        </Text>
                                    </View>
                                    <View style={styles.journalStatChip}>
                                        <Text style={styles.journalStatChipText}>
                                            {journalShowcase.publishedPostsCount}{' '}
                                            {journalShowcase.publishedPostsCount === 1 ? 'artículo publicado' : 'artículos publicados'}
                                        </Text>
                                    </View>
                                    {journalShowcase.draftItemsCount > 0 ? (
                                        <View style={[styles.journalStatChip, styles.journalStatChipDraft]}>
                                            <Text style={[styles.journalStatChipText, styles.journalStatChipDraftText]}>
                                                {journalShowcase.draftItemsCount}{' '}
                                                {journalShowcase.draftItemsCount === 1 ? 'borrador' : 'borradores'}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            ) : null}

                            <View style={styles.journalActionsRow}>
                                <TouchableOpacity
                                    style={styles.journalPrimaryCta}
                                    onPress={() =>
                                        router.push('/(designer)/journal-studio' as any)
                                    }
                                    activeOpacity={0.88}
                                >
                                    <Text style={styles.journalPrimaryCtaText}>
                                        ADMINISTRAR THE JOURNAL →
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.journalSecondaryCta}
                                    onPress={() => router.push('/(designer)/brand-archive' as any)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.journalSecondaryCtaText}>
                                        🏛 Archivo Histórico →
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.journalSecondaryCta}
                                    onPress={() => router.push('/journal' as any)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.journalSecondaryCtaText}>
                                        Ver vista pública ↗
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </View>

                {/* ============================================================== */}
                {/* 7. EXPERIENCIA DE CLIENTA (M09) & CONFIGURACIÓN DEL ATELIER    */}
                {/* ============================================================== */}
                <View style={gridTwoStyle}>
                    {/* Portal Privado de Clientas M09 */}
                    <View style={styles.featureWideCard}>
                        <View style={styles.featureWideImageWrap}>
                            <Image
                                source={CARD_PORTAL}
                                style={styles.experienceImage}
                                resizeMode="cover"
                            />
                            <View style={styles.experienceImageDimmer} />
                            <View style={styles.experienceTagFeatured}>
                                <Text style={styles.experienceTagTextFeatured}>
                                    M09 · PORTAL ZERO TRUST + ZIMBRA ACTIVO
                                </Text>
                            </View>
                        </View>
                        <View style={styles.featureWideBody}>
                            <View style={styles.featureWideTextTop}>
                                <Text style={styles.featureWideEyebrow}>
                                    EXPERIENCIA EXCLUSIVA DE CLIENTA
                                </Text>
                                <Text style={styles.featureWideTitle}>
                                    Portal Privado de Clientas (M09)
                                </Text>
                                <Text style={styles.featureWideDesc}>
                                    Activa el acceso por clienta con Doble Candado, despacha
                                    invitaciones reales desde invitaciones@bykatherinecarroll.com y
                                    revisa las aprobaciones y observaciones (P4) que envían tus
                                    clientas sobre bocetos, telas y cotizaciones.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.experienceButton}
                                onPress={() => router.push('/(designer)/client-portal' as any)}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.experienceButtonText}>
                                    ABRIR CONSOLA PORTAL M09
                                </Text>
                                <Text style={styles.experienceButtonArrow}>→</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Centro de Configuración & Mi Perfil */}
                    <View style={styles.featureWideCard}>
                        <View style={styles.featureWideImageWrap}>
                            <Image
                                source={CARD_SECURITY}
                                style={styles.experienceImage}
                                resizeMode="cover"
                            />
                            <View style={styles.experienceImageDimmer} />
                            <View style={styles.experienceTag}>
                                <Text style={styles.experienceTagText}>
                                    CONFIGURACIÓN · IDENTIDAD & PERFIL
                                </Text>
                            </View>
                        </View>
                        <View style={styles.featureWideBody}>
                            <View style={styles.featureWideTextTop}>
                                <Text style={styles.featureWideEyebrow}>
                                    GOBERNANZA Y PERSONALIZACIÓN
                                </Text>
                                <Text style={styles.featureWideTitle}>
                                    Centro de Configuración & Mi Perfil
                                </Text>
                                <Text style={styles.featureWideDesc}>
                                    Personaliza logotipo oficial (Web y móvil), datos comerciales,
                                    prefijos automáticos de cotización/proyecto (COT/PRJ), plantilla
                                    de checklist de entrega M06 y cambio de contraseña en sesión.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.experienceButton}
                                onPress={() => router.push('/(designer)/settings')}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.experienceButtonText}>
                                    ABRIR CONFIGURACIÓN & MI PERFIL
                                </Text>
                                <Text style={styles.experienceButtonArrow}>→</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>

                {/* Inteligencia Transversal, Analítica Web & Espacio Privado (M11 · M13 · M14) */}
                <View style={gridThreeStyle}>
                    {/* M11 · Dashboard Ejecutivo e Integración */}
                    <View style={styles.featureWideCard}>
                        <View style={styles.featureWideImageWrap}>
                            <Image
                                source={CARD_M11_EXECUTIVE}
                                style={styles.experienceImage}
                                resizeMode="cover"
                            />
                            <View style={styles.experienceImageDimmer} />
                            <View style={styles.experienceTag}>
                                <Text style={styles.experienceTagText}>
                                    M11 · CENTRO DE MANDO & INTEGRACIONES
                                </Text>
                            </View>
                        </View>
                        <View style={styles.featureWideBody}>
                            <View style={styles.featureWideTextTop}>
                                <Text style={styles.featureWideEyebrow}>
                                    INTELIGENCIA TRANSVERSAL
                                </Text>
                                <Text style={styles.featureWideTitle}>
                                    Dashboard Ejecutivo e Integración (M11)
                                </Text>
                                <Text style={styles.featureWideDesc}>
                                    Embudo integral del Atelier, precisión de calce, carga del taller,
                                    radar de alertas accionables y salud en vivo de GA4, SMTP Zimbra,
                                    TRM, Copiloto IA, Portal M09 y Agenda.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.experienceButton}
                                onPress={() => router.push('/(designer)/executive-dashboard' as any)}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.experienceButtonText}>
                                    ABRIR M11 · TABLERO EJECUTIVO
                                </Text>
                                <Text style={styles.experienceButtonArrow}>→</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* M13 · Analítica Web y Marketing */}
                    <View style={styles.featureWideCard}>
                        <View style={styles.featureWideImageWrap}>
                            <Image
                                source={CARD_M13_ANALYTICS}
                                style={styles.experienceImage}
                                resizeMode="cover"
                            />
                            <View style={styles.experienceImageDimmer} />
                            <View style={styles.experienceTag}>
                                <Text style={styles.experienceTagText}>
                                    M13 · GOOGLE ANALYTICS 4 · WEB PÚBLICA
                                </Text>
                            </View>
                        </View>
                        <View style={styles.featureWideBody}>
                            <View style={styles.featureWideTextTop}>
                                <Text style={styles.featureWideEyebrow}>
                                    ANALÍTICA WEB & MARKETING
                                </Text>
                                <Text style={styles.featureWideTitle}>
                                    Analítica Web y Marketing (M13)
                                </Text>
                                <Text style={styles.featureWideDesc}>
                                    Consulta visitantes reales, sesiones, páginas más visitadas,
                                    evolución diaria, fuentes de tráfico, desplazamiento, clics
                                    comerciales y dispositivos con privacidad Consent Mode v2.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.experienceButton}
                                onPress={() => router.push('/(designer)/analytics' as any)}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.experienceButtonText}>
                                    ABRIR M13 · ANALÍTICA WEB
                                </Text>
                                <Text style={styles.experienceButtonArrow}>→</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* M14 · Finanzas Personales de la Diseñadora */}
                    <View style={styles.featureWideCard}>
                        <View style={styles.featureWideImageWrap}>
                            <Image
                                source={CARD_M14_PERSONAL}
                                style={styles.experienceImage}
                                resizeMode="cover"
                            />
                            <View style={styles.experienceImageDimmer} />
                            <View style={styles.experienceTag}>
                                <Text style={styles.experienceTagText}>
                                    M14 · ESPACIO PRIVADO · KATHERINE
                                </Text>
                            </View>
                        </View>
                        <View style={styles.featureWideBody}>
                            <View style={styles.featureWideTextTop}>
                                <Text style={styles.featureWideEyebrow}>
                                    FINANZAS PERSONALES AISLADAS
                                </Text>
                                <Text style={styles.featureWideTitle}>
                                    Finanzas Personales (M14)
                                </Text>
                                <Text style={styles.featureWideDesc}>
                                    Control personal de ingresos, gastos, cuentas, presupuestos,
                                    calendario mensual, plantillas, repeticiones e informes propios,
                                    totalmente aislado de la operación comercial.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.experienceButton}
                                onPress={() => router.push('/(designer)/personal-finance' as any)}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.experienceButtonText}>
                                    ABRIR M14 · FINANZAS PERSONALES
                                </Text>
                                <Text style={styles.experienceButtonArrow}>→</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* M15 · Campañas & Boletines */}
                    <View style={styles.featureWideCard}>
                        <View style={styles.featureWideImageWrap}>
                            <Image
                                source={CARD_FINANCES}
                                style={styles.experienceImage}
                                resizeMode="cover"
                            />
                            <View style={styles.experienceImageDimmer} />
                            <View style={styles.experienceTag}>
                                <Text style={styles.experienceTagText}>
                                    M15 · EMAIL MARKETING · LEY 2300
                                </Text>
                            </View>
                        </View>
                        <View style={styles.featureWideBody}>
                            <View style={styles.featureWideTextTop}>
                                <Text style={styles.featureWideEyebrow}>
                                    COMUNICACIÓN EDITORIAL & E-COMMERCE
                                </Text>
                                <Text style={styles.featureWideTitle}>
                                    Campañas & Boletines (M15)
                                </Text>
                                <Text style={styles.featureWideDesc}>
                                    Crea y programa boletines de Eventos, Noticias, Prensa,
                                    Promociones y futuro E-commerce con envío anti-spam por lotes,
                                    asistencia IA, métricas de entrega/clics y consentimiento Ley
                                    1581 & Ley 2300.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.experienceButton}
                                onPress={() => router.push('/(designer)/campaigns' as any)}
                                activeOpacity={0.88}
                            >
                                <Text style={styles.experienceButtonText}>
                                    ABRIR M15 · CAMPAÑAS & BOLETINES
                                </Text>
                                <Text style={styles.experienceButtonArrow}>→</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>

                {/* ============================================================== */}
                {/* 8. MANIFIESTO EDITORIAL — Franja Oscura                        */}
                {/* ============================================================== */}
                <View style={styles.manifestoBand}>
                    <View style={styles.manifestoInner}>
                        <View style={styles.manifestoIconRow}>
                            <Text style={styles.manifestoGoldStar}>✦</Text>
                            <Text style={styles.manifestoGoldStar}>✦</Text>
                            <Text style={styles.manifestoGoldStar}>✦</Text>
                        </View>

                        <Text style={styles.manifestoLineOne}>Cada medida cuenta.</Text>
                        <Text style={styles.manifestoLineTwo}>Cada línea tiene intención.</Text>
                        <Text style={styles.manifestoLineThree}>Cada prenda lleva tu firma.</Text>

                        <View style={styles.manifestoSignatureRow}>
                            <View style={styles.manifestoRule} />
                            <Text style={styles.manifestoAuthor}>
                                KATHERINE CARROLL · HAUTE COUTURE
                            </Text>
                            <View style={styles.manifestoRule} />
                        </View>
                    </View>
                </View>

                {/* ============================================================== */}
                {/* 9. FOOTER EDITORIAL SOBRIO                                     */}
                {/* ============================================================== */}
                <View style={styles.footerContainer}>
                    <View style={styles.footerLine} />
                    <View style={styles.footerContent}>
                        <Text style={styles.footerStar}>✦</Text>
                        <Text style={styles.footerBrand}>ATELIER DIGITAL</Text>
                        <Text style={styles.footerAuthor}>
                            Atelier de Autor · By Katherine Carroll
                        </Text>
                        <Text style={styles.footerTagline}>
                            Ecosistema Integral de Alta Costura · Módulos M01 a M09 & The Journal
                        </Text>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    headerWrapper: {
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.sand,
    },
    headerInner: {
        maxWidth: 1280,
        width: '100%',
        alignSelf: 'center',
        paddingHorizontal: 28,
        paddingVertical: 14,
        gap: 12,
    },
    headerInnerMobile: {
        paddingHorizontal: 16,
    },
    headerTopRow: {
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 14,
    },
    headerTopRowMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    brandBox: {
        gap: 2,
    },
    monogramRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    goldStar: {
        color: colors.champagneGold,
        fontSize: 12,
    },
    brandEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        color: colors.champagneGold,
    },
    brandTitle: {
        fontFamily: typography.serif,
        fontSize: 22,
        letterSpacing: 2.4,
        color: colors.atelierBlack,
    },
    brandSubtitle: {
        fontSize: 11,
        color: colors.textMuted,
        letterSpacing: 0.4,
    },
    userSection: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        flexShrink: 1,
        maxWidth: '100%',
        gap: 12,
    },
    userSectionMobile: {
        width: '100%',
        justifyContent: 'space-between',
    },
    accountActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        marginLeft: 'auto' as any,
        gap: 8,
    },
    userProfileInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    avatarCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.atelierBlack,
        borderWidth: 1.5,
        borderColor: colors.champagneGold,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        fontFamily: typography.serif,
        fontSize: 17,
        color: colors.champagneGold,
        fontWeight: '700',
    },
    userTextCol: {
        maxWidth: 210,
    },
    rolePill: {
        alignSelf: 'flex-start',
        backgroundColor: '#F5EFE2',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 1,
        marginBottom: 2,
    },
    rolePillText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.bronze,
    },
    userName: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    userEmail: {
        fontSize: 11,
        color: colors.textMuted,
    },
    headerActions: {
        width: '100%',
        maxWidth: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#EFE6D7',
        gap: 6,
    },
    headerNavGroup: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        flexShrink: 1,
        gap: 6,
    },
    publicNavBtn: {
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 7,
    },
    publicNavBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#6E5125',
    },
    journalHeaderBtn: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 7,
    },
    journalHeaderBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: colors.champagneGold,
        letterSpacing: 0.3,
    },
    analyticsHeaderBtn: {
        backgroundColor: '#FBF3E4',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 7,
    },
    analyticsHeaderBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: colors.atelierBlack,
        letterSpacing: 0.2,
    },
    settingsButton: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 7,
    },
    settingsButtonText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    signOutButton: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 7,
    },
    signOutButtonText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    scrollContent: {
        maxWidth: 1280,
        width: '100%',
        alignSelf: 'center',
        paddingHorizontal: 24,
        paddingTop: 28,
        paddingBottom: 64,
        gap: 28,
    },
    heroCard: {
        backgroundColor: colors.surface,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
    },
    heroLayout: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    heroLayoutMobile: {
        flexDirection: 'column',
    },
    heroTextCol: {
        flex: 1.15,
        padding: 36,
        justifyContent: 'center',
        gap: 14,
    },
    heroTextColMobile: {
        padding: 22,
    },
    heroPrebadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    heroPrebadgeStar: {
        color: colors.champagneGold,
        fontSize: 12,
    },
    heroPrebadgeText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        color: colors.champagneGold,
    },
    heroHeadline: {
        fontFamily: typography.serif,
        fontSize: 38,
        lineHeight: 45,
        color: colors.atelierBlack,
    },
    heroHeadlineMobile: {
        fontSize: 28,
        lineHeight: 34,
    },
    heroSubtitle: {
        fontSize: 14,
        lineHeight: 22,
        color: colors.textSecondary,
    },
    heroDividerLine: {
        width: 56,
        height: 2,
        backgroundColor: colors.champagneGold,
        marginVertical: 2,
    },
    heroGreetingRow: {
        gap: 2,
    },
    heroGreetingLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        color: colors.textMuted,
    },
    heroGreetingName: {
        fontFamily: typography.serif,
        fontSize: 21,
        color: colors.atelierBlack,
    },
    heroQuickCtaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    heroPrimaryBtn: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 6,
        paddingHorizontal: 18,
        paddingVertical: 11,
    },
    heroPrimaryBtnText: {
        color: colors.ivoryWarm,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.8,
    },
    heroSecondaryBtn: {
        backgroundColor: '#F5EFE2',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 11,
    },
    heroSecondaryBtnText: {
        color: colors.atelierBlack,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
    heroImageCol: {
        flex: 0.95,
        minHeight: 340,
    },
    heroImageColMobile: {
        minHeight: 240,
    },
    imageFrame: {
        flex: 1,
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: colors.atelierBlack,
    },
    heroImage: {
        width: '100%',
        height: '100%',
    },
    imageOverlayGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        padding: 20,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
        gap: 3,
    },
    imageOverlayTopBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    imageCaptionBrand: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.6,
        color: colors.champagneGold,
    },
    imageCaptionDot: {
        color: colors.champagneGold,
        fontSize: 12,
    },
    imageCaptionAuthor: {
        fontFamily: typography.serif,
        fontSize: 17,
        color: '#FFFFFF',
    },
    imageCaptionSub: {
        fontSize: 11,
        color: '#D8CFC2',
    },
    pulseBand: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#3A3126',
        padding: 20,
        gap: 14,
    },
    pulseHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    pulseEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        color: colors.champagneGold,
    },
    pulseMeta: {
        fontSize: 11,
        color: '#B8ADA0',
    },
    pulseGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
    },
    pulseKpiCard: {
        flex: 1,
        minWidth: 150,
        backgroundColor: '#221E1A',
        borderWidth: 1,
        borderColor: '#3B3228',
        borderRadius: 8,
        padding: 16,
        gap: 4,
    },
    pulseKpiCardHighlight: {
        backgroundColor: '#2A2217',
        borderColor: colors.champagneGold,
    },
    pulseKpiLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: '#B8ADA0',
    },
    pulseKpiLabelHighlight: {
        color: colors.champagneGold,
    },
    pulseKpiValue: {
        fontFamily: typography.serif,
        fontSize: 30,
        color: '#FAF8F4',
    },
    pulseKpiValueHighlight: {
        color: colors.champagneGold,
    },
    pulseKpiSub: {
        fontSize: 11,
        color: '#C9B99F',
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        marginTop: 6,
    },
    sectionHeaderLine: {
        flex: 1,
        height: 1,
        backgroundColor: colors.sand,
    },
    sectionHeaderTitleBox: {
        alignItems: 'center',
        maxWidth: 620,
        gap: 4,
    },
    sectionEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        color: colors.champagneGold,
    },
    sectionTitle: {
        fontFamily: typography.serif,
        fontSize: 28,
        color: colors.atelierBlack,
        textAlign: 'center',
    },
    sectionSubtitle: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    workGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 20,
    },
    twoColGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 20,
    },
    colFourth: {
        width: '100%',
    },
    colHalf: {
        width: '100%',
    },
    colFull: {
        width: '100%',
    },
    experienceCard: {
        backgroundColor: colors.surface,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
        flexDirection: 'column',
        justifyContent: 'space-between',
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
    },
    experienceCardFeatured: {
        borderColor: colors.champagneGold,
        borderWidth: 1.5,
    },
    experienceImageWrapper: {
        width: '100%',
        height: 190,
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: colors.atelierBlack,
    },
    experienceImage: {
        width: '100%',
        height: '100%',
    },
    experienceImageDimmer: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.22)',
    },
    experienceTag: {
        position: 'absolute',
        left: 12,
        bottom: 12,
        backgroundColor: 'rgba(23, 20, 17, 0.82)',
        borderRadius: 4,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    experienceTagFeatured: {
        position: 'absolute',
        left: 12,
        bottom: 12,
        backgroundColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    experienceTagText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.ivoryWarm,
    },
    experienceTagTextFeatured: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.atelierBlack,
    },
    experienceBody: {
        flex: 1,
        padding: 18,
        justifyContent: 'space-between',
        gap: 14,
    },
    experienceTextTop: {
        gap: 6,
    },
    cardWatermarkRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardWatermarkText: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: '#D5C6B2',
        lineHeight: 24,
    },
    cardWatermarkFeatured: {
        color: colors.champagneGold,
    },
    experienceTitle: {
        fontFamily: typography.serif,
        fontSize: 19,
        letterSpacing: 0.6,
        color: colors.atelierBlack,
    },
    experienceTagline: {
        fontSize: 12,
        fontStyle: 'italic',
        color: colors.bronze,
        lineHeight: 17,
    },
    experienceSummary: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
    },
    experienceCardFooterGroup: {
        gap: 8,
    },
    experienceButton: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 11,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    experienceButtonFeatured: {
        backgroundColor: colors.champagneGold,
    },
    experienceButtonText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.ivoryWarm,
    },
    experienceButtonTextFeatured: {
        color: colors.atelierBlack,
    },
    experienceButtonArrow: {
        fontSize: 14,
        color: colors.champagneGold,
        fontWeight: '700',
    },
    experienceSecondaryButton: {
        backgroundColor: '#FAF7F1',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        alignItems: 'center',
    },
    experienceSecondaryButtonText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.bronze,
    },
    journalShowcaseCard: {
        backgroundColor: '#171411',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: colors.champagneGold,
        overflow: 'hidden',
    },
    journalShowcaseLayout: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    journalShowcaseLayoutMobile: {
        flexDirection: 'column',
    },
    journalPosterStage: {
        width: 280,
        height: 350,
        backgroundColor: '#120F0D',
        padding: 14,
        position: 'relative',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    journalPosterStageMobile: {
        width: '100%',
        height: 320,
    },
    journalPosterImg: {
        width: '100%',
        height: '100%',
    },
    journalShowcaseContent: {
        flex: 1,
        padding: 28,
        justifyContent: 'center',
        gap: 12,
    },
    journalBadgesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
    },
    journalGoldBadge: {
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 4,
        backgroundColor: 'rgba(197, 165, 114, 0.12)',
    },
    journalGoldBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
    },
    journalLiveBadge: {
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: 'rgba(76, 175, 80, 0.16)',
    },
    journalLiveBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: '#9BE29F',
    },
    journalDraftBadge: {
        backgroundColor: 'rgba(197, 160, 89, 0.18)',
        borderWidth: 1,
        borderColor: 'rgba(197, 160, 89, 0.45)',
    },
    journalDraftBadgeText: {
        color: colors.champagneGold,
    },
    journalStatsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 2,
    },
    journalStatChip: {
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(197, 160, 89, 0.25)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    journalStatChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#E5DCCB',
    },
    journalStatChipDraft: {
        backgroundColor: 'rgba(197, 160, 89, 0.14)',
        borderColor: 'rgba(197, 160, 89, 0.45)',
    },
    journalStatChipDraftText: {
        color: colors.champagneGold,
    },
    threeColGridMargin: {
        marginTop: 20,
    },
    journalShowcaseTitle: {
        fontFamily: typography.serif,
        fontSize: 30,
        color: '#FAF8F4',
    },
    journalShowcaseItalic: {
        fontFamily: typography.serif,
        fontSize: 15,
        fontStyle: 'italic',
        color: colors.champagneGold,
    },
    journalShowcaseText: {
        fontSize: 13,
        lineHeight: 21,
        color: '#D4C9BA',
    },
    journalActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    journalPrimaryCta: {
        backgroundColor: colors.champagneGold,
        borderRadius: 6,
        paddingHorizontal: 18,
        paddingVertical: 12,
    },
    journalPrimaryCtaText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.atelierBlack,
    },
    journalSecondaryCta: {
        borderWidth: 1,
        borderColor: '#5B4E3E',
        borderRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    journalSecondaryCtaText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#EAE2D6',
    },
    featureWideCard: {
        backgroundColor: colors.surface,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
        justifyContent: 'space-between',
    },
    featureWideImageWrap: {
        width: '100%',
        height: 170,
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: colors.atelierBlack,
    },
    featureWideBody: {
        flex: 1,
        padding: 20,
        justifyContent: 'space-between',
        gap: 14,
    },
    featureWideTextTop: {
        gap: 6,
    },
    featureWideEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
    },
    featureWideTitle: {
        fontFamily: typography.serif,
        fontSize: 21,
        color: colors.atelierBlack,
    },
    featureWideDesc: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    manifestoBand: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 12,
        paddingVertical: 42,
        paddingHorizontal: 24,
        alignItems: 'center',
    },
    manifestoInner: {
        alignItems: 'center',
        gap: 8,
    },
    manifestoIconRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 6,
    },
    manifestoGoldStar: {
        color: colors.champagneGold,
        fontSize: 12,
    },
    manifestoLineOne: {
        fontFamily: typography.serif,
        fontSize: 24,
        color: '#FAF8F4',
        textAlign: 'center',
    },
    manifestoLineTwo: {
        fontFamily: typography.serif,
        fontSize: 24,
        color: '#E7DCCB',
        textAlign: 'center',
    },
    manifestoLineThree: {
        fontFamily: typography.serif,
        fontSize: 26,
        fontStyle: 'italic',
        color: colors.champagneGold,
        textAlign: 'center',
    },
    manifestoSignatureRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 14,
    },
    manifestoRule: {
        width: 32,
        height: 1,
        backgroundColor: '#5B4E3E',
    },
    manifestoAuthor: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2.2,
        color: '#C9B99F',
    },
    footerContainer: {
        alignItems: 'center',
        gap: 14,
        paddingTop: 6,
    },
    footerLine: {
        width: '100%',
        height: 1,
        backgroundColor: colors.sand,
    },
    footerContent: {
        alignItems: 'center',
        gap: 4,
    },
    footerStar: {
        color: colors.champagneGold,
        fontSize: 13,
    },
    footerBrand: {
        fontFamily: typography.serif,
        fontSize: 16,
        letterSpacing: 2.4,
        color: colors.atelierBlack,
    },
    footerAuthor: {
        fontSize: 12,
        color: colors.bronze,
    },
    footerTagline: {
        fontSize: 11,
        color: colors.textMuted,
        textAlign: 'center',
    },
    pendingRegAlertBanner: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#A78350',
        borderRadius: 12,
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
    },
    pendingRegAlertTextCol: {
        flex: 1,
        minWidth: 220,
        gap: 3,
    },
    pendingRegAlertEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: '#A78350',
    },
    pendingRegAlertTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    pendingRegAlertSub: {
        fontSize: 12,
        color: '#D7C7B2',
    },
    pendingRegAlertCta: {
        backgroundColor: '#A78350',
        borderRadius: 8,
        paddingVertical: 9,
        paddingHorizontal: 14,
    },
    pendingRegAlertCtaText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
    },
});
