import React, { useState } from 'react';
import {
    Image,
    Linking,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { useLandingLanguage } from '../context/LandingLanguageContext';
import { useAtelierSettings } from '../context/AtelierSettingsContext';
import {
    buildInstagramUrl,
    formatAtelierPublicLocation,
    normalizeInstagramHandle,
} from '../utils/atelierFormatters';
import { trackSocialMediaClick } from '../services/webAnalyticsTracker';

export default function PublicFooter() {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 860;
    const { t } = useLandingLanguage();
    const { publicSettings, logoUrl } = useAtelierSettings();
    const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
    const f = t.footer;
    const effectiveLogoUrl = logoUrl && logoUrl !== failedLogoUrl ? logoUrl : null;

    const instagramHandle = normalizeInstagramHandle(publicSettings.instagram_handle);
    const instagramUrl = buildInstagramUrl(publicSettings.instagram_handle);
    const publicLocation = formatAtelierPublicLocation(
        publicSettings.city,
        publicSettings.country,
    );

    const openInstagram = () => {
        trackSocialMediaClick('instagram', 'public_footer');
        Linking.openURL(instagramUrl).catch((err) =>
            console.warn('Error al abrir Instagram:', err)
        );
    };

    return (
        <View style={styles.footerRoot}>
            <View style={styles.container}>
                {/* Brand & Mission Banner */}
                <View style={styles.topBanner}>
                    <View style={styles.brandColumn}>
                        <Image
                            source={
                                effectiveLogoUrl
                                    ? { uri: effectiveLogoUrl }
                                    : require('../../assets/logo_transparent.png')
                            }
                            onError={() => {
                                if (logoUrl) setFailedLogoUrl(logoUrl);
                            }}
                            style={styles.logoImage}
                            resizeMode="contain"
                        />
                        <Text style={styles.brandMotto}>
                            {f.motto}
                        </Text>
                        <Text style={styles.brandDescription}>
                            {f.brandDesc}
                        </Text>
                    </View>

                    {/* Navigation Columns */}
                    <View style={[styles.linksGrid, isDesktop && styles.linksGridDesktop]}>
                        <View style={styles.column}>
                            <Text style={styles.columnTitle}>{f.col1Title}</Text>
                            <TouchableOpacity onPress={() => router.push('/')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.home}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/diseno')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.design}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/creacion')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.creation}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/exclusividad')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.exclusivity}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/servicios')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.services}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/contacto')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.contact}</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.column}>
                            <Text style={styles.columnTitle}>{f.col2Title}</Text>
                            <TouchableOpacity onPress={() => router.push('/servicios')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.line1}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/servicios')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.line2}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/servicios')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.line3}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/servicios')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.line4}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/servicios')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.line5}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/servicios')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.line6}</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.column}>
                            <Text style={styles.columnTitle}>{f.col3Title}</Text>
                            <TouchableOpacity
                                onPress={() => router.push('/terminos-condiciones' as any)}
                                style={styles.linkItem}
                            >
                                <Text style={styles.linkText}>{f.terms}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => router.push('/politica-privacidad' as any)}
                                style={styles.linkItem}
                            >
                                <Text style={styles.linkText}>{f.privacyPolicy}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => router.push('/aviso-privacidad' as any)}
                                style={styles.linkItem}
                            >
                                <Text style={styles.linkText}>{f.privacyNotice}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => router.push('/politica-cookies' as any)}
                                style={styles.linkItem}
                            >
                                <Text style={styles.linkText}>{f.cookiePolicy}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => router.push('/ia-transparencia' as any)}
                                style={styles.linkItem}
                            >
                                <Text style={styles.linkText}>{f.aiTransparency}</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.column}>
                            <Text style={styles.columnTitle}>{f.col4Title}</Text>
                            <TouchableOpacity onPress={() => router.push('/(auth)/login')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.login}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/(auth)/register')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.register}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.push('/contacto')} style={styles.linkItem}>
                                <Text style={styles.linkText}>{f.quoteArco}</Text>
                            </TouchableOpacity>

                            <View style={styles.instagramBlock}>
                                <Text style={styles.socialTitle}>{f.socialTitle}</Text>
                                <TouchableOpacity
                                    style={styles.instagramButton}
                                    onPress={openInstagram}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.instagramButtonText}>{instagramHandle}</Text>
                                    <Text style={styles.instagramArrow}>↗</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </View>

                {/* Flourish Divider */}
                <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Image
                        source={require('../../assets/flourish.png')}
                        style={styles.flourishIcon}
                        resizeMode="contain"
                    />
                    <View style={styles.dividerLine} />
                </View>

                {/* Bottom Bar: Copyright, Legal Quick Links & Location */}
                <View style={[styles.bottomBar, isDesktop && styles.bottomBarDesktop]}>
                    <Text style={styles.copyrightText}>
                        {f.copyright}
                    </Text>

                    <View style={styles.bottomLegalLinks}>
                        <TouchableOpacity onPress={() => router.push('/politica-privacidad' as any)}>
                            <Text style={styles.bottomLegalLinkText}>{f.privacyPolicy}</Text>
                        </TouchableOpacity>
                        <Text style={styles.bottomLegalDot}>·</Text>
                        <TouchableOpacity onPress={() => router.push('/terminos-condiciones' as any)}>
                            <Text style={styles.bottomLegalLinkText}>{f.terms}</Text>
                        </TouchableOpacity>
                        <Text style={styles.bottomLegalDot}>·</Text>
                        <TouchableOpacity onPress={() => router.push('/politica-cookies' as any)}>
                            <Text style={styles.bottomLegalLinkText}>{f.cookiePolicy}</Text>
                        </TouchableOpacity>
                        <Text style={styles.bottomLegalDot}>·</Text>
                        <TouchableOpacity onPress={() => router.push('/ia-transparencia' as any)}>
                            <Text style={styles.bottomLegalLinkText}>{f.aiTransparency}</Text>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.locationText}>
                        {publicLocation || f.location}
                    </Text>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    footerRoot: {
        backgroundColor: '#13100E',
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
        paddingTop: 54,
        paddingBottom: 36,
    },
    container: {
        maxWidth: 1360,
        marginHorizontal: 'auto',
        width: '100%',
        paddingHorizontal: 24,
    },
    topBanner: {
        flexDirection: 'column',
        gap: 36,
    },
    brandColumn: {
        maxWidth: 440,
    },
    logoImage: {
        width: 175,
        height: 44,
        marginBottom: 16,
    },
    brandMotto: {
        color: colors.champagneGold,
        fontSize: 14,
        fontFamily: typography.serif,
        fontStyle: 'italic',
        marginBottom: 12,
        letterSpacing: 0.5,
    },
    brandDescription: {
        color: '#9C9185',
        fontSize: 13,
        lineHeight: 20,
        fontFamily: typography.sans,
    },
    linksGrid: {
        flexDirection: 'column',
        gap: 28,
    },
    linksGridDesktop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        flex: 1,
    },
    column: {
        minWidth: 150,
    },
    columnTitle: {
        color: colors.champagneGold,
        fontSize: 10.5,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 14,
        fontFamily: typography.sans,
    },
    linkItem: {
        paddingVertical: 5,
    },
    linkText: {
        color: '#D4C8B8',
        fontSize: 13,
        fontFamily: typography.sans,
        letterSpacing: 0.3,
    },
    instagramBlock: {
        marginTop: 18,
    },
    socialTitle: {
        color: colors.champagneGold,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 8,
        fontFamily: typography.sans,
    },
    instagramButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(167, 131, 80, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.35)',
        borderRadius: 4,
        alignSelf: 'flex-start',
    },
    instagramButtonText: {
        color: '#F8F2E9',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    instagramArrow: {
        color: colors.champagneGold,
        fontSize: 12,
    },
    dividerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginVertical: 36,
        gap: 16,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: 'rgba(167, 131, 80, 0.25)',
    },
    flourishIcon: {
        width: 32,
        height: 16,
        opacity: 0.85,
    },
    bottomBar: {
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
    },
    bottomBarDesktop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    copyrightText: {
        color: '#766B62',
        fontSize: 12,
        fontFamily: typography.sans,
        textAlign: 'center',
    },
    bottomLegalLinks: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        justifyContent: 'center',
    },
    bottomLegalLinkText: {
        color: '#9C9185',
        fontSize: 11.5,
        fontFamily: typography.sans,
        textDecorationLine: 'underline',
    },
    bottomLegalDot: {
        color: colors.champagneGold,
        fontSize: 11,
    },
    locationText: {
        color: colors.champagneGold,
        fontSize: 11,
        letterSpacing: 2,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
});
