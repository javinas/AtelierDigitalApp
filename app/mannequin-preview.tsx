// ==============================================================================
// ATELIER DIGITAL — PREVIEW Y EVALUACIÓN: VISUALIZADOR CORPORAL 3D
// Archivo: app/mannequin-preview.tsx
// ==============================================================================
// Pantalla temporal e independiente para evaluar el prototipo Mannequin3DStudioSandbox
// desde el navegador web sin modificar M02, Flujo B, patronaje ni pantallas de producción.
// 100% reversible: eliminar este archivo retira la ruta por completo.
// ==============================================================================

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Mannequin3DStudioSandbox } from '../src/components/mannequin3d/Mannequin3DStudioSandbox';
import { colors } from '../src/theme/colors';

export default function MannequinPreviewScreen() {
    const params = useLocalSearchParams<{
        returnTo?: string;
        returnLabel?: string;
    }>();

    const safeReturnTo =
        typeof params.returnTo === 'string' &&
        (params.returnTo.startsWith('/(designer)/') || params.returnTo.startsWith('/(admin)/'))
            ? params.returnTo
            : null;
    const safeReturnLabel =
        safeReturnTo && typeof params.returnLabel === 'string' && params.returnLabel.trim()
            ? params.returnLabel.trim()
            : undefined;

    return (
        <View style={styles.container}>
            <StatusBar style="dark" />
            <Mannequin3DStudioSandbox
                closeLabel={safeReturnLabel}
                onClose={() => {
                    if (safeReturnTo) {
                        router.replace(safeReturnTo as any);
                    } else if (router.canGoBack()) {
                        router.back();
                    } else {
                        router.replace('/');
                    }
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
});

