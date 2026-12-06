// ==============================================================================
// ATELIER DIGITAL — RUTA PÚBLICA INDEXABLE: /journal (THE JOURNAL / EL JOURNAL)
// Archivo: app/journal/index.tsx
// ==============================================================================

import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import PublicHeader from '../../src/components/PublicHeader';
import PublicFooter from '../../src/components/PublicFooter';
import {
    LandingLanguageProvider,
    useLandingLanguage,
} from '../../src/context/LandingLanguageContext';
import { LanguageSelector } from '../../src/components/LanguageSelector';
import { EditorialJournalSection } from '../../src/components/journal/EditorialJournalSection';
import { applyEditorialSeoMetadata } from '../../src/utils/editorialSeo';
import { colors } from '../../src/theme/colors';

function JournalIndexContent() {
    const { language } = useLandingLanguage();
    const isEn = language === 'en';

    useEffect(() => {
        applyEditorialSeoMetadata({
            title: isEn
                ? 'The Journal · Events, News & Press | By Katherine Carroll'
                : 'El Journal · Eventos, Noticias y Prensa | By Katherine Carroll',
            description: isEn
                ? 'Stories, events, Runway 7 New York Fashion Week showcase and press dispatches from Colombian couture house By Katherine Carroll.'
                : 'Historias, eventos, participación en Runway 7 durante la temporada de New York Fashion Week y prensa de By Katherine Carroll.',
            lang: language,
            path: '/journal',
            ogType: 'website',
        });
    }, [isEn, language]);

    return (
        <ScrollView
            style={styles.root}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            <StatusBar style="light" />
            <PublicHeader currentRoute="journal" />

            <View style={styles.langBar}>
                <View style={styles.langBarInner}>
                    <LanguageSelector />
                </View>
            </View>

            <EditorialJournalSection lang={language} mode="full_journal" />

            <PublicFooter />
        </ScrollView>
    );
}

export default function JournalIndexScreen() {
    return (
        <LandingLanguageProvider>
            <JournalIndexContent />
        </LandingLanguageProvider>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    content: {
        flexGrow: 1,
    },
    langBar: {
        width: '100%',
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(194, 161, 108, 0.22)',
        paddingVertical: 10,
        paddingHorizontal: 20,
    },
    langBarInner: {
        maxWidth: 1220,
        width: '100%',
        alignSelf: 'center',
        alignItems: 'flex-end',
    },
});
