import React, { useRef, useState } from 'react';
import {
    Image,
    ImageBackground,
    KeyboardAvoidingView,
    NativeSyntheticEvent,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TextInputKeyPressEventData,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import {
    LandingLanguageProvider,
    useLandingLanguage,
} from '../../src/context/LandingLanguageContext';
import { LanguageSelector } from '../../src/components/LanguageSelector';
import { colors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { FormInput } from '../../src/components/FormInput';
import { FormButton } from '../../src/components/FormButton';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LOGIN_COPY = {
    es: {
        brandBadge: '✦ ATELIER DIGITAL · +15 AÑOS',
        brandQuote:
            '«Cada silueta es una obra de arte concebida para celebrar tu elegancia única.»',
        brandTags: ['A Medida', 'Ley 1581', 'Runway 7 NYFW'],
        brandFootnote: 'DISEÑO DE AUTOR · BARRANQUILLA, COLOMBIA',
        brandMilestone: '«Barranquilla: Alma del Caribe» · 10 feb 2027',
        formEyebrow: 'ESPACIO PRIVADO',
        formTitle: 'Acceso al Atelier',
        formSubtitle:
            'Ingresa tus credenciales para acceder a tu espacio confidencial.',
        emailLabel: 'Correo electrónico',
        emailPlaceholder: 'tu-correo@dominio.com',
        passwordLabel: 'Contraseña',
        passwordPlaceholder: '••••••••',
        showPassword: 'Mostrar',
        hidePassword: 'Ocultar',
        forgotPassword: '¿Olvidaste tu contraseña?',
        capsLockWarning: 'Bloq Mayús está activado.',
        submitBtn: 'Ingresar al Atelier',
        missingFieldsError: 'Por favor ingresa tu correo y contraseña.',
        invalidEmailError: 'Verifica el formato de tu correo electrónico.',
        genericError:
            'Ocurrió un error inesperado al intentar iniciar sesión.',
        noAccount: '¿Aún no tienes cuenta?',
        registerLink: 'Solicitar cuenta de clienta',
        backHome: '← Regresar a la portada del atelier',
        securityNote: 'Conexión cifrada · Resguardo confidencial de datos',
        privacy: 'Privacidad',
        terms: 'Términos',
        notice: 'Aviso de Datos',
        aiTransparency: 'Transparencia IA',
    },
    en: {
        brandBadge: '✦ DIGITAL ATELIER · 15+ YEARS',
        brandQuote:
            '“Every silhouette is a work of art crafted to celebrate your unique elegance.”',
        brandTags: ['Made to Measure', 'Data Privacy', 'Runway 7 NYFW'],
        brandFootnote: 'BESPOKE DESIGN · BARRANQUILLA, COLOMBIA',
        brandMilestone: '“Barranquilla: Alma del Caribe” · Feb 10, 2027',
        formEyebrow: 'PRIVATE SANCTUARY',
        formTitle: 'Atelier Sign In',
        formSubtitle:
            'Enter your credentials to access your confidential atelier workspace.',
        emailLabel: 'Email address',
        emailPlaceholder: 'your-email@domain.com',
        passwordLabel: 'Password',
        passwordPlaceholder: '••••••••',
        showPassword: 'Show',
        hidePassword: 'Hide',
        forgotPassword: 'Forgot password?',
        capsLockWarning: 'Caps Lock is on.',
        submitBtn: 'Enter the Atelier',
        missingFieldsError: 'Please enter both your email and password.',
        invalidEmailError: 'Please check your email address format.',
        genericError: 'An unexpected error occurred while signing in.',
        noAccount: 'New to our atelier?',
        registerLink: 'Request a client account',
        backHome: '← Back to atelier home',
        securityNote: 'Encrypted connection · Confidential data protection',
        privacy: 'Privacy',
        terms: 'Terms',
        notice: 'Data Notice',
        aiTransparency: 'AI Transparency',
    },
} as const;

function LoginScreenContent() {
    const { signIn } = useAuth();
    const { language } = useLandingLanguage();
    const copy = LOGIN_COPY[language === 'en' ? 'en' : 'es'];

    const { width } = useWindowDimensions();
    const isDesktop = width >= 900;
    const isMobile = width < 640;

    const passwordInputRef = useRef<TextInput | null>(null);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [capsLockOn, setCapsLockOn] = useState(false);

    const handlePasswordKeyPress = (
        e: NativeSyntheticEvent<TextInputKeyPressEventData>,
    ) => {
        if (Platform.OS === 'web') {
            const nativeEv = e.nativeEvent as any;
            if (typeof nativeEv?.getModifierState === 'function') {
                setCapsLockOn(Boolean(nativeEv.getModifierState('CapsLock')));
            }
        }
    };

    const handleLogin = async () => {
        setErrorMessage(null);

        const trimmedEmail = email.trim();
        if (!trimmedEmail || !password) {
            setErrorMessage(copy.missingFieldsError);
            return;
        }
        if (!EMAIL_PATTERN.test(trimmedEmail)) {
            setErrorMessage(copy.invalidEmailError);
            return;
        }

        setLoading(true);
        try {
            const { error } = await signIn(trimmedEmail, password);
            if (error) {
                setErrorMessage(error);
            }
        } catch (err: any) {
            setErrorMessage(err?.message || copy.genericError);
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.keyboardContainer}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <StatusBar style={isMobile ? 'light' : 'dark'} />
            <ScrollView
                contentContainerStyle={[
                    styles.scrollContent,
                    isMobile && styles.scrollContentMobile,
                ]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <View
                    style={[
                        styles.editorialFrame,
                        !isDesktop && !isMobile && styles.tabletFrame,
                        isDesktop && styles.desktopFrame,
                    ]}
                >
                    {/* PANEL DE IDENTIDAD (Lateral editorial en escritorio, cabecera compacta en móvil) */}
                    <ImageBackground
                        source={require('../../assets/editorial/legal_atelier_workspace.jpg')}
                        resizeMode="cover"
                        style={[
                            styles.brandPanel,
                            isMobile && styles.brandPanelMobile,
                            isDesktop && styles.brandPanelDesktop,
                        ]}
                        imageStyle={styles.brandBgImage}
                    >
                        <View
                            style={[
                                styles.brandScrim,
                                isMobile && styles.brandScrimMobile,
                                isDesktop && styles.brandScrimDesktop,
                            ]}
                        >
                            {isMobile ? (
                                <View style={styles.mobileBrandRow}>
                                    <Image
                                        source={require('../../assets/logo_transparent.png')}
                                        style={styles.logoImageMobile}
                                        resizeMode="contain"
                                    />
                                    <LanguageSelector compact />
                                </View>
                            ) : (
                                <View style={styles.brandPanelInner}>
                                    <View style={styles.badgeTag}>
                                        <Text style={styles.badgeTagText}>
                                            {copy.brandBadge}
                                        </Text>
                                    </View>

                                    <View style={styles.logoContainer}>
                                        <Image
                                            source={require('../../assets/logo_transparent.png')}
                                            style={styles.logoImage}
                                            resizeMode="contain"
                                        />
                                    </View>

                                    <Image
                                        source={require('../../assets/flourish.png')}
                                        style={styles.flourishImage}
                                        resizeMode="contain"
                                    />

                                    <Text style={styles.brandQuote}>
                                        {copy.brandQuote}
                                    </Text>

                                    <View style={styles.brandPillsRow}>
                                        {copy.brandTags.map((tag) => (
                                            <View key={tag} style={styles.brandPill}>
                                                <Text style={styles.brandPillText}>
                                                    {tag}
                                                </Text>
                                            </View>
                                        ))}
                                    </View>

                                    <View style={styles.brandLine} />

                                    <Text style={styles.brandFootnote}>
                                        {copy.brandFootnote}
                                    </Text>
                                    <Text style={styles.brandMilestone}>
                                        {copy.brandMilestone}
                                    </Text>
                                </View>
                            )}

                            {isMobile ? (
                                <Text style={styles.brandFootnoteMobile}>
                                    {copy.brandFootnote}
                                </Text>
                            ) : null}
                        </View>
                    </ImageBackground>

                    {/* PANEL DE FORMULARIO */}
                    <View
                        style={[
                            styles.formPanel,
                            isMobile && styles.formPanelMobile,
                            isDesktop && styles.formPanelDesktop,
                        ]}
                    >
                        <View style={styles.formPanelInner}>
                            <View style={styles.topMetaRow}>
                                <Text style={styles.formEyebrow}>
                                    {copy.formEyebrow}
                                </Text>
                                {!isMobile ? <LanguageSelector compact /> : null}
                            </View>

                            <View style={styles.headerBlock}>
                                <Text
                                    style={[
                                        styles.formTitle,
                                        isMobile && styles.formTitleMobile,
                                    ]}
                                >
                                    {copy.formTitle}
                                </Text>
                                <Text style={styles.formSubtitle}>
                                    {copy.formSubtitle}
                                </Text>
                                <View style={styles.divider} />
                            </View>

                            {errorMessage ? (
                                <View
                                    style={styles.errorBox}
                                    accessibilityRole="alert"
                                >
                                    <Text style={styles.errorText}>
                                        ⚠ {errorMessage}
                                    </Text>
                                    <TouchableOpacity
                                        onPress={() => setErrorMessage(null)}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        accessibilityLabel="Cerrar mensaje de error"
                                    >
                                        <Text style={styles.errorDismiss}>×</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            <FormInput
                                label={copy.emailLabel}
                                placeholder={copy.emailPlaceholder}
                                value={email}
                                onChangeText={(val) => {
                                    setEmail(val);
                                    if (errorMessage) setErrorMessage(null);
                                }}
                                autoCapitalize="none"
                                keyboardType="email-address"
                                autoComplete="email"
                                textContentType="emailAddress"
                                returnKeyType="next"
                                blurOnSubmit={false}
                                onSubmitEditing={() => passwordInputRef.current?.focus()}
                                editable={!loading}
                            />

                            <FormInput
                                inputRef={passwordInputRef}
                                label={copy.passwordLabel}
                                placeholder={copy.passwordPlaceholder}
                                value={password}
                                onChangeText={(val) => {
                                    setPassword(val);
                                    if (errorMessage) setErrorMessage(null);
                                }}
                                secureTextEntry
                                enablePasswordToggle
                                passwordShowLabel={copy.showPassword}
                                passwordHideLabel={copy.hidePassword}
                                autoComplete="current-password"
                                textContentType="password"
                                returnKeyType="go"
                                onSubmitEditing={handleLogin}
                                onKeyPress={handlePasswordKeyPress}
                                editable={!loading}
                                rightAccessory={
                                    <TouchableOpacity
                                        onPress={() =>
                                            router.push('/(auth)/forgot-password')
                                        }
                                        disabled={loading}
                                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                    >
                                        <Text style={styles.forgotLink}>
                                            {copy.forgotPassword}
                                        </Text>
                                    </TouchableOpacity>
                                }
                            />

                            {capsLockOn ? (
                                <Text style={styles.capsLockText}>
                                    ⇪ {copy.capsLockWarning}
                                </Text>
                            ) : null}

                            <View style={styles.buttonContainer}>
                                <FormButton
                                    title={copy.submitBtn}
                                    onPress={handleLogin}
                                    variant="primary"
                                    loading={loading}
                                />
                            </View>

                            <View style={styles.securityStrip}>
                                <Text style={styles.securityNote}>
                                    {copy.securityNote}
                                </Text>
                            </View>

                            <View style={styles.footerSection}>
                                <View style={styles.footerRow}>
                                    <Text style={styles.footerText}>
                                        {copy.noAccount}
                                    </Text>
                                    <TouchableOpacity
                                        onPress={() => router.push('/(auth)/register')}
                                        disabled={loading}
                                    >
                                        <Text style={styles.registerLink}>
                                            {copy.registerLink}
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                <TouchableOpacity
                                    style={styles.backLink}
                                    onPress={() => router.push('/')}
                                    disabled={loading}
                                >
                                    <Text style={styles.backLinkText}>
                                        {copy.backHome}
                                    </Text>
                                </TouchableOpacity>

                                <View style={styles.legalLinksRow}>
                                    <TouchableOpacity
                                        onPress={() =>
                                            router.push('/politica-privacidad' as any)
                                        }
                                        disabled={loading}
                                    >
                                        <Text style={styles.legalLinkText}>
                                            {copy.privacy}
                                        </Text>
                                    </TouchableOpacity>
                                    <Text style={styles.legalDot}>·</Text>
                                    <TouchableOpacity
                                        onPress={() =>
                                            router.push('/terminos-condiciones' as any)
                                        }
                                        disabled={loading}
                                    >
                                        <Text style={styles.legalLinkText}>
                                            {copy.terms}
                                        </Text>
                                    </TouchableOpacity>
                                    <Text style={styles.legalDot}>·</Text>
                                    <TouchableOpacity
                                        onPress={() =>
                                            router.push('/aviso-privacidad' as any)
                                        }
                                        disabled={loading}
                                    >
                                        <Text style={styles.legalLinkText}>
                                            {copy.notice}
                                        </Text>
                                    </TouchableOpacity>
                                    <Text style={styles.legalDot}>·</Text>
                                    <TouchableOpacity
                                        onPress={() =>
                                            router.push('/ia-transparencia' as any)
                                        }
                                        disabled={loading}
                                    >
                                        <Text style={styles.legalLinkText}>
                                            {copy.aiTransparency}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </View>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

export default function LoginScreen() {
    return (
        <LandingLanguageProvider>
            <LoginScreenContent />
        </LandingLanguageProvider>
    );
}

const styles = StyleSheet.create({
    keyboardContainer: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 36,
        paddingHorizontal: 20,
    },
    scrollContentMobile: {
        paddingVertical: 16,
        paddingHorizontal: 14,
        justifyContent: 'flex-start',
    },
    editorialFrame: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.28)',
        overflow: 'hidden',
        shadowColor: colors.atelierBlack,
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.08,
        shadowRadius: 28,
        elevation: 5,
    },
    tabletFrame: {
        maxWidth: 560,
    },
    desktopFrame: {
        maxWidth: 980,
        flexDirection: 'row',
        minHeight: 580,
    },

    /* ================= PANEL DE IDENTIDAD ================= */
    brandPanel: {
        backgroundColor: colors.atelierBlack,
        overflow: 'hidden',
    },
    brandPanelMobile: {
        width: '100%',
    },
    brandPanelDesktop: {
        flex: 0.92,
        borderRightWidth: 1,
        borderRightColor: 'rgba(197, 168, 128, 0.24)',
    },
    brandBgImage: {
        opacity: 0.34,
    },
    brandScrim: {
        backgroundColor: 'rgba(20, 17, 14, 0.78)',
        paddingHorizontal: 28,
        paddingVertical: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    brandScrimMobile: {
        paddingHorizontal: 18,
        paddingVertical: 18,
        alignItems: 'stretch',
    },
    brandScrimDesktop: {
        flex: 1,
        paddingHorizontal: 38,
        paddingVertical: 48,
    },
    mobileBrandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    logoImageMobile: {
        width: 152,
        height: 44,
    },
    brandFootnoteMobile: {
        color: colors.champagneGold,
        fontSize: 9,
        letterSpacing: 1.8,
        fontWeight: '700',
        fontFamily: typography.sans,
        marginTop: 8,
    },
    brandPanelInner: {
        alignItems: 'center',
        width: '100%',
    },
    badgeTag: {
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.45)',
        backgroundColor: 'rgba(197, 168, 128, 0.1)',
        borderRadius: 999,
        paddingVertical: 5,
        paddingHorizontal: 14,
        marginBottom: 22,
    },
    badgeTagText: {
        color: '#E5CFA2',
        fontSize: 9.5,
        letterSpacing: 2,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    logoContainer: {
        paddingVertical: 4,
        marginBottom: 10,
    },
    logoImage: {
        width: 214,
        height: 62,
    },
    flourishImage: {
        width: 48,
        height: 18,
        marginBottom: 18,
        opacity: 0.9,
    },
    brandQuote: {
        color: '#EAE0D3',
        fontSize: 14.5,
        lineHeight: 23,
        textAlign: 'center',
        fontStyle: 'italic',
        fontFamily: typography.serif,
        marginBottom: 22,
        maxWidth: 300,
    },
    brandPillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 24,
    },
    brandPill: {
        borderWidth: 1,
        borderColor: 'rgba(197, 168, 128, 0.35)',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderRadius: 999,
        paddingVertical: 5,
        paddingHorizontal: 11,
    },
    brandPillText: {
        color: '#F2E5CF',
        fontSize: 10.5,
        fontWeight: '600',
        letterSpacing: 0.4,
        fontFamily: typography.sans,
    },
    brandLine: {
        width: 34,
        height: 1,
        backgroundColor: colors.champagneGold,
        opacity: 0.55,
        marginBottom: 14,
    },
    brandFootnote: {
        color: '#DFC08E',
        fontSize: 9.5,
        letterSpacing: 1.9,
        fontWeight: '700',
        fontFamily: typography.sans,
        textAlign: 'center',
    },
    brandMilestone: {
        color: '#C7BAAB',
        fontSize: 11.5,
        marginTop: 6,
        fontFamily: typography.serif,
        fontStyle: 'italic',
        textAlign: 'center',
    },

    /* ================= PANEL DE FORMULARIO ================= */
    formPanel: {
        backgroundColor: '#FCFAF7',
        paddingHorizontal: 28,
        paddingVertical: 34,
        justifyContent: 'center',
        alignItems: 'center',
    },
    formPanelMobile: {
        paddingHorizontal: 20,
        paddingVertical: 24,
    },
    formPanelDesktop: {
        flex: 1.08,
        paddingHorizontal: 48,
        paddingVertical: 40,
    },
    formPanelInner: {
        width: '100%',
        maxWidth: 390,
    },
    topMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 12,
    },
    headerBlock: {
        alignItems: 'flex-start',
        marginBottom: 22,
    },
    formEyebrow: {
        color: colors.champagneGold,
        fontSize: 10.5,
        letterSpacing: 2.2,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    formTitle: {
        color: colors.atelierBlack,
        fontSize: 28,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 8,
    },
    formTitleMobile: {
        fontSize: 24,
        marginBottom: 6,
    },
    formSubtitle: {
        color: colors.textSecondary,
        fontSize: 13.5,
        lineHeight: 20,
        fontFamily: typography.sans,
    },
    divider: {
        width: 32,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginTop: 14,
        opacity: 0.7,
    },
    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: '#E5B2B7',
        borderRadius: 10,
        paddingVertical: 11,
        paddingHorizontal: 14,
        marginBottom: 18,
    },
    errorText: {
        flex: 1,
        color: colors.error,
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: typography.sans,
    },
    errorDismiss: {
        color: colors.error,
        fontSize: 18,
        fontWeight: '700',
        lineHeight: 18,
    },
    forgotLink: {
        color: colors.champagneGold,
        fontSize: 12,
        fontWeight: '600',
        textDecorationLine: 'underline',
        fontFamily: typography.sans,
    },
    capsLockText: {
        color: '#8D611E',
        fontSize: 11.5,
        fontWeight: '600',
        marginTop: -10,
        marginBottom: 12,
        fontFamily: typography.sans,
    },
    buttonContainer: {
        marginTop: 4,
    },
    securityStrip: {
        marginTop: 12,
        alignItems: 'center',
    },
    securityNote: {
        color: '#8D7E6E',
        fontSize: 11,
        fontFamily: typography.sans,
        textAlign: 'center',
    },
    footerSection: {
        marginTop: 22,
        paddingTop: 18,
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.2)',
        alignItems: 'center',
        gap: 10,
    },
    footerRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    footerText: {
        color: colors.textSecondary,
        fontSize: 13,
        fontFamily: typography.sans,
    },
    registerLink: {
        color: colors.champagneGold,
        fontSize: 13,
        fontWeight: '700',
        textDecorationLine: 'underline',
        fontFamily: typography.sans,
    },
    backLink: {
        paddingVertical: 4,
    },
    backLinkText: {
        color: colors.textSecondary,
        fontSize: 12.5,
        fontFamily: typography.sans,
    },
    legalLinksRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    legalLinkText: {
        color: '#7E6F5E',
        fontSize: 11.5,
        textDecorationLine: 'underline',
        fontFamily: typography.sans,
    },
    legalDot: {
        color: '#B5A897',
        fontSize: 11,
    },
});
