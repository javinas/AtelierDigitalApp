
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { AtelierSettingsProvider } from '../src/context/AtelierSettingsContext';
import { WebAnalyticsBridge } from '../src/components/analytics/WebAnalyticsBridge';
import { colors } from '../src/theme/colors';
import { typography } from '../src/theme/typography';
import { injectGlobalWebStyles } from '../src/theme/webStyles';

injectGlobalWebStyles();

function NavigationGate({ children }: { children: React.ReactNode }) {
    const { session, role, loading } = useAuth();
    const segments = useSegments();
    const pathname = usePathname();
    const router = useRouter();

    useEffect(() => {
        if (loading) return;

        const segs = segments as unknown as string[];
        const currentGroup = segs[0] as string | undefined;
        const currentScreen = segs[1] as string | undefined;
        const inAuthGroup = currentGroup === '(auth)';
        const isDesignerClientPortal =
            currentGroup === 'client-portal' ||
            pathname === '/client-portal' ||
            pathname === '/(designer)/client-portal' ||
            currentGroup === 'client-portal-invitations' ||
            pathname === '/client-portal-invitations' ||
            pathname === '/(designer)/client-portal-invitations';
        const inDesignerGroup =
            currentGroup === '(designer)' ||
            currentGroup === 'creations' ||
            currentGroup === 'clients' ||
            currentGroup === 'patterns' ||
            currentGroup === 'pattern-bank' ||
            currentGroup === 'library' ||
            currentGroup === 'materials' ||
            currentGroup === 'fittings' ||
            currentGroup === 'finances' ||
            currentGroup === 'agenda' ||
            currentGroup === 'journal-studio' ||
            currentGroup === 'analytics' ||
            currentGroup === 'executive-dashboard' ||
            currentGroup === 'personal-finance' ||
            currentGroup === 'brand-archive' ||
            pathname === '/creations' ||
            pathname === '/clients' ||
            pathname === '/patterns' ||
            pathname === '/pattern-bank' ||
            pathname === '/library' ||
            pathname === '/materials' ||
            pathname === '/fittings' ||
            pathname === '/finances' ||
            pathname === '/agenda' ||
            pathname === '/journal-studio' ||
            pathname === '/analytics' ||
            pathname === '/executive-dashboard' ||
            pathname === '/personal-finance' ||
            pathname === '/brand-archive' ||
            isDesignerClientPortal;
        const isClientPortalExperience =
            currentGroup === 'mi-portal' ||
            pathname === '/mi-portal' ||
            pathname === '/(client)/mi-portal' ||
            currentGroup === 'portal-invitation' ||
            pathname === '/portal-invitation' ||
            pathname === '/(client)/portal-invitation';
        const isClientCreationDetail =
            currentGroup === 'creation' ||
            pathname?.startsWith('/creation/') ||
            pathname?.startsWith('/(client)/creation/');
        const inClientGroup =
            currentGroup === '(client)' ||
            isClientPortalExperience ||
            isClientCreationDetail;
        const inAdminGroup =
            currentGroup === '(admin)' ||
            currentGroup === 'journal-admin' ||
            pathname === '/journal-admin' ||
            currentGroup === 'finances-admin' ||
            pathname === '/finances-admin' ||
            currentGroup === 'analytics-admin' ||
            pathname === '/analytics-admin' ||
            currentGroup === 'executive-dashboard-admin' ||
            pathname === '/executive-dashboard-admin';
        const isSettingsLeaf =
            currentGroup === 'settings' ||
            currentScreen === 'settings' ||
            pathname === '/settings';

        // 1. Detección exhaustiva y determinística del flujo de restablecimiento de contraseña:
        // A. Por pathname visible de Expo Router
        const isPathReset =
            pathname === '/reset-password' ||
            pathname === '/(auth)/reset-password' ||
            pathname?.endsWith('/reset-password');

        // B. Por segmentos resueltos de Expo Router
        const isSegmentsReset =
            segs.includes('reset-password') ||
            (inAuthGroup && currentScreen === 'reset-password') ||
            currentGroup === 'reset-password';

        // C. Por inspección directa de la URL del navegador (en entorno Web)
        const isBrowserReset =
            typeof window !== 'undefined' &&
            (window.location.pathname === '/reset-password' ||
                window.location.pathname === '/reset-password/' ||
                window.location.pathname.includes('reset-password') ||
                window.location.pathname.includes('(auth)/reset-password') ||
                window.location.hash.includes('type=recovery') ||
                window.location.search.includes('type=recovery') ||
                (window.location.search.includes('code=') &&
                    window.location.pathname.includes('reset-password')));

        const isResetPassword = isPathReset || isSegmentsReset || isBrowserReset;

        // 2. REGLA FUNDAMENTAL:
        // Si el usuario está en el flujo de restablecimiento de contraseña,
        // PERMANECER OBLIGATORIAMENTE en él. NO ejecutar ninguna redirección automática basada en rol o sesión.
        if (isResetPassword) {
            return;
        }

        // Flujo autónomo de aceptación de invitaciones del Portal de Clientas (M09-B.4):
        // Permanece accesible sin redirecciones automáticas por rol/sesión para validar token,
        // detectar conflictos multi-tenant/roles privilegiados o completar la vinculación inline.
        const isPortalInvite =
            currentGroup === 'portal' ||
            pathname === '/portal/invite' ||
            pathname?.startsWith('/portal/invite') ||
            (typeof window !== 'undefined' &&
                window.location.pathname.startsWith('/portal/invite'));

        if (isPortalInvite) {
            return;
        }

        // 3. Si la URL contiene hash/parámetro de recuperación de Supabase Auth (#access_token=...&type=recovery),
        // pero aún no estamos en reset-password, redirigir de inmediato a la pantalla de restablecimiento de clave
        if (
            typeof window !== 'undefined' &&
            !window.location.pathname.includes('reset-password') &&
            ((window.location.hash && window.location.hash.includes('type=recovery')) ||
                (window.location.search && window.location.search.includes('type=recovery')))
        ) {
            router.replace('/(auth)/reset-password');
            return;
        }

        // 4. Páginas públicas editoriales y documentos legales:
        // Accesibles libremente tanto para visitantes como para usuarios autenticados.
        const isRootPublicLanding =
            !inDesignerGroup &&
            !inAdminGroup &&
            !inClientGroup &&
            !inAuthGroup &&
            !isSettingsLeaf &&
            pathname === '/';

        const inPublicRoute =
            currentGroup === 'index' ||
            currentGroup === 'inicio' ||
            pathname === '/inicio' ||
            isRootPublicLanding ||
            currentGroup === 'terminos-condiciones' ||
            currentGroup === 'politica-privacidad' ||
            currentGroup === 'aviso-privacidad' ||
            currentGroup === 'politica-cookies' ||
            currentGroup === 'ia-transparencia' ||
            currentGroup === 'diseno' ||
            currentGroup === 'creacion' ||
            currentGroup === 'exclusividad' ||
            currentGroup === 'servicios' ||
            currentGroup === 'contacto' ||
            currentGroup === 'journal' ||
            pathname === '/journal' ||
            pathname?.startsWith('/journal/') ||
            currentGroup === 'legado' ||
            pathname === '/legado' ||
            pathname?.startsWith('/legado/') ||
            currentGroup === 'baja-comunicaciones' ||
            pathname === '/baja-comunicaciones' ||
            currentGroup === 'preview-modulo3' ||
            currentGroup === 'preview-modulo4' ||
            currentGroup === 'mannequin-preview' ||
            pathname === '/preview-modulo3' ||
            pathname === '/preview-modulo4' ||
            pathname === '/mannequin-preview' ||
            pathname === '/terminos-condiciones' ||
            pathname === '/politica-privacidad' ||
            pathname === '/aviso-privacidad' ||
            pathname === '/politica-cookies' ||
            pathname === '/ia-transparencia';

        if (inPublicRoute) {
            return;
        }

        if (!session) {
            if (
                inDesignerGroup ||
                inClientGroup ||
                inAdminGroup ||
                isSettingsLeaf
            ) {
                router.replace('/(auth)/login');
            }
            return;
        }

        // Una sesión sin perfil o con rol desconocido no obtiene acceso privado.
        if (!role) {
            if (!inAuthGroup) {
                router.replace('/(auth)/login');
            }
            return;
        }

        // Tolerancia: Si aún no se ha resuelto el grupo actual en Expo Router, esperar resolución
        if (!currentGroup) {
            return;
        }

        // Determinar el espacio de entrada permitido para cada rol.
        if (inAuthGroup) {
            if (role === 'admin') {
                router.replace('/(admin)');
            } else if (role === 'designer') {
                router.replace('/(designer)');
            } else {
                router.replace('/(client)');
            }
            return;
        }

        // H-08: En builds de producción (!__DEV__), las rutas prototipo locales en RAM
        // redirigen siempre a las pantallas productivas canónicas para evitar confusión operativa.
        const isProductionBuild =
            typeof __DEV__ !== 'undefined' ? !__DEV__ : process.env.NODE_ENV === 'production';

        if (isProductionBuild && isClientPortalExperience) {
            router.replace(role === 'client' ? '/(client)' : role === 'admin' ? '/(admin)' : '/(designer)');
            return;
        }

        if (role === 'admin') {
            if (isSettingsLeaf && currentGroup !== '(admin)') {
                router.replace('/(admin)/settings');
                return;
            }
            if (!inAdminGroup && !isDesignerClientPortal) router.replace('/(admin)');
            return;
        }

        if (role === 'designer') {
            if (isSettingsLeaf && currentGroup !== '(designer)') {
                router.replace('/(designer)/settings');
                return;
            }
            if (!inDesignerGroup) router.replace('/(designer)');
            return;
        }

        if (role === 'client') {
            if (!inClientGroup) router.replace('/(client)');
        }
    }, [session, role, loading, segments, pathname, router]);

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <StatusBar style="dark" />
                <Text style={styles.loadingBrand}>ATELIER DIGITAL</Text>
                <ActivityIndicator color={colors.champagneGold} size="small" />
                <Text style={styles.loadingText}>Restaurando sesión...</Text>
            </View>
        );
    }

    return <>{children}</>;
}

export default function RootLayout() {
    return (
        <AuthProvider>
            <AtelierSettingsProvider>
                <NavigationGate>
                    <Stack
                        screenOptions={{
                            headerShown: false,
                            contentStyle: { backgroundColor: colors.ivoryWarm },
                        }}
                    />
                    <WebAnalyticsBridge />
                </NavigationGate>
            </AtelierSettingsProvider>
        </AuthProvider>
    );
}

const styles = StyleSheet.create({
    loadingContainer: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    loadingBrand: {
        color: colors.champagneGold,
        fontSize: 12,
        letterSpacing: 4,
        fontWeight: '700',
        fontFamily: typography.sans,
        marginBottom: 20,
    },
    loadingText: {
        color: colors.textSecondary,
        fontSize: 13,
        marginTop: 14,
        letterSpacing: 0.5,
        fontFamily: typography.sans,
    },
});
