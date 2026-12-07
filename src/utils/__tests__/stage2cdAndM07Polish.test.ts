// ==============================================================================
// ATELIER DIGITAL — PRUEBAS: M07 (D-01..D-03) + ETAPA 2C (C4) + ETAPA 2D (C5)
// Archivo: src/utils/__tests__/stage2cdAndM07Polish.test.ts
// ==============================================================================
// 100% aisladas en memoria / archivos locales (CERO escrituras remotas).
// ==============================================================================

import { test, expect } from '@playwright/test';
import {
    changeMyPassword,
    PASSWORD_MIN_LENGTH,
    validatePasswordChangeInput,
} from '../../services/profileSelfService';
import { pickNativeBrandLogoAsset } from '../../services/brandLogoNative';

declare const require: (id: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');

test.describe('Entrega 1 — M07 (D-01..D-03) + Transversales Etapa 2C (C4) y Etapa 2D (C5)', () => {
    test('C4-T01: validatePasswordChangeInput exige mínimo 8 caracteres, confirmación y clave distinta', () => {
        expect(PASSWORD_MIN_LENGTH).toBe(8);

        const emptyRes = validatePasswordChangeInput({
            currentPassword: '',
            newPassword: '',
            confirmPassword: '',
        });
        expect(emptyRes.isValid).toBe(false);
        expect(emptyRes.errors.currentPassword).toBeTruthy();
        expect(emptyRes.errors.newPassword).toBeTruthy();
        expect(emptyRes.errors.confirmPassword).toBeTruthy();

        const shortRes = validatePasswordChangeInput({
            currentPassword: 'OldPassword1',
            newPassword: '1234567',
            confirmPassword: '1234567',
        });
        expect(shortRes.isValid).toBe(false);
        expect(shortRes.errors.newPassword).toContain('8');

        const sameRes = validatePasswordChangeInput({
            currentPassword: 'SamePassword1',
            newPassword: 'SamePassword1',
            confirmPassword: 'SamePassword1',
        });
        expect(sameRes.isValid).toBe(false);
        expect(sameRes.errors.newPassword).toContain('diferente');

        const mismatchRes = validatePasswordChangeInput({
            currentPassword: 'OldPassword1',
            newPassword: 'NewPassword99',
            confirmPassword: 'OtherPassword99',
        });
        expect(mismatchRes.isValid).toBe(false);
        expect(mismatchRes.errors.confirmPassword).toContain('coincide');

        const validRes = validatePasswordChangeInput({
            currentPassword: 'OldPassword1',
            newPassword: 'NewPassword99',
            confirmPassword: 'NewPassword99',
        });
        expect(validRes.isValid).toBe(true);
    });

    test('C4-T02: changeMyPassword rechaza clave actual errónea en cliente efímero sin tocar sesión principal y actualiza cuando coincide', async () => {
        let updateCalled = false;
        let signOutCalled = false;
        let updatedPayload: any = null;

        const mockMainClient = {
            auth: {
                getUser: async () => ({
                    data: { user: { id: 'u-designer-1', email: 'katherine@atelier.test' } },
                    error: null,
                }),
                updateUser: async (payload: any) => {
                    updateCalled = true;
                    updatedPayload = payload;
                    return { data: { user: { id: 'u-designer-1' } }, error: null };
                },
                signOut: async () => {
                    signOutCalled = true;
                    return { error: null };
                },
            },
        };

        const badVerifier = {
            auth: {
                signInWithPassword: async () => ({
                    data: null,
                    error: { message: 'Invalid login credentials' },
                }),
            },
        };

        const failRes = await changeMyPassword(
            {
                currentPassword: 'WrongPassword1',
                newPassword: 'NewPassword99',
                confirmPassword: 'NewPassword99',
            },
            { dbClient: mockMainClient, verifierClient: badVerifier },
        );

        expect(failRes.success).toBe(false);
        expect(failRes.error).toContain('actual es incorrecta');
        expect(updateCalled).toBe(false);
        expect(signOutCalled).toBe(false);

        let verifiedCreds: any = null;
        const okVerifier = {
            auth: {
                signInWithPassword: async (creds: any) => {
                    verifiedCreds = creds;
                    return { data: { session: { access_token: 'ephemeral' } }, error: null };
                },
            },
        };

        const okRes = await changeMyPassword(
            {
                currentPassword: 'CorrectPassword1',
                newPassword: 'NewPassword99',
                confirmPassword: 'NewPassword99',
            },
            { dbClient: mockMainClient, verifierClient: okVerifier },
        );

        expect(okRes.success).toBe(true);
        expect(okRes.error).toBeNull();
        expect(verifiedCreds).toEqual({
            email: 'katherine@atelier.test',
            password: 'CorrectPassword1',
        });
        expect(updateCalled).toBe(true);
        expect(updatedPayload).toEqual({ password: 'NewPassword99' });
        expect(signOutCalled).toBe(false);
    });

    test('C4-T03: UI habilita cambio de contraseña en sesión para Diseñadora y Admin sin alterar AuthContext', () => {
        const profileSection = fs.readFileSync(
            path.join(ROOT, 'src/components/settings/DesignerSelfProfileSection.tsx'),
            'utf8',
        );
        const adminSettings = fs.readFileSync(
            path.join(ROOT, 'app/(admin)/settings.tsx'),
            'utf8',
        );

        expect(profileSection).toContain("role === 'designer' || role === 'admin'");
        expect(profileSection).toContain('changeMyPassword');
        expect(profileSection).toContain('Cambiar Contraseña en Sesión');
        expect(adminSettings).toContain('DesignerSelfProfileSection');
        expect(adminSettings).toContain("key: 'profile'");
    });

    test('C5-T01: pickNativeBrandLogoAsset valida permisos, cancelación, HEIC, SVG, límite 2 MB y PNG válido con mediaTypes images', async () => {
        // 1. Permiso denegado
        const denied = await pickNativeBrandLogoAsset({
            picker: {
                requestMediaLibraryPermissionsAsync: async () => ({ granted: false }),
                launchImageLibraryAsync: async () => ({ canceled: true }),
            },
        });
        expect(denied.canceled).toBe(false);
        expect(denied.input).toBeNull();
        expect(denied.error).toContain('permiso');

        // 2. Cancelado por el usuario
        const canceled = await pickNativeBrandLogoAsset({
            picker: {
                requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
                launchImageLibraryAsync: async () => ({ canceled: true }),
            },
        });
        expect(canceled.canceled).toBe(true);
        expect(canceled.error).toBeNull();

        // 3. HEIC rechazado explícitamente
        const heic = await pickNativeBrandLogoAsset({
            picker: {
                requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
                launchImageLibraryAsync: async () => ({
                    canceled: false,
                    assets: [
                        {
                            uri: 'file:///photo.heic',
                            fileName: 'IMG_0001.HEIC',
                            mimeType: 'image/heic',
                            fileSize: 120_000,
                        },
                    ],
                }),
            },
        });
        expect(heic.input).toBeNull();
        expect(heic.error).toContain('HEIC');

        // 4. SVG rechazado explícitamente
        const svg = await pickNativeBrandLogoAsset({
            picker: {
                requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
                launchImageLibraryAsync: async () => ({
                    canceled: false,
                    assets: [
                        {
                            uri: 'file:///logo.svg',
                            fileName: 'logo.svg',
                            mimeType: 'image/svg+xml',
                            fileSize: 10_000,
                        },
                    ],
                }),
            },
        });
        expect(svg.input).toBeNull();
        expect(svg.error).toBeTruthy();

        // 5. > 2 MB rechazado
        const oversized = await pickNativeBrandLogoAsset({
            picker: {
                requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
                launchImageLibraryAsync: async () => ({
                    canceled: false,
                    assets: [
                        {
                            uri: 'file:///huge.png',
                            fileName: 'huge.png',
                            mimeType: 'image/png',
                            fileSize: 500_000,
                        },
                    ],
                }),
            },
            fetchBinary: async () => new ArrayBuffer(2 * 1024 * 1024 + 10),
        });
        expect(oversized.input).toBeNull();
        expect(oversized.error).toContain('2 MB');

        // 6. PNG válido verifica mediaTypes: ['images'] y devuelve ArrayBuffer
        let capturedOptions: any = null;
        const ok = await pickNativeBrandLogoAsset({
            picker: {
                requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
                launchImageLibraryAsync: async (opts) => {
                    capturedOptions = opts;
                    return {
                        canceled: false,
                        assets: [
                            {
                                uri: 'file:///atelier-logo.png',
                                fileName: 'atelier-logo.png',
                                mimeType: 'image/png',
                                fileSize: 4096,
                            },
                        ],
                    };
                },
            },
            fetchBinary: async () => new ArrayBuffer(4096),
        });

        expect(capturedOptions?.mediaTypes).toEqual(['images']);
        expect(ok.canceled).toBe(false);
        expect(ok.error).toBeNull();
        expect(ok.input?.fileName).toBe('atelier-logo.png');
        expect(ok.input?.mimeType).toBe('image/png');
        expect(ok.input?.sizeBytes).toBe(4096);
        expect(ok.input?.body).toBeInstanceOf(ArrayBuffer);
    });

    test('M07-D01/D02/D03: Referencia visual TRM M05, limpieza de búsqueda y switch Ocultar anulados', () => {
        const controlTab = fs.readFileSync(
            path.join(ROOT, 'src/components/commercial/FinancialControlTab.tsx'),
            'utf8',
        );
        const studioScreen = fs.readFileSync(
            path.join(ROOT, 'src/components/commercial/FinancialStudioScreen.tsx'),
            'utf8',
        );
        const settingsEditor = fs.readFileSync(
            path.join(ROOT, 'src/components/settings/AtelierSettingsEditor.tsx'),
            'utf8',
        );

        // D-01: Referencia visual TRM M05 sin mutar saldos
        expect(controlTab).toContain('getActiveCurrencyRate');
        expect(controlTab).toContain('Referencia TRM Manual (M05 — solo informativa)');
        expect(controlTab).toContain('solo visual');

        // D-02: Botón ✕ accesible en buscador
        expect(studioScreen).toContain('Limpiar búsqueda');
        expect(studioScreen).toContain("setSearchQuery('')");

        // D-03: Switch Ocultar anulados
        expect(controlTab).toContain('hideVoidMovements');
        expect(controlTab).toContain('Ocultar anulados');

        // C5: Importación dinámica en AtelierSettingsEditor (cero contaminación web/M09)
        expect(settingsEditor).toContain("import('../../services/brandLogoNative')");
    });
});
