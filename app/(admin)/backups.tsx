// ==============================================================================
// ATELIER DIGITAL — RUTA ADMIN: CENTRO DE RESPALDOS LOCALES DE BASE DE DATOS
// Archivo: app/(admin)/backups.tsx
// ==============================================================================

import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { AdminBackupCenterPanel } from '../../src/components/admin/AdminBackupCenterPanel';
import { typography } from '../../src/theme/typography';

export default function AdminBackupsRoute() {
    const { role } = useAuth();
    if (role !== 'admin') return null;

    return (
        <ScrollView style={s.root} contentContainerStyle={s.content}>
            <StatusBar style="dark" />
            <View style={s.topRow}>
                <TouchableOpacity
                    style={s.backBtn}
                    onPress={() => router.replace('/(admin)')}
                    activeOpacity={0.82}
                >
                    <Text style={s.backBtnText}>← Volver a Administración</Text>
                </TouchableOpacity>
                <Text style={s.title}>Respaldos & Recuperación</Text>
            </View>
            <AdminBackupCenterPanel />
        </ScrollView>
    );
}

const s = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#F8F2E9' },
    content: {
        padding: 18,
        paddingBottom: 42,
        maxWidth: 1200,
        width: '100%',
        alignSelf: 'center',
        gap: 14,
    },
    topRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    backBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
    },
    backBtnText: { fontSize: 12, fontWeight: '700', color: '#171411' },
    title: { fontSize: 20, fontWeight: '700', color: '#171411', fontFamily: typography.serif },
});
