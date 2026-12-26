// ==============================================================================
// ATELIER DIGITAL — MODAL DE EDICIÓN INTEGRAL DE USUARIOS (3 PESTAÑAS · ADMIN)
// Archivo: src/components/admin/AdminEditUserModal.tsx
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import {
    AdminUserItem,
    MAIN_ADMIN_EMAIL,
    MAIN_ADMIN_ID,
    updateAdminUserFull,
} from '../../services/adminService';
import { typography } from '../../theme/typography';
import { UserRole } from '../../types/auth';
import { validateAdminUserUpdate } from '../../utils/adminBackupHelpers';

type EditTab = 'identity' | 'access' | 'crm';

export interface AdminEditUserModalProps {
    visible: boolean;
    user: AdminUserItem | null;
    callerUserId?: string | null;
    onClose: () => void;
    onSaved: (updated: AdminUserItem, message: string) => void;
    onOpenClientRecord?: (clientId: string) => void;
}

const ROLE_OPTIONS: { value: UserRole; label: string; desc: string }[] = [
    { value: 'client', label: 'Clienta', desc: 'Acceso solo al Salón Privado VIP.' },
    { value: 'designer', label: 'Diseñadora', desc: 'Gestión creativa, taller, M01–M15.' },
    { value: 'admin', label: 'Administrador', desc: 'Gobierno total de usuarios, SMTP y backups.' },
];

export const AdminEditUserModal: React.FC<AdminEditUserModalProps> = ({
    visible,
    user,
    callerUserId,
    onClose,
    onSaved,
    onOpenClientRecord,
}) => {
    const { width } = useWindowDimensions();
    const isMobile = width < 640;

    const [activeTab, setActiveTab] = useState<EditTab>('identity');
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [city, setCity] = useState('');
    const [notes, setNotes] = useState('');
    const [role, setRole] = useState<UserRole>('client');
    const [newPassword, setNewPassword] = useState('');
    const [isSuspended, setIsSuspended] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!visible || !user) return;
        let active = true;
        Promise.resolve().then(() => {
            if (!active) return;
            setActiveTab('identity');
            setFullName(user.full_name || '');
            setEmail(user.email || '');
            setPhone(user.phone || '');
            setCity(user.city || '');
            setNotes(user.notes || '');
            setRole(user.role || 'client');
            setNewPassword('');
            setIsSuspended(Boolean(user.is_suspended));
            setErrorMsg(null);
        });
        return () => {
            active = false;
        };
    }, [visible, user]);

    if (!user) return null;

    const isProtectedMainAdmin =
        user.id === MAIN_ADMIN_ID ||
        (user.email || '').toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase();
    const isSelf = Boolean(callerUserId && user.id === callerUserId);

    const handleSave = async () => {
        const validation = validateAdminUserUpdate({
            targetUserId: user.id,
            targetOriginalEmail: user.email,
            callerUserId,
            fullName,
            email,
            role,
            newPassword,
            isSuspended,
        });
        if (!validation.ok) {
            setErrorMsg(validation.error);
            return;
        }

        setSaving(true);
        setErrorMsg(null);
        const suspensionChanged =
            !isProtectedMainAdmin &&
            !isSelf &&
            isSuspended !== Boolean(user.is_suspended);

        const res = await updateAdminUserFull({
            targetUserId: user.id,
            targetOriginalEmail: user.email,
            fullName,
            email,
            phone,
            city,
            notes,
            role,
            newPassword: newPassword.trim() || undefined,
            isSuspended: suspensionChanged ? isSuspended : undefined,
        });
        setSaving(false);

        if (!res.success || !res.user) {
            setErrorMsg(res.error || 'No se pudieron guardar los cambios.');
            return;
        }
        onSaved(res.user, res.message || 'Usuario actualizado correctamente.');
        onClose();
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={s.overlay}>
                <View style={[s.sheet, isMobile && s.sheetMobile]}>
                    {/* CABECERA */}
                    <View style={s.header}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={s.eyebrow}>✦ EDICIÓN INTEGRAL DE USUARIO · ADMIN</Text>
                            <Text style={s.title} numberOfLines={1}>
                                {user.full_name || user.email}
                            </Text>
                        </View>
                        <TouchableOpacity style={s.closeBtn} onPress={onClose} activeOpacity={0.8}>
                            <Text style={s.closeBtnText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* PESTAÑAS INTERNAS */}
                    <View style={s.tabsBar}>
                        {(
                            [
                                { key: 'identity', label: '1. Datos e Identidad' },
                                { key: 'access', label: '2. Rol, Acceso y Clave' },
                                { key: 'crm', label: '3. Ficha M01 & Estado' },
                            ] as { key: EditTab; label: string }[]
                        ).map((t) => {
                            const active = activeTab === t.key;
                            return (
                                <TouchableOpacity
                                    key={t.key}
                                    style={[s.tabBtn, active && s.tabBtnActive]}
                                    onPress={() => setActiveTab(t.key)}
                                >
                                    <Text style={[s.tabBtnText, active && s.tabBtnTextActive]}>
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    <ScrollView style={s.body} contentContainerStyle={s.bodyContent}>
                        {errorMsg ? (
                            <View style={s.errorBox}>
                                <Text style={s.errorText}>⚠ {errorMsg}</Text>
                            </View>
                        ) : null}

                        {activeTab === 'identity' ? (
                            <View style={{ gap: 10 }}>
                                <Text style={s.label}>Nombre completo *</Text>
                                <TextInput
                                    style={s.input}
                                    value={fullName}
                                    onChangeText={setFullName}
                                    placeholder="Nombre y apellidos"
                                />

                                <Text style={s.label}>Correo electrónico de acceso *</Text>
                                <TextInput
                                    style={s.input}
                                    value={email}
                                    onChangeText={setEmail}
                                    autoCapitalize="none"
                                    keyboardType="email-address"
                                    placeholder="correo@ejemplo.com"
                                />
                                <Text style={s.hint}>
                                    Se sincroniza automáticamente en Supabase Auth, Perfil, Ficha M01 y Campañas M15.
                                </Text>

                                <View style={[s.twoCol, isMobile && { flexDirection: 'column' }]}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={s.label}>Teléfono / WhatsApp</Text>
                                        <TextInput
                                            style={s.input}
                                            value={phone}
                                            onChangeText={setPhone}
                                            placeholder="+57 300 000 0000"
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={s.label}>Ciudad</Text>
                                        <TextInput
                                            style={s.input}
                                            value={city}
                                            onChangeText={setCity}
                                            placeholder="Ej: Barranquilla, Colombia"
                                        />
                                    </View>
                                </View>
                            </View>
                        ) : activeTab === 'access' ? (
                            <View style={{ gap: 12 }}>
                                <Text style={s.label}>Rol del sistema</Text>
                                <View style={{ gap: 8 }}>
                                    {ROLE_OPTIONS.map((opt) => {
                                        const active = role === opt.value;
                                        const disabled = (isProtectedMainAdmin || isSelf) && opt.value !== 'admin';
                                        return (
                                            <TouchableOpacity
                                                key={opt.value}
                                                style={[
                                                    s.roleCard,
                                                    active && s.roleCardActive,
                                                    disabled && { opacity: 0.45 },
                                                ]}
                                                disabled={disabled}
                                                onPress={() => setRole(opt.value)}
                                            >
                                                <View style={{ flex: 1 }}>
                                                    <Text style={[s.roleTitle, active && { color: '#FAF6EE' }]}>
                                                        {active ? '✓ ' : ''}{opt.label}
                                                    </Text>
                                                    <Text style={[s.roleDesc, active && { color: '#D8C8B0' }]}>
                                                        {opt.desc}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                <View style={s.divider} />

                                <Text style={s.label}>Restablecer contraseña (opcional)</Text>
                                <TextInput
                                    style={s.input}
                                    value={newPassword}
                                    onChangeText={setNewPassword}
                                    secureTextEntry
                                    placeholder="Dejar vacío para conservar la contraseña actual (mín. 6 caracteres)"
                                />

                                <View style={s.divider} />

                                <Text style={s.label}>Estado de la cuenta</Text>
                                <TouchableOpacity
                                    style={[
                                        s.statusToggle,
                                        isSuspended && s.statusToggleSuspended,
                                        (isProtectedMainAdmin || isSelf) && { opacity: 0.5 },
                                    ]}
                                    disabled={isProtectedMainAdmin || isSelf}
                                    onPress={() => setIsSuspended((v) => !v)}
                                >
                                    <Text style={s.statusToggleTitle}>
                                        {isSuspended
                                            ? '⛔ Cuenta Suspendida (sin acceso al sistema)'
                                            : '✓ Cuenta Activa (acceso permitido)'}
                                    </Text>
                                    <Text style={s.statusToggleHint}>
                                        {isProtectedMainAdmin || isSelf
                                            ? 'Protegido: el Administrador Principal no puede suspenderse.'
                                            : 'Toca aquí para suspender o reactivar sin perder historial.'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={{ gap: 10 }}>
                                <View style={s.infoBox}>
                                    <Text style={s.infoLine}>
                                        <Text style={{ fontWeight: '700' }}>ID de cuenta: </Text>
                                        {user.id}
                                    </Text>
                                    <Text style={s.infoLine}>
                                        <Text style={{ fontWeight: '700' }}>Registrado: </Text>
                                        {user.created_at ? new Date(user.created_at).toLocaleString('es-CO') : '—'}
                                    </Text>
                                    <Text style={s.infoLine}>
                                        <Text style={{ fontWeight: '700' }}>Último inicio de sesión: </Text>
                                        {user.last_sign_in_at
                                            ? new Date(user.last_sign_in_at).toLocaleString('es-CO')
                                            : 'Sin registro reciente'}
                                    </Text>
                                    <Text style={s.infoLine}>
                                        <Text style={{ fontWeight: '700' }}>Ficha M01 vinculada: </Text>
                                        {user.client_id ? 'Sí · Sincronizada' : 'Sin ficha M01 asociada'}
                                    </Text>
                                </View>

                                <Text style={s.label}>Notas administrativas / ficha M01</Text>
                                <TextInput
                                    style={[s.input, { minHeight: 90, textAlignVertical: 'top' }]}
                                    multiline
                                    value={notes}
                                    onChangeText={setNotes}
                                    placeholder="Observaciones internas de la clienta o cuenta..."
                                />

                                {user.client_id && onOpenClientRecord ? (
                                    <TouchableOpacity
                                        style={s.secondaryBtn}
                                        onPress={() => {
                                            onClose();
                                            onOpenClientRecord(user.client_id!);
                                        }}
                                    >
                                        <Text style={s.secondaryBtnText}>
                                            Abrir Ficha Completa en Directorio M01 →
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        )}
                    </ScrollView>

                    {/* PIE */}
                    <View style={s.footer}>
                        <TouchableOpacity style={s.cancelBtn} onPress={onClose} disabled={saving}>
                            <Text style={s.cancelBtnText}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={s.saveBtn}
                            onPress={handleSave}
                            disabled={saving}
                            activeOpacity={0.85}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color="#F5E7CE" />
                            ) : (
                                <Text style={s.saveBtnText}>💾 Guardar cambios del usuario</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const s = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.76)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    sheet: {
        width: '100%',
        maxWidth: 640,
        maxHeight: '90%',
        backgroundColor: '#FAF7F2',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#C8A870',
        overflow: 'hidden',
    },
    sheetMobile: { maxHeight: '94%', borderRadius: 12 },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 2,
        borderBottomColor: '#C8A870',
    },
    eyebrow: { color: '#C8A870', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
    title: { color: '#FAF6EE', fontSize: 18, fontWeight: '700', fontFamily: typography.serif, marginTop: 2 },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#2B251F',
        borderWidth: 1,
        borderColor: '#564736',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: { color: '#FAF6EE', fontSize: 14, fontWeight: '700' },
    tabsBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        padding: 12,
        backgroundColor: '#F3ECE0',
        borderBottomWidth: 1,
        borderBottomColor: '#E2D4BC',
    },
    tabBtn: {
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    tabBtnActive: { backgroundColor: '#171411', borderColor: '#C8A870' },
    tabBtnText: { fontSize: 11.5, fontWeight: '700', color: '#4A4036' },
    tabBtnTextActive: { color: '#F5E7CE' },
    body: { flex: 1 },
    bodyContent: { padding: 16, gap: 10 },
    errorBox: {
        backgroundColor: '#FDEEEE',
        borderWidth: 1,
        borderColor: '#E8B2B2',
        borderRadius: 9,
        padding: 10,
    },
    errorText: { color: '#9C1C28', fontSize: 12, fontWeight: '700' },
    label: { fontSize: 12, fontWeight: '700', color: '#4A4036' },
    hint: { fontSize: 11, color: '#7A6E61', lineHeight: 16 },
    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D9C8AE',
        borderRadius: 9,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13,
        color: '#171411',
    },
    twoCol: { flexDirection: 'row', gap: 10 },
    roleCard: {
        padding: 11,
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    roleCardActive: { backgroundColor: '#171411', borderColor: '#C8A870' },
    roleTitle: { fontSize: 13, fontWeight: '800', color: '#171411' },
    roleDesc: { fontSize: 11.5, color: '#6E6359', marginTop: 2 },
    divider: { height: 1, backgroundColor: '#E5DAC8', marginVertical: 4 },
    statusToggle: {
        padding: 12,
        borderRadius: 10,
        backgroundColor: '#EDF6F0',
        borderWidth: 1,
        borderColor: '#B8DEC5',
        gap: 3,
    },
    statusToggleSuspended: { backgroundColor: '#FDEEEE', borderColor: '#E8B2B2' },
    statusToggleTitle: { fontSize: 12.5, fontWeight: '800', color: '#171411' },
    statusToggleHint: { fontSize: 11, color: '#5A4F44' },
    infoBox: {
        backgroundColor: '#F3ECE0',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E0D0B5',
        padding: 12,
        gap: 4,
    },
    infoLine: { fontSize: 12, color: '#3E352D' },
    secondaryBtn: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 9,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#C8A870',
        alignItems: 'center',
    },
    secondaryBtnText: { fontSize: 12, fontWeight: '800', color: '#171411' },
    footer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 10,
        padding: 14,
        backgroundColor: '#F3ECE0',
        borderTopWidth: 1,
        borderTopColor: '#E2D4BC',
    },
    cancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 9,
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    cancelBtnText: { fontSize: 12, fontWeight: '700', color: '#4A4036' },
    saveBtn: {
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 9,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
    },
    saveBtnText: { fontSize: 12, fontWeight: '800', color: '#F5E7CE' },
});
