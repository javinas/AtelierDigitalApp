// ==============================================================================
// ATELIER DIGITAL — LÍNEA DE TIEMPO EDITORIAL CONFIGURABLE DE EVENTOS
// Archivo: src/components/journal/EventTimelineBar.tsx
// ==============================================================================
// Muestra las 6 etapas oficiales del evento controladas manualmente desde
// administración (nunca cambia automáticamente por fecha).
// ==============================================================================

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import {
    EDITORIAL_EVENT_STATUSES,
    EDITORIAL_EVENT_STATUS_LABELS,
    EditorialEventStatus,
} from '../../types/editorial';
import { SupportedLandingLanguage } from '../../i18n/landingTranslations';

export interface EventTimelineBarProps {
    status: EditorialEventStatus;
    lang: SupportedLandingLanguage;
    variant?: 'dark' | 'light';
}

export function EventTimelineBar({
    status,
    lang,
    variant = 'dark',
}: EventTimelineBarProps) {
    const activeIndex = EDITORIAL_EVENT_STATUS_LABELS[status]?.stepIndex ?? 0;
    const isDark = variant === 'dark';

    return (
        <View style={styles.root}>
            <Text style={[styles.eyebrow, isDark ? styles.eyebrowDark : styles.eyebrowLight]}>
                {lang === 'en' ? 'EVENT TIMELINE' : 'LÍNEA DE TIEMPO DEL EVENTO'}
            </Text>
            <View style={styles.stepsWrap}>
                {EDITORIAL_EVENT_STATUSES.map((code, idx) => {
                    const meta = EDITORIAL_EVENT_STATUS_LABELS[code];
                    const isActive = idx === activeIndex;
                    const isCompleted = idx < activeIndex;
                    const label = lang === 'en' ? meta.labelEn : meta.labelEs;

                    return (
                        <View
                            key={code}
                            style={[
                                styles.stepChip,
                                isDark ? styles.stepChipDark : styles.stepChipLight,
                                isActive && styles.stepChipActive,
                                isCompleted && (isDark ? styles.stepChipDoneDark : styles.stepChipDoneLight),
                            ]}
                        >
                            <View
                                style={[
                                    styles.stepDot,
                                    isActive && styles.stepDotActive,
                                    isCompleted && styles.stepDotDone,
                                ]}
                            />
                            <Text
                                style={[
                                    styles.stepText,
                                    isDark ? styles.stepTextDark : styles.stepTextLight,
                                    isActive && styles.stepTextActive,
                                ]}
                            >
                                {label}
                            </Text>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        gap: 10,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2.2,
        fontFamily: typography.sans,
    },
    eyebrowDark: {
        color: colors.champagneGold,
    },
    eyebrowLight: {
        color: colors.bronze,
    },
    stepsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    stepChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
    },
    stepChipDark: {
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderColor: 'rgba(229, 217, 200, 0.18)',
    },
    stepChipLight: {
        backgroundColor: '#F5EFE6',
        borderColor: colors.sand,
    },
    stepChipActive: {
        backgroundColor: 'rgba(194, 161, 108, 0.22)',
        borderColor: colors.champagneGold,
    },
    stepChipDoneDark: {
        borderColor: 'rgba(194, 161, 108, 0.45)',
    },
    stepChipDoneLight: {
        borderColor: colors.bronze,
    },
    stepDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(181, 168, 152, 0.5)',
    },
    stepDotActive: {
        backgroundColor: colors.champagneGold,
    },
    stepDotDone: {
        backgroundColor: colors.bronze,
    },
    stepText: {
        fontSize: 11,
        fontFamily: typography.sans,
        fontWeight: '500',
    },
    stepTextDark: {
        color: 'rgba(249, 246, 240, 0.65)',
    },
    stepTextLight: {
        color: colors.textSecondary,
    },
    stepTextActive: {
        color: colors.champagneGold,
        fontWeight: '700',
    },
});
