// ==============================================================================
// ATELIER DIGITAL — NAVEGACIÓN DEL SALÓN PRIVADO DE CLIENTA (M09 2.0)
// Archivo: src/components/portalClient/PortalSectionNav.tsx
// ==============================================================================

import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { typography } from '../../theme/typography';
import { PortalResponsiveMetrics } from '../../types/portal';
import { PortalSectionKey, PortalSectionNavItem } from '../../utils/portalCreationProgress';
import { PortalSalonIcon, PortalSalonIconName } from './PortalSalonIcons';

export interface PortalSectionNavProps {
    sections: PortalSectionNavItem[];
    activeSection: PortalSectionKey;
    onSelectSection: (section: PortalSectionKey) => void;
    responsive: PortalResponsiveMetrics;
}

function resolveSectionIcon(key: PortalSectionKey): PortalSalonIconName {
    switch (key) {
        case 'creations':
            return 'dress';
        case 'fittings':
            return 'fitting';
        case 'appointments':
            return 'calendar';
        case 'quotations':
            return 'quote';
        case 'measurements':
            return 'ruler';
        case 'maison':
            return 'spark';
        case 'all':
        default:
            return 'crown';
    }
}

export const PortalSectionNav: React.FC<PortalSectionNavProps> = ({
    sections,
    activeSection,
    onSelectSection,
    responsive,
}) => {
    if (sections.length <= 1) {
        return null;
    }

    const renderPill = (item: PortalSectionNavItem) => {
        const isActive = activeSection === item.key;
        return (
            <TouchableOpacity
                key={item.key}
                style={[styles.pill, isActive && styles.pillActive]}
                onPress={() => onSelectSection(item.key)}
                activeOpacity={0.82}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
            >
                <PortalSalonIcon
                    name={resolveSectionIcon(item.key)}
                    size={14}
                    color={isActive ? '#DFBD83' : '#8A6A4A'}
                    fillAccent="transparent"
                />
                <Text style={[styles.pillText, isActive && styles.pillTextActive]}>
                    {item.label}
                </Text>
                {typeof item.count === 'number' && (
                    <View style={[styles.countChip, isActive && styles.countChipActive]}>
                        <Text
                            style={[styles.countChipText, isActive && styles.countChipTextActive]}
                        >
                            {item.count}
                        </Text>
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    if (responsive.isMobile) {
        return (
            <View style={styles.navContainer}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalRow}
                >
                    {sections.map(renderPill)}
                </ScrollView>
            </View>
        );
    }

    return (
        <View style={styles.navContainer}>
            <View style={styles.wrapRow}>{sections.map(renderPill)}</View>
        </View>
    );
};

const styles = StyleSheet.create({
    navContainer: {
        marginBottom: 20,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#E6D9C8',
    },
    horizontalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingRight: 8,
    },
    wrapRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#E0D2BE',
        backgroundColor: '#F5EDE2',
    },
    pillActive: {
        backgroundColor: '#171411',
        borderColor: '#A78350',
    },
    pillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6E5544',
        fontFamily: typography.sans,
        letterSpacing: 0.3,
    },
    pillTextActive: {
        color: '#F8F2E9',
    },
    countChip: {
        backgroundColor: '#EAE0D2',
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 2,
        minWidth: 20,
        alignItems: 'center',
    },
    countChipActive: {
        backgroundColor: '#DFBD83',
    },
    countChipText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E5544',
    },
    countChipTextActive: {
        color: '#171411',
    },
});
