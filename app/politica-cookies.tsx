import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import LegalDocumentLayout, { LegalSectionItem } from '../src/components/LegalDocumentLayout';
import { LEGAL_DOCUMENT_VERSIONS } from '../src/constants/legalDocuments';
import type { AnalyticsConsentState } from '../src/types/webAnalytics';
import {
    getConfiguredGa4MeasurementId,
    getStoredAnalyticsConsent,
    setAnalyticsConsent,
    subscribeAnalyticsConsent,
} from '../src/services/webAnalyticsTracker';
import { colors } from '../src/theme/colors';
import { typography } from '../src/theme/typography';

const COOKIES_SECTIONS: LegalSectionItem[] = [
    {
        id: 'que-son-cookies',
        number: '01',
        title: '¿Qué son las Cookies y las Tecnologías de Almacenamiento Local?',
        paragraphs: [
            'Las cookies y las tecnologías equivalentes de almacenamiento en el navegador (como localStorage y sessionStorage en aplicaciones web modernas, o AsyncStorage en dispositivos móviles) son pequeños registros técnicos que una aplicación guarda en el dispositivo del usuario para recordar su sesión autenticada, mantener la seguridad del acceso o conservar preferencias de visualización.',
            'En cumplimiento del principio de transparencia y de las orientaciones de la Superintendencia de Industria y Comercio (SIC) sobre tecnologías de rastreo en entornos digitales, Atelier Digital informa de manera clara y verificable qué tecnologías utiliza y cómo gestionarlas.',
        ],
    },
    {
        id: 'auditoria-real-atelier',
        number: '02',
        title: 'Arquitectura de Privacidad y Medición Opt-In (Consent Mode v2)',
        paragraphs: [
            'Atelier Digital · By Katherine Carroll aplica una arquitectura de privacidad por diseño (Privacy by Design) tanto en su sitio público como en el portal privado de clientas:',
        ],
        bullets: [
            'Cero cookies publicitarias o perfilado comercial: NO instalamos cookies de redes publicitarias ni compartimos datos personales con terceros para pauta personalizada (ad_storage, ad_user_data y ad_personalization permanecen siempre denegados).',
            'Analítica Web opcional bajo consentimiento previo (Google Analytics 4 · Consent Mode v2): El estado predeterminado es `analytics_storage: denied`. Solo cuando el visitante acepta expresamente la analítica opcional —y únicamente si la medición está habilitada para el sitio público— se miden páginas públicas visitadas, interacciones con colecciones y métricas agregadas sin datos personales.',
            'Exclusión de áreas privadas y datos del CRM: Las rutas privadas del portal de clientas, el expediente de confección, formularios personales y las sesiones internas de diseño nunca envían eventos a Google Analytics.',
        ],
        highlightNote:
            'Transparencia activa: Si no aceptas la analítica opcional o eliges "Solo esenciales", la plataforma funciona al 100 % utilizando únicamente el almacenamiento técnico necesario para la seguridad de sesión.',
    },
    {
        id: 'detalle-almacenamiento',
        number: '03',
        title: 'Inventario de Elementos Técnicos y Analíticos',
        paragraphs: [
            'A continuación se detallan los registros técnicos y analíticos opcionales contemplados en Atelier Digital:',
        ],
        bullets: [
            'Token de Sesión de Autenticación (Clave: sb-<project-ref>-auth-token en localStorage): Almacenamiento estrictamente necesario provisto por Supabase Auth cuando la clienta o diseñadora inicia sesión. Se elimina al pulsar "Cerrar Sesión".',
            'Preferencia de Consentimiento Analítico (Clave: atelier_analytics_consent_v1 en localStorage): Registra si aceptaste o rechazaste la analítica web opcional ("granted" o "denied"), sin almacenar información personal.',
            'Cookies opcionales de Google Analytics 4 (_ga / _ga_<ID>, solo tras consentimiento opt-in): Permiten calcular de forma agregada sesiones, dispositivos y páginas de interés en https://www.bykatherinecarroll.com con anonimización de IP y sin recopilar nombres, correos ni teléfonos.',
        ],
    },
    {
        id: 'categorias-potenciales',
        number: '04',
        title: 'Control y Revocación del Consentimiento',
        paragraphs: [
            'Puedes aceptar, rechazar o revocar tu consentimiento de analítica en cualquier momento desde el panel interactivo ubicado en la parte superior de esta página, sin que ello limite la navegación por el sitio público ni el acceso a tu cuenta:',
        ],
        bullets: [
            'El consentimiento siempre inicia desactivado por defecto (opt-in estricto, nunca premarcado).',
            'Cuando el visitante selecciona "Solo esenciales", la señal de Consent Mode v2 se mantiene en `analytics_storage: denied`.',
        ],
    },
    {
        id: 'gestion-y-eliminacion',
        number: '05',
        title: '¿Cómo Gestionar o Eliminar el Almacenamiento Local desde su Navegador?',
        paragraphs: [
            'Usted tiene control total sobre los datos técnicos y cookies guardados en su navegador o dispositivo:',
        ],
        bullets: [
            'Desde la aplicación: Al hacer clic en el botón "Cerrar Sesión" o "Salir" en la cabecera de Atelier Digital, el sistema instruye inmediatamente la eliminación del token de sesión local.',
            'Desde la configuración de su navegador (Chrome, Safari, Edge, Firefox): Puede acceder a Configuración > Privacidad y Seguridad > Borrar datos de navegación (o Datos de sitios web) para limpiar en cualquier momento las cookies y el almacenamiento local (localStorage). Tenga en cuenta que al borrar el almacenamiento local, cualquier sesión abierta se cerrará por seguridad.',
        ],
    },
];

export default function PoliticaCookiesScreen() {
    const [consent, setConsent] = useState<AnalyticsConsentState>(() =>
        getStoredAnalyticsConsent(),
    );
    const hasMeasurementId = Boolean(getConfiguredGa4MeasurementId());

    useEffect(() => {
        return subscribeAnalyticsConsent((next) => setConsent(next));
    }, []);

    const consentLabel =
        consent === 'granted'
            ? 'Analítica opcional aceptada (analytics_storage: granted)'
            : consent === 'denied'
            ? 'Solo almacenamiento esencial (analytics_storage: denied)'
            : 'Sin decisión previa · Predeterminado: denied (opt-in requerido)';

    return (
        <LegalDocumentLayout
            activeKey="politica-cookies"
            overline="TRANSPARENCIA TÉCNICA EN NAVEGACIÓN WEB Y MÓVIL"
            title="Política de Cookies y Almacenamiento Local"
            subtitle="Explicación transparente sobre almacenamiento técnico esencial y analítica web opcional bajo Consent Mode v2 (opt-in) en Atelier Digital · By Katherine Carroll."
            version={LEGAL_DOCUMENT_VERSIONS.COOKIES_POLICY}
            normativeReference="Ley 1581/2012 · Directrices SIC · Consent Mode v2"
            heroImage={require('../assets/editorial/legal_editorial_archive.jpg')}
            heroImageCaption="Imagen editorial ilustrativa generada con asistencia de IA · Dirección creativa Atelier By Katherine Carroll"
            sections={COOKIES_SECTIONS}
        >
            <View style={styles.consentBox}>
                <Text style={styles.consentEyebrow}>PREFERENCIAS DE ANALÍTICA WEB (OPT-IN)</Text>
                <Text style={styles.consentStatus}>{consentLabel}</Text>
                <Text style={styles.consentNote}>
                    {hasMeasurementId
                        ? 'Puedes ajustar tu autorización de medición agregada en cualquier momento:'
                        : 'La medición externa de Google Analytics 4 se encuentra actualmente desactivada a la espera de configuración administrativa. Aun así, puedes dejar registrada tu preferencia:'}
                </Text>
                <View style={styles.consentButtonsRow}>
                    <TouchableOpacity
                        onPress={() => setAnalyticsConsent('denied')}
                        style={[
                            styles.essentialBtn,
                            consent === 'denied' && styles.essentialBtnSelected,
                        ]}
                        activeOpacity={0.85}
                    >
                        <Text
                            style={[
                                styles.essentialBtnText,
                                consent === 'denied' && styles.essentialBtnTextSelected,
                            ]}
                        >
                            Solo esenciales
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setAnalyticsConsent('granted')}
                        style={[
                            styles.acceptBtn,
                            consent === 'granted' && styles.acceptBtnSelected,
                        ]}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.acceptBtnText}>Aceptar analítica opcional</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </LegalDocumentLayout>
    );
}

const styles = StyleSheet.create({
    consentBox: {
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 10,
        padding: 18,
        marginBottom: 24,
        gap: 8,
    },
    consentEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
        fontFamily: typography.sans,
    },
    consentStatus: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    consentNote: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    consentButtonsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    essentialBtn: {
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: colors.ivoryWarm,
    },
    essentialBtnSelected: {
        borderColor: colors.atelierBlack,
        backgroundColor: '#EDE4D6',
    },
    essentialBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    essentialBtnTextSelected: {
        color: colors.atelierBlack,
    },
    acceptBtn: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    acceptBtnSelected: {
        backgroundColor: '#8A6A4A',
    },
    acceptBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF7F2',
    },
});
