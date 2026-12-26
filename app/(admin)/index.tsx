// ==============================================================================
// ATELIER DIGITAL — PANEL DE ADMINISTRACIÓN PRINCIPAL
// Archivo: app/(admin)/index.tsx
// ==============================================================================
// Interfaz administrativa para el Administrador Principal (jairo.vinas@gmail.com).
// Permite consultar usuarios y gestionar roles mediante la Edge Function autorizada,
// con estricta protección contra degradaciones y respetando la identidad visual
// de By Katherine Carroll · Atelier de Autor.
// ==============================================================================

import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as XLSX from 'xlsx';
import { AdminBackupCenterPanel } from '../../src/components/admin/AdminBackupCenterPanel';
import { AdminEditUserModal } from '../../src/components/admin/AdminEditUserModal';
import { useAuth } from '../../src/context/AuthContext';
import { useJournalShowcaseSummary } from '../../src/hooks/useJournalShowcaseSummary';
import { usePendingRegistrationsCount } from '../../src/hooks/usePendingRegistrationsCount';
import {
    AdminBackupLogItem,
    fetchAdminBackupLogs,
} from '../../src/services/adminBackupService';
import { supabase } from '../../src/supabase';
import { colors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { UserRole } from '../../src/types/auth';
import {
    AdminUserItem,
    createAdminUser,
    deleteUser,
    fetchAdminUsers,
    MAIN_ADMIN_EMAIL,
    MAIN_ADMIN_ID,
} from '../../src/services/adminService';

const RUNWAY7_POSTER = require('../../assets/journal/runway7/save-the-date-courtyard.jpg');
const BRAND_LOGO = require('../../assets/logo_transparent.png');
const NAV_IMG_SECURITY = require('../../assets/cards/card_security.jpg');
const NAV_IMG_SETTINGS = require('../../assets/editorial/legal_atelier_workspace.jpg');
const NAV_IMG_SMTP = require('../../assets/editorial/legal_editorial_archive.jpg');
const NAV_IMG_CLIENTS = require('../../assets/cards/card_clients.jpg');
const NAV_IMG_M09 = require('../../assets/editorial/portal_salon_hero.jpg');
const NAV_IMG_FINANCES = require('../../assets/cards/card_creations.jpg');
const NAV_IMG_M11 = require('../../assets/cards/card_m11_executive.jpg');
const EDITORIAL_AVATARS = [
    require('../../assets/avatars/avatar_editorial_01.jpg'),
    require('../../assets/avatars/avatar_editorial_02.jpg'),
    require('../../assets/avatars/avatar_editorial_03.jpg'),
    require('../../assets/avatars/avatar_editorial_04.jpg'),
    require('../../assets/avatars/avatar_editorial_05.jpg'),
    require('../../assets/avatars/avatar_editorial_06.jpg'),
];

function getEditorialAvatarForUser(userId: string) {
    let hash = 0;
    for (let i = 0; i < userId.length; i += 1) {
        hash = (hash * 31 + userId.charCodeAt(i)) % 997;
    }
    return EDITORIAL_AVATARS[Math.abs(hash) % EDITORIAL_AVATARS.length];
}

interface UserEnrichmentInfo {
    clientId?: string;
    phone?: string | null;
    city?: string | null;
    photoUrl?: string | null;
    portalStatus?: 'active' | 'invited' | 'suspended' | 'revoked' | null;
}

function isSyntheticOrArchivedAccount(u: AdminUserItem): boolean {
    const name = (u.full_name || '').toLowerCase();
    const email = (u.email || '').toLowerCase();
    return (
        name.includes('[pilot') ||
        name.includes('archived') ||
        name.includes('deshabilitada') ||
        name.includes('prueba') ||
        email.endsWith('.invalid') ||
        email.endsWith('.test') ||
        /^clienta0\d@/.test(email) ||
        /^prueba\d*@/.test(email)
    );
}

type FilterRole = 'all' | 'admin' | 'designer' | 'client';
type AdminTab = 'overview' | 'users' | 'backups';

const USERS_PER_PAGE = 8;

export default function AdminHomeScreen() {
    const { profile, signOut } = useAuth();
    const { width } = useWindowDimensions();
    const journalShowcase = useJournalShowcaseSummary();
    const { pendingCount: pendingRegistrationsCount } = usePendingRegistrationsCount();
    const isDesktop = width >= 960;
    const isMobile = width < 680;

    // Navegación principal por pestañas (Centro de Mando · Usuarios · Respaldos BD)
    const [activeAdminTab, setActiveAdminTab] = useState<AdminTab>('overview');

    // Estado de la lista de usuarios
    const [users, setUsers] = useState<AdminUserItem[]>([]);
    const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
    const [userError, setUserError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    // KPIs en vivo del panel administrativo (solo lectura)
    const [activePortalsCount, setActivePortalsCount] = useState<number | null>(null);
    const [activeSmtpCount, setActiveSmtpCount] = useState<number | null>(null);
    const [pendingP4Count, setPendingP4Count] = useState<number | null>(null);
    const [lastBackupSummary, setLastBackupSummary] = useState<{
        label: string;
        isStale: boolean;
    }>({ label: 'Sin respaldo', isStale: true });
    const [userEnrichmentById, setUserEnrichmentById] = useState<Record<string, UserEnrichmentInfo>>({});
    const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

    // Filtros, búsqueda y paginación de usuarios
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [selectedFilter, setSelectedFilter] = useState<FilterRole>('all');
    const [hideTestAccounts, setHideTestAccounts] = useState<boolean>(false);
    const [userPage, setUserPage] = useState<number>(1);

    // Estado del modal de edición integral de usuario (3 pestañas)
    const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null);

    // Estado para confirmación y eliminación de usuario
    const [userToDelete, setUserToDelete] = useState<AdminUserItem | null>(null);
    const [isDeletingUser, setIsDeletingUser] = useState<boolean>(false);

    // Estado para modal de creación de nuevo usuario
    const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
    const [newFullName, setNewFullName] = useState<string>('');
    const [newEmail, setNewEmail] = useState<string>('');
    const [newPassword, setNewPassword] = useState<string>('');
    const [newPhone, setNewPhone] = useState<string>('');
    const [newRole, setNewRole] = useState<UserRole>('designer');
    const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
    const [isCreatingUser, setIsCreatingUser] = useState<boolean>(false);
    const [createError, setCreateError] = useState<string | null>(null);

    const loadUsers = useCallback(async () => {
        setLoadingUsers(true);
        setUserError(null);

        const result = await fetchAdminUsers();
        if (result.error) {
            setUserError(result.error);
        } else {
            setUsers(result.users);
        }
        setLoadingUsers(false);
    }, []);

    // Cargar usuarios al montar
    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) {
                void loadUsers();
            }
        });
        return () => {
            cancelled = true;
        };
    }, [loadUsers]);

    const handleOpenCreateModal = () => {
        setNewFullName('');
        setNewEmail('');
        setNewPassword('');
        setNewPhone('');
        setNewRole('designer');
        setShowNewPassword(false);
        setCreateError(null);
        setIsCreateModalOpen(true);
    };

    const handleCloseCreateModal = () => {
        if (isCreatingUser) return;
        setIsCreateModalOpen(false);
    };

    const handleConfirmCreateUser = async () => {
        setCreateError(null);

        if (!newFullName.trim()) {
            setCreateError('Por favor ingresa el nombre completo del usuario.');
            return;
        }

        if (!newEmail.trim()) {
            setCreateError('Por favor ingresa el correo electrónico.');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(newEmail.trim())) {
            setCreateError('El correo electrónico ingresado no tiene un formato válido.');
            return;
        }

        if (!newPassword.trim() || newPassword.trim().length < 6) {
            setCreateError('La contraseña inicial debe tener como mínimo 6 caracteres.');
            return;
        }

        setIsCreatingUser(true);

        const result = await createAdminUser({
            fullName: newFullName.trim(),
            email: newEmail.trim().toLowerCase(),
            password: newPassword.trim(),
            role: newRole,
            phone: newPhone.trim() || undefined,
        });

        setIsCreatingUser(false);

        if (!result.success) {
            setCreateError(result.error || 'No se pudo crear el usuario.');
        } else {
            setSuccessMessage(
                result.message || `Usuario ${newFullName.trim()} creado exitosamente con rol '${newRole}'.`,
            );
            setIsCreateModalOpen(false);
            if (result.user) {
                setUsers((prev) => [result.user!, ...prev]);
            } else {
                void loadUsers();
            }
        }
    };

    const handleSignOut = async () => {
        await signOut();
    };

    const syncLastBackupSummary = useCallback((backupLogs: AdminBackupLogItem[]) => {
        if (backupLogs.length > 0) {
            const lastDate = new Date(backupLogs[0].created_at);
            const daysAgo = Math.max(
                0,
                Math.floor((Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24)),
            );
            setLastBackupSummary({
                label:
                    daysAgo <= 0
                        ? 'Hoy'
                        : daysAgo === 1
                          ? 'Hace 1 día'
                          : `Hace ${daysAgo} días`,
                isStale: daysAgo >= 7,
            });
        } else {
            setLastBackupSummary({ label: 'Sin respaldo', isStale: true });
        }
    }, []);

    // Abrir modal integral de edición de usuario (combinando datos enriquecidos de M01/M09)
    const handleOpenEditUserModal = (user: AdminUserItem) => {
        const extra = userEnrichmentById[user.id] || {};
        setUserError(null);
        setSuccessMessage(null);
        setEditingUser({
            ...user,
            phone: user.phone || extra.phone || null,
            city: user.city || extra.city || null,
            client_id: user.client_id || extra.clientId || null,
            portal_status: user.portal_status || extra.portalStatus || null,
        });
    };

    const handleUserSavedFromModal = (updated: AdminUserItem, message: string) => {
        setUsers((prev) =>
            prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)),
        );
        setUserEnrichmentById((prev) => ({
            ...prev,
            [updated.id]: {
                ...(prev[updated.id] || {}),
                phone: updated.phone ?? prev[updated.id]?.phone ?? null,
                city: updated.city ?? prev[updated.id]?.city ?? null,
            },
        }));
        setEditingUser(null);
        setSuccessMessage(message);
    };

    // Exportar listado actual de usuarios a Excel (.xlsx)
    const handleExportUsersExcel = () => {
        try {
            const rows = filteredUsers.map((u) => {
                const extra = userEnrichmentById[u.id] || {};
                return {
                    Nombre: u.full_name || 'Sin nombre',
                    Correo: u.email || '',
                    Rol:
                        u.role === 'admin'
                            ? 'Administrador'
                            : u.role === 'designer'
                              ? 'Diseñadora'
                              : 'Clienta',
                    Estado: u.is_suspended ? 'Suspendida' : 'Activa',
                    Teléfono: u.phone || extra.phone || '',
                    Ciudad: u.city || extra.city || '',
                    'Portal M09': u.portal_status || extra.portalStatus || 'Sin portal',
                    Registro: formatDate(u.created_at),
                };
            });
            const ws = XLSX.utils.json_to_sheet(rows);
            ws['!cols'] = [
                { wch: 28 },
                { wch: 32 },
                { wch: 15 },
                { wch: 13 },
                { wch: 18 },
                { wch: 20 },
                { wch: 16 },
                { wch: 16 },
            ];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Usuarios');
            const dateStr = new Date().toISOString().slice(0, 10);
            const fileName = `ByKatherineCarroll_Usuarios_${dateStr}.xlsx`;
            if (Platform.OS === 'web' && typeof document !== 'undefined') {
                const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
                const blob = new Blob([wbOut], {
                    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = fileName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
                XLSX.writeFile(wb, fileName);
            }
            setSuccessMessage(`Directorio exportado a Excel (${rows.length} cuenta(s)).`);
        } catch {
            setUserError('No se pudo generar el archivo Excel de usuarios.');
        }
    };

    // Solicitar confirmación para eliminar usuario
    const handleRequestDeleteUser = (user: AdminUserItem) => {
        if (
            user.id === MAIN_ADMIN_ID ||
            user.email?.toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase()
        ) {
            setUserError(
                'La cuenta del Administrador Principal está estrictamente protegida contra eliminación.',
            );
            return;
        }

        if (profile?.id && user.id === profile.id) {
            setUserError('No puedes eliminar tu propia cuenta administrativa activa.');
            return;
        }

        setUserError(null);
        setSuccessMessage(null);
        setUserToDelete(user);
    };

    // Confirmar y procesar la eliminación del usuario
    const handleConfirmDeleteUser = async () => {
        if (!userToDelete) return;

        setIsDeletingUser(true);
        setUserError(null);
        setSuccessMessage(null);

        const result = await deleteUser(
            userToDelete.id,
            userToDelete.email,
            profile?.id,
        );

        if (!result.success) {
            setUserError(result.error || 'No se pudo eliminar el usuario.');
        } else {
            const targetIdentifier = userToDelete.email || userToDelete.full_name || 'seleccionado';
            setSuccessMessage(
                result.message || `Usuario (${targetIdentifier}) eliminado exitosamente.`,
            );
            setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
            setUserToDelete(null);
        }

        setIsDeletingUser(false);
    };

    useEffect(() => {
        let active = true;
        const loadAdminKpis = async () => {
            try {
                const [portalsRes, smtpRes, p4Res, portalRowsRes, clientsRowsRes, backupLogs] =
                    await Promise.all([
                        supabase
                            .from('client_portal_access')
                            .select('id', { count: 'exact', head: true })
                            .eq('status', 'active'),
                        supabase
                            .from('atelier_email_accounts')
                            .select('id', { count: 'exact', head: true })
                            .eq('is_active', true),
                        supabase
                            .from('client_portal_interactions')
                            .select('id', { count: 'exact', head: true })
                            .eq('status', 'pending_review'),
                        supabase
                            .from('client_portal_access')
                            .select('auth_user_id, client_id, status'),
                        supabase.from('clients').select('id, email, phone, city, photo_url'),
                        fetchAdminBackupLogs(),
                    ]);
                if (!active) return;
                setActivePortalsCount(
                    !portalsRes.error && typeof portalsRes.count === 'number'
                        ? portalsRes.count
                        : null,
                );
                setActiveSmtpCount(
                    !smtpRes.error && typeof smtpRes.count === 'number' ? smtpRes.count : null,
                );
                setPendingP4Count(
                    !p4Res.error && typeof p4Res.count === 'number' ? p4Res.count : 0,
                );
                syncLastBackupSummary(backupLogs);

                // Enriquecimiento solo lectura de usuarios (teléfono, ciudad, foto real y estado Portal M09)
                const clientsById: Record<string, any> = {};
                const clientsByEmail: Record<string, any> = {};
                if (!clientsRowsRes.error && Array.isArray(clientsRowsRes.data)) {
                    for (const c of clientsRowsRes.data) {
                        clientsById[c.id] = c;
                        if (c.email) {
                            clientsByEmail[String(c.email).toLowerCase().trim()] = c;
                        }
                    }
                }

                const portalByAuthId: Record<string, any> = {};
                const portalByClientId: Record<string, any> = {};
                if (!portalRowsRes.error && Array.isArray(portalRowsRes.data)) {
                    for (const p of portalRowsRes.data) {
                        if (p.auth_user_id) portalByAuthId[p.auth_user_id] = p;
                        if (p.client_id) portalByClientId[p.client_id] = p;
                    }
                }

                const map: Record<string, UserEnrichmentInfo> = {};
                for (const u of users) {
                    const pAccess = portalByAuthId[u.id] || null;
                    const emailKey = (u.email || '').toLowerCase().trim();
                    const linkedClient =
                        (pAccess?.client_id ? clientsById[pAccess.client_id] : null) ||
                        (emailKey ? clientsByEmail[emailKey] : null);
                    const effectivePortal =
                        pAccess || (linkedClient?.id ? portalByClientId[linkedClient.id] : null);

                    map[u.id] = {
                        clientId: linkedClient?.id,
                        phone: u.phone || linkedClient?.phone || null,
                        city: linkedClient?.city || null,
                        photoUrl:
                            u.avatar_url ||
                            (typeof linkedClient?.photo_url === 'string' &&
                            linkedClient.photo_url.startsWith('https://')
                                ? linkedClient.photo_url
                                : null),
                        portalStatus: effectivePortal?.status || null,
                    };
                }
                setUserEnrichmentById(map);
            } catch {
                // Degradación silenciosa sin bloquear el panel
            }
        };
        void loadAdminKpis();
        return () => {
            active = false;
        };
    }, [users]);

    const syntheticAccountsCount = useMemo(
        () => users.filter(isSyntheticOrArchivedAccount).length,
        [users],
    );

    // Usuarios filtrados por término de búsqueda, rol y visibilidad de cuentas de prueba/archivadas
    const filteredUsers = users.filter((u) => {
        if (hideTestAccounts && isSyntheticOrArchivedAccount(u)) {
            return false;
        }
        const matchesFilter =
            selectedFilter === 'all' || u.role === selectedFilter;
        const term = searchQuery.toLowerCase().trim();
        const extra = userEnrichmentById[u.id] || {};
        const matchesSearch =
            !term ||
            u.full_name?.toLowerCase().includes(term) ||
            u.email?.toLowerCase().includes(term) ||
            (u.phone || extra.phone || '').toLowerCase().includes(term) ||
            (u.city || extra.city || '').toLowerCase().includes(term);
        return matchesFilter && matchesSearch;
    });

    const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
    const safeUserPage = Math.min(userPage, totalUserPages);
    const paginatedUsers = filteredUsers.slice(
        (safeUserPage - 1) * USERS_PER_PAGE,
        safeUserPage * USERS_PER_PAGE,
    );

    const isMainAdmin = (u: AdminUserItem): boolean => {
        return (
            u.id === MAIN_ADMIN_ID ||
            u.email?.toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase()
        );
    };

    const formatDate = (dateStr?: string): string => {
        if (!dateStr) return 'Fecha no registrada';
        try {
            const date = new Date(dateStr);
            return date.toLocaleDateString('es-CO', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    const getRoleBadgeStyle = (role: UserRole) => {
        switch (role) {
            case 'admin':
                return {
                    bg: colors.atelierBlack,
                    text: colors.champagneGold,
                    label: 'ADMINISTRADOR',
                };
            case 'designer':
                return {
                    bg: colors.champagneGold,
                    text: '#FFFFFF',
                    label: 'DISEÑADORA',
                };
            case 'client':
            default:
                return {
                    bg: colors.surfaceSubtle,
                    text: colors.textSecondary,
                    label: 'CLIENTA',
                };
        }
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            <StatusBar style="dark" />

            {/* ZONA 1: Cabecera Editorial Superior de Lujo en 2 filas limpias (cero desbordes) */}
            <View style={styles.topEditorialHeader}>
                <View
                    style={[
                        styles.topEditorialInner,
                        isMobile && styles.topEditorialInnerMobile,
                    ]}
                >
                    <View style={styles.topBrandCluster}>
                        <View style={styles.topLogoMedallion}>
                            <Image
                                source={BRAND_LOGO}
                                style={styles.topLogoImg}
                                resizeMode="contain"
                            />
                        </View>
                        <View style={styles.topBrandTextCol}>
                            <View style={styles.topEyebrowRow}>
                                <Text style={styles.topGoldStar}>✦</Text>
                                <Text style={styles.topEyebrowText}>
                                    BY KATHERINE CARROLL · ATELIER DIGITAL
                                </Text>
                            </View>
                            <Text style={styles.topTitle}>Panel de Administración</Text>
                            <Text style={styles.topSubtitle}>
                                Gobierno de usuarios, identidad, finanzas M07, SMTP Zimbra y The Journal
                            </Text>
                        </View>
                    </View>

                    {/* Acciones globales de sesión siempre visibles a la derecha */}
                    <View
                        style={[
                            styles.topSessionActionsCluster,
                            isMobile && styles.topSessionActionsClusterMobile,
                        ]}
                    >
                        <TouchableOpacity
                            onPress={() => router.push('/inicio' as any)}
                            style={styles.topActionPill}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topActionPillText}>✦ Web Pública ↗</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/settings')}
                            style={styles.topActionPill}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topActionPillText}>⚙ Configuración</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={handleSignOut}
                            style={styles.topSignOutPill}
                            activeOpacity={0.82}
                            accessibilityLabel="Cerrar sesión de administrador"
                        >
                            <Text style={styles.topSignOutPillText}>⎋ Cerrar Sesión</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Fila 2: Accesos rápidos a Dashboards y Backups con ajuste automático */}
                <View style={styles.topQuickLinksStrip}>
                    <TouchableOpacity
                        onPress={() => router.push('/(admin)/executive-dashboard-admin' as any)}
                        style={[styles.topActionPill, styles.topAnalyticsPill]}
                        activeOpacity={0.82}
                        accessibilityLabel="Abrir Módulo 11 Tablero Ejecutivo e Integraciones"
                    >
                        <Text style={styles.topAnalyticsPillText}>✦ Ejecutivo M11</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => router.push('/(admin)/analytics-admin' as any)}
                        style={[styles.topActionPill, styles.topAnalyticsPill]}
                        activeOpacity={0.82}
                        accessibilityLabel="Abrir Módulo 13 de Analítica Web y Marketing"
                    >
                        <Text style={styles.topAnalyticsPillText}>📊 Analítica M13</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => router.push('/(admin)/finances-admin' as any)}
                        style={[styles.topActionPill, styles.topAnalyticsPill]}
                        activeOpacity={0.82}
                        accessibilityLabel="Abrir Módulo 07 de Finanzas del Atelier"
                    >
                        <Text style={styles.topAnalyticsPillText}>💰 Finanzas M07</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => router.push('/(admin)/campaigns' as any)}
                        style={[styles.topActionPill, styles.topAnalyticsPill]}
                        activeOpacity={0.82}
                        accessibilityLabel="Abrir Módulo 15 de Campañas y Boletines"
                    >
                        <Text style={styles.topAnalyticsPillText}>✉ Campañas M15</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => setActiveAdminTab('backups')}
                        style={[
                            styles.topActionPill,
                            activeAdminTab === 'backups' && styles.topBackupPillActive,
                        ]}
                        activeOpacity={0.82}
                        accessibilityLabel="Abrir Centro de Respaldos Locales de Base de Datos"
                    >
                        <Text
                            style={[
                                styles.topActionPillText,
                                activeAdminTab === 'backups' && styles.topBackupPillActiveText,
                            ]}
                        >
                            💾 Backups BD
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Hero Editorial Oscuro del Administrador Principal */}
            <View style={styles.heroDarkCard}>
                <View style={styles.cardHeaderRow}>
                    <View style={styles.heroGoldBadge}>
                        <Text style={styles.heroGoldBadgeText}>✦ ADMINISTRADOR PRINCIPAL</Text>
                    </View>
                    <View style={styles.statusIndicator}>
                        <View style={styles.statusDot} />
                        <Text style={styles.heroStatusText}>Sesión activa · Supabase RLS</Text>
                    </View>
                </View>

                <Text style={styles.heroAdminName}>
                    {profile?.full_name || 'Jairo Viñas'}
                </Text>
                <Text style={styles.heroAdminEmail}>
                    {profile?.email || 'jairo.vinas@gmail.com'}
                </Text>

                <View style={styles.heroInfoDivider} />

                <Text style={styles.heroAdminDescription}>
                    Esta cuenta posee permisos globales de administración sobre usuarios,
                    configuración institucional, comunicaciones SMTP Zimbra, The Journal y seguridad
                    protegida en Supabase.
                </Text>

                {/* Franja de 5 KPIs en vivo */}
                <View
                    style={[
                        styles.adminKpiGrid,
                        Platform.OS === 'web' &&
                            ({
                                display: 'grid',
                                gridTemplateColumns: isDesktop
                                    ? 'repeat(5, minmax(0, 1fr))'
                                    : 'repeat(2, minmax(0, 1fr))',
                                gap: 10,
                            } as any),
                    ]}
                >
                    <TouchableOpacity
                        style={styles.adminKpiBox}
                        onPress={() => setActiveAdminTab('users')}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.adminKpiLabel}>CUENTAS TOTALES</Text>
                        <Text style={styles.adminKpiValue}>{users.length}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.adminKpiBox}
                        onPress={() => router.push('/(admin)/client-portal' as any)}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.adminKpiLabel}>PORTALES M09 ACTIVOS</Text>
                        <Text style={styles.adminKpiValue}>
                            {activePortalsCount !== null ? activePortalsCount : '—'}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.adminKpiBox}
                        onPress={() => router.push('/(admin)/communications')}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.adminKpiLabel}>SMTP ZIMBRA ACTIVO</Text>
                        <Text style={styles.adminKpiValueGold}>
                            {activeSmtpCount !== null ? `${activeSmtpCount} / 5` : '—'}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.adminKpiBox}
                        onPress={() => router.push('/(admin)/client-portal' as any)}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.adminKpiLabel}>M09 P4 POR REVISAR</Text>
                        <Text style={styles.adminKpiValueGold}>
                            {pendingP4Count !== null ? pendingP4Count : '—'}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            styles.adminKpiBox,
                            lastBackupSummary.isStale && styles.adminKpiBoxWarn,
                        ]}
                        onPress={() => setActiveAdminTab('backups')}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.adminKpiLabel}>ÚLTIMO BACKUP BD</Text>
                        <Text
                            style={[
                                styles.adminKpiValueCompact,
                                lastBackupSummary.isStale && styles.adminKpiValueWarn,
                            ]}
                            numberOfLines={1}
                        >
                            {lastBackupSummary.label}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {pendingRegistrationsCount > 0 ? (
                <TouchableOpacity
                    style={styles.pendingRegAlertBanner}
                    onPress={() =>
                        router.push('/(admin)/clients?tab=pending_registrations' as any)
                    }
                    activeOpacity={0.86}
                >
                    <View style={styles.pendingRegAlertTextCol}>
                        <Text style={styles.pendingRegAlertEyebrow}>
                            🔔 M09 ZERO TRUST · REGISTROS PENDIENTES
                        </Text>
                        <Text style={styles.pendingRegAlertTitle}>
                            {pendingRegistrationsCount} cuenta
                            {pendingRegistrationsCount === 1 ? '' : 's'} nueva
                            {pendingRegistrationsCount === 1 ? '' : 's'} esperando aprobación de ingreso
                        </Text>
                        <Text style={styles.pendingRegAlertSub}>
                            Revisa sus datos, vincula o crea su ficha en M01 y habilita su acceso al Portal M09.
                        </Text>
                    </View>
                    <View style={styles.pendingRegAlertCta}>
                        <Text style={styles.pendingRegAlertCtaText}>Revisar Solicitudes →</Text>
                    </View>
                </TouchableOpacity>
            ) : null}

            {/* BARRA DE PESTAÑAS PRINCIPAL DEL PANEL DE ADMINISTRACIÓN */}
            <View style={styles.adminMainTabBar}>
                {(
                    [
                        { key: 'overview', label: '🏛 Centro de Mando' },
                        { key: 'users', label: `👥 Usuarios y Permisos (${users.length})` },
                        { key: 'backups', label: '💾 Respaldos BD' },
                    ] as const
                ).map((tab) => {
                    const active = activeAdminTab === tab.key;
                    return (
                        <TouchableOpacity
                            key={tab.key}
                            onPress={() => setActiveAdminTab(tab.key)}
                            style={[
                                styles.adminMainTabBtn,
                                active && styles.adminMainTabBtnActive,
                            ]}
                            activeOpacity={0.85}
                        >
                            <Text
                                style={[
                                    styles.adminMainTabText,
                                    active && styles.adminMainTabTextActive,
                                ]}
                            >
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* Notificaciones globales de éxito y error */}
            {successMessage && (
                <View style={styles.successBanner}>
                    <Text style={styles.successText}>✦ {successMessage}</Text>
                    <TouchableOpacity
                        onPress={() => setSuccessMessage(null)}
                        style={styles.dismissButton}
                    >
                        <Text style={styles.dismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {userError && (
                <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>⚠ {userError}</Text>
                    <TouchableOpacity
                        onPress={() => setUserError(null)}
                        style={styles.dismissButton}
                    >
                        <Text style={styles.dismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* PESTAÑA 1: CENTRO DE MANDO (SIN DUPLICACIONES · 3 CATEGORÍAS LIMPIAS) */}
            {activeAdminTab === 'overview' && (
                <View style={styles.overviewStack}>
                    {/* Categoría 1: Dashboards Gerenciales y Financieros */}
                    <View style={styles.categoryHeaderBlock}>
                        <Text style={styles.categoryEyebrow}>✦ INTELIGENCIA & RENTABILIDAD</Text>
                        <Text style={styles.categoryTitle}>Dashboards Gerenciales y Financieros</Text>
                    </View>
                    <View
                        style={[
                            styles.visualNavGrid,
                            Platform.OS === 'web' &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: isDesktop
                                        ? 'repeat(4, minmax(0, 1fr))'
                                        : 'repeat(2, minmax(0, 1fr))',
                                    gap: 12,
                                } as any),
                        ]}
                    >
                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/executive-dashboard-admin' as any)}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={NAV_IMG_M11}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavGoldTag}>
                                    <Text style={styles.visualNavGoldTagText}>M11 · EJECUTIVO</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>Tablero Ejecutivo →</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    KPIs transversales, alertas e integraciones en vivo
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/analytics-admin' as any)}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={NAV_IMG_SECURITY}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavGoldTag}>
                                    <Text style={styles.visualNavGoldTagText}>M13 · GA4</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>Analítica Web →</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    Visitas, ciudades, tráfico M15 y conversiones
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/finances-admin' as any)}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={NAV_IMG_FINANCES}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavGoldTag}>
                                    <Text style={styles.visualNavGoldTagText}>M07 · COP/USD</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>Finanzas del Atelier →</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    Anticipos 50 %, cartera por cobrar y rentabilidad
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/campaigns' as any)}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={NAV_IMG_SMTP}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavGoldTag}>
                                    <Text style={styles.visualNavGoldTagText}>M15 · LEY 1581</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>Campañas & Boletines →</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    Email marketing anti-spam, opt-in y métricas
                                </Text>
                            </View>
                        </TouchableOpacity>
                    </View>

                    {/* Categoría 2: Operación, Clientas & Contenido Editorial */}
                    <View style={styles.categoryHeaderBlock}>
                        <Text style={styles.categoryEyebrow}>✦ CLIENTAS, PORTAL VIP & PRENSA</Text>
                        <Text style={styles.categoryTitle}>Operación y Contenido Editorial</Text>
                    </View>
                    <View
                        style={[
                            styles.visualNavGrid,
                            Platform.OS === 'web' &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: isDesktop
                                        ? 'repeat(4, minmax(0, 1fr))'
                                        : 'repeat(2, minmax(0, 1fr))',
                                    gap: 12,
                                } as any),
                        ]}
                    >
                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/clients')}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={NAV_IMG_CLIENTS}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavTag}>
                                    <Text style={styles.visualNavTagText}>M01 + M09</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>Directorio de Clientas →</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    Fichas CRM, expedientes y vinculación de cuentas
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/client-portal' as any)}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={NAV_IMG_M09}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavGoldTag}>
                                    <Text style={styles.visualNavGoldTagText}>M09 · SALÓN VIP</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>Consola Portal M09 →</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    Invitaciones, Doble Candado y aprobaciones P4
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/journal-admin' as any)}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={RUNWAY7_POSTER}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavGoldTag}>
                                    <Text style={styles.visualNavGoldTagText}>M12 · JOURNAL</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>The Journal & Prensa →</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    Eventos NYFW, notas editoriales y popup web
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => router.push('/legado' as any)}
                            style={styles.visualNavCard}
                            activeOpacity={0.86}
                        >
                            <View style={styles.visualNavThumbWrap}>
                                <Image
                                    source={NAV_IMG_SETTINGS}
                                    style={styles.visualNavThumbImg}
                                    resizeMode="cover"
                                />
                                <View style={styles.visualNavThumbScrim} />
                                <View style={styles.visualNavTag}>
                                    <Text style={styles.visualNavTagText}>ARCHIVO PÚBLICO</Text>
                                </View>
                            </View>
                            <View style={styles.visualNavBody}>
                                <Text style={styles.visualNavTitle}>Legado del Atelier ↗</Text>
                                <Text style={styles.visualNavSub} numberOfLines={2}>
                                    Galería histórica curada visible en la web pública
                                </Text>
                            </View>
                        </TouchableOpacity>
                    </View>

                    {/* Tarjeta Escaparate: The Journal · Runway 7 NYFW */}
                    <View style={styles.adminJournalCard}>
                        <View
                            style={[
                                styles.adminJournalLayout,
                                isMobile && styles.adminJournalLayoutMobile,
                            ]}
                        >
                            <View
                                style={[
                                    styles.adminJournalPosterBox,
                                    isMobile && styles.adminJournalPosterBoxMobile,
                                ]}
                            >
                                <Image
                                    source={journalShowcase.posterSource || RUNWAY7_POSTER}
                                    style={styles.adminJournalPosterImg}
                                    resizeMode="contain"
                                />
                            </View>
                            <View style={styles.adminJournalBody}>
                                <View style={styles.moduleCardHeader}>
                                    <Text style={styles.adminJournalEyebrow}>
                                        ✦ THE JOURNAL · EVENTOS Y PRENSA
                                    </Text>
                                    <View
                                        style={[
                                            styles.activeBadge,
                                            !journalShowcase.isPublished && styles.adminJournalDraftBadge,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.activeBadgeText,
                                                !journalShowcase.isPublished &&
                                                    styles.adminJournalDraftBadgeText,
                                            ]}
                                        >
                                            {journalShowcase.isPublished ? 'PUBLICADO' : 'BORRADOR'}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.adminJournalTitle}>
                                    {journalShowcase.title}
                                </Text>
                                {journalShowcase.subtitle ? (
                                    <Text style={styles.adminJournalSubtitle}>
                                        {journalShowcase.subtitle}
                                    </Text>
                                ) : null}
                                <Text style={styles.adminJournalDesc}>
                                    {journalShowcase.description}
                                </Text>
                                {journalShowcase.loaded ? (
                                    <View style={styles.adminJournalStatsRow}>
                                        <View style={styles.adminJournalStatChip}>
                                            <Text style={styles.adminJournalStatChipText}>
                                                {journalShowcase.publishedEventsCount}{' '}
                                                {journalShowcase.publishedEventsCount === 1
                                                    ? 'evento publicado'
                                                    : 'eventos publicados'}
                                            </Text>
                                        </View>
                                        <View style={styles.adminJournalStatChip}>
                                            <Text style={styles.adminJournalStatChipText}>
                                                {journalShowcase.publishedPostsCount}{' '}
                                                {journalShowcase.publishedPostsCount === 1
                                                    ? 'artículo'
                                                    : 'artículos'}
                                            </Text>
                                        </View>
                                        {journalShowcase.draftItemsCount > 0 ? (
                                            <View
                                                style={[
                                                    styles.adminJournalStatChip,
                                                    styles.adminJournalStatChipDraft,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.adminJournalStatChipText,
                                                        styles.adminJournalStatChipDraftText,
                                                    ]}
                                                >
                                                    {journalShowcase.draftItemsCount}{' '}
                                                    {journalShowcase.draftItemsCount === 1
                                                        ? 'borrador'
                                                        : 'borradores'}
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>
                                ) : null}
                                <View style={styles.adminJournalBtns}>
                                    <TouchableOpacity
                                        onPress={() => router.push('/(admin)/journal-admin' as any)}
                                        style={styles.adminJournalPrimaryBtn}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.adminJournalPrimaryBtnText}>
                                            Administrar The Journal →
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => router.push('/journal' as any)}
                                        style={styles.adminJournalGhostBtn}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.adminJournalGhostBtnText}>
                                            Ver en Web Pública ↗
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </View>

                    {/* Categoría 3: Gobierno, Correo & Continuidad del Negocio */}
                    <View style={styles.categoryHeaderBlock}>
                        <Text style={styles.categoryEyebrow}>✦ GOBIERNO, SEGURIDAD & DISCO LOCAL</Text>
                        <Text style={styles.categoryTitle}>Configuración, Cuentas y Respaldos BD</Text>
                    </View>
                    <View
                        style={[
                            styles.adminModulesGrid,
                            Platform.OS === 'web' &&
                                isDesktop &&
                                ({
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                                    gap: 14,
                                    alignItems: 'stretch',
                                } as any),
                        ]}
                    >
                        <View style={styles.moduleCard}>
                            <View style={styles.moduleCardHeader}>
                                <Text style={styles.moduleTitle}>Configuración Global & Portada</Text>
                                <View style={styles.activeBadge}>
                                    <Text style={styles.activeBadgeText}>IDENTIDAD</Text>
                                </View>
                            </View>
                            <Text style={styles.moduleDescription}>
                                Logo institucional, portada A–F de la web pública, prefijos COT/PRJ,
                                checklist M06, correo corporativo y cambio de clave en Mi Perfil.
                            </Text>
                            <TouchableOpacity
                                onPress={() => router.push('/(admin)/settings')}
                                style={styles.openSettingsButton}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.openSettingsButtonText}>
                                    Gestionar Configuración Global →
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.moduleCard}>
                            <View style={styles.moduleCardHeader}>
                                <Text style={styles.moduleTitle}>Comunicaciones SMTP Zimbra</Text>
                                <View style={styles.activeBadge}>
                                    <Text style={styles.activeBadgeText}>
                                        ZIMBRA {activeSmtpCount !== null ? `${activeSmtpCount}/5` : ''}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.moduleDescription}>
                                Administra las 5 cuentas @bykatherinecarroll.com, rotación de claves
                                en Supabase Vault y bitácora de envíos reales del sistema.
                            </Text>
                            <TouchableOpacity
                                onPress={() => router.push('/(admin)/communications')}
                                style={styles.openSettingsButton}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.openSettingsButtonText}>
                                    Gestionar Comunicaciones SMTP →
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.moduleCard}>
                            <View style={styles.moduleCardHeader}>
                                <Text style={styles.moduleTitle}>Usuarios, Roles y Edición Integral</Text>
                                <View style={styles.activeBadge}>
                                    <Text style={styles.activeBadgeText}>{users.length} CUENTAS</Text>
                                </View>
                            </View>
                            <Text style={styles.moduleDescription}>
                                Crea cuentas, edita nombre, correo, teléfono, ciudad, rol, clave
                                temporal o suspensión sin perder historial, con exportación a Excel.
                            </Text>
                            <TouchableOpacity
                                onPress={() => setActiveAdminTab('users')}
                                style={styles.openSettingsButton}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.openSettingsButtonText}>
                                    Abrir Usuarios y Permisos →
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <View style={[styles.moduleCard, styles.moduleCardBackup]}>
                            <View style={styles.moduleCardHeader}>
                                <Text style={styles.moduleTitle}>💾 Respaldos Locales de Base de Datos</Text>
                                <View
                                    style={[
                                        styles.activeBadge,
                                        lastBackupSummary.isStale && styles.backupWarnBadge,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.activeBadgeText,
                                            lastBackupSummary.isStale && styles.backupWarnBadgeText,
                                        ]}
                                    >
                                        {lastBackupSummary.label.toUpperCase()}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.moduleDescription}>
                                Descarga copias a tu disco local en .ZIP (JSON + SQL + SHA-256) o
                                Excel (.xlsx), además del respaldo nativo pg_dump de Supabase.
                            </Text>
                            <View style={styles.backupQuickActionsRow}>
                                <TouchableOpacity
                                    onPress={() => setActiveAdminTab('backups')}
                                    style={[styles.openSettingsButton, { flex: 1 }]}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.openSettingsButtonText}>
                                        Abrir Centro de Respaldos →
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => router.push('/(admin)/backups' as any)}
                                    style={styles.backupFullPageBtn}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.backupFullPageBtnText}>Pantalla Completa ↗</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </View>
            )}

            {/* PESTAÑA 2: GESTIÓN INTEGRAL DE USUARIOS Y PERMISOS */}
            {activeAdminTab === 'users' && (
                <View>
                    <View style={styles.sectionHeader}>
                        <View style={styles.sectionTitleContainer}>
                            <Text style={styles.sectionTitle}>Usuarios y Permisos</Text>
                            <Text style={styles.sectionSubtitle}>
                                Edición integral de cuentas, roles, claves temporales y estado de acceso
                            </Text>
                        </View>

                        <View style={styles.sectionActionsRow}>
                            <TouchableOpacity
                                onPress={handleOpenCreateModal}
                                style={styles.createUserButton}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.createUserButtonText}>+ Nuevo Usuario</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={handleExportUsersExcel}
                                disabled={filteredUsers.length === 0}
                                style={styles.exportExcelBtn}
                                activeOpacity={0.82}
                            >
                                <Text style={styles.exportExcelBtnText}>⬇ Excel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={loadUsers}
                                disabled={loadingUsers}
                                style={styles.refreshButton}
                                activeOpacity={0.8}
                            >
                                {loadingUsers ? (
                                    <ActivityIndicator size="small" color={colors.champagneGold} />
                                ) : (
                                    <Text style={styles.refreshButtonText}>Actualizar</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Barra de filtros y búsqueda */}
                    <View style={styles.filterCard}>
                        <View style={styles.searchInputWrap}>
                            <TextInput
                                style={[styles.searchInput, { flex: 1, marginBottom: 0 }]}
                                placeholder="Buscar por nombre, correo, teléfono o ciudad..."
                                placeholderTextColor={colors.textMuted}
                                value={searchQuery}
                                onChangeText={(t) => {
                                    setSearchQuery(t);
                                    setUserPage(1);
                                }}
                                autoCapitalize="none"
                            />
                            {searchQuery.length > 0 ? (
                                <TouchableOpacity
                                    style={styles.clearSearchBtn}
                                    onPress={() => {
                                        setSearchQuery('');
                                        setUserPage(1);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel="Limpiar búsqueda de usuarios"
                                >
                                    <Text style={styles.clearSearchBtnText}>✕</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <View style={styles.filterTabs}>
                            {(
                                [
                                    { key: 'all', label: `Todos (${users.length})` },
                                    {
                                        key: 'admin',
                                        label: `Admins (${users.filter((u) => u.role === 'admin').length})`,
                                    },
                                    {
                                        key: 'designer',
                                        label: `Diseñadora (${users.filter((u) => u.role === 'designer').length})`,
                                    },
                                    {
                                        key: 'client',
                                        label: `Clientas (${users.filter((u) => u.role === 'client').length})`,
                                    },
                                ] as const
                            ).map((tab) => (
                                <TouchableOpacity
                                    key={tab.key}
                                    onPress={() => {
                                        setSelectedFilter(tab.key);
                                        setUserPage(1);
                                    }}
                                    style={[
                                        styles.filterTab,
                                        selectedFilter === tab.key && styles.filterTabActive,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.filterTabText,
                                            selectedFilter === tab.key && styles.filterTabTextActive,
                                        ]}
                                    >
                                        {tab.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}

                            {syntheticAccountsCount > 0 ? (
                                <TouchableOpacity
                                    onPress={() => {
                                        setHideTestAccounts((prev) => !prev);
                                        setUserPage(1);
                                    }}
                                    style={[
                                        styles.filterTab,
                                        hideTestAccounts && styles.filterTabGoldActive,
                                    ]}
                                    activeOpacity={0.8}
                                >
                                    <Text
                                        style={[
                                            styles.filterTabText,
                                            hideTestAccounts && styles.filterTabGoldActiveText,
                                        ]}
                                    >
                                        {hideTestAccounts
                                            ? `✓ Ocultando pruebas (${syntheticAccountsCount})`
                                            : `Ocultar pruebas/archivadas (${syntheticAccountsCount})`}
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>

                    {/* Lista paginada de usuarios */}
                    {loadingUsers && users.length === 0 ? (
                        <View style={styles.loadingBox}>
                            <ActivityIndicator size="large" color={colors.champagneGold} />
                            <Text style={styles.loadingText}>Cargando cuentas de usuario...</Text>
                        </View>
                    ) : filteredUsers.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyTitle}>No se encontraron usuarios</Text>
                            <Text style={styles.emptySubtitle}>
                                {searchQuery
                                    ? 'No hay registros que coincidan con el término de búsqueda.'
                                    : 'No hay usuarios registrados con el filtro seleccionado.'}
                            </Text>
                        </View>
                    ) : (
                        <>
                            <View
                                style={[
                                    styles.usersList,
                                    Platform.OS === 'web' &&
                                        isDesktop &&
                                        ({
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                                            gap: 14,
                                            alignItems: 'stretch',
                                        } as any),
                                ]}
                            >
                                {paginatedUsers.map((userItem) => {
                                    const badge = getRoleBadgeStyle(userItem.role);
                                    const isMain = isMainAdmin(userItem);
                                    const isSelf = profile?.id === userItem.id;
                                    const isSynthetic = isSyntheticOrArchivedAccount(userItem);
                                    const extra = userEnrichmentById[userItem.id] || {};
                                    const resolvedPhone = userItem.phone || extra.phone || null;
                                    const resolvedCity = userItem.city || extra.city || null;
                                    const resolvedClientId = userItem.client_id || extra.clientId;
                                    const effectivePortalStatus =
                                        userItem.portal_status || extra.portalStatus || null;
                                    const resolvedPhotoUri =
                                        !failedPhotoIds[userItem.id] && extra.photoUrl
                                            ? extra.photoUrl
                                            : null;
                                    const portalMeta =
                                        effectivePortalStatus === 'active'
                                            ? { label: '● Portal M09 Activo', bg: '#E8F5E9', color: '#2E7D32' }
                                            : effectivePortalStatus === 'invited'
                                              ? { label: '◐ Invitación Pendiente', bg: '#FFF8E1', color: '#9A6C14' }
                                              : effectivePortalStatus === 'suspended'
                                                ? { label: '⊘ Portal Suspendido', bg: '#FBE9E7', color: '#B71C1C' }
                                                : effectivePortalStatus === 'revoked'
                                                  ? { label: '✕ Portal Revocado', bg: '#F5EFEF', color: '#7A2E2E' }
                                                  : null;

                                    return (
                                        <View
                                            key={userItem.id}
                                            style={[
                                                styles.userCard,
                                                isMain && styles.userCardMainAdmin,
                                                userItem.is_suspended && styles.userCardSuspended,
                                            ]}
                                        >
                                            <View style={styles.userCardTop}>
                                                <View style={styles.userIdentityRow}>
                                                    <View
                                                        style={[
                                                            styles.userAvatarRich,
                                                            isMain && styles.userAvatarRichMain,
                                                        ]}
                                                    >
                                                        {resolvedPhotoUri ? (
                                                            <Image
                                                                source={{ uri: resolvedPhotoUri }}
                                                                style={styles.userAvatarPhoto}
                                                                resizeMode="cover"
                                                                onError={() =>
                                                                    setFailedPhotoIds((prev) => ({
                                                                        ...prev,
                                                                        [userItem.id]: true,
                                                                    }))
                                                                }
                                                            />
                                                        ) : userItem.role === 'admin' ? (
                                                            <View style={styles.userAvatarBrandSeal}>
                                                                <Image
                                                                    source={BRAND_LOGO}
                                                                    style={styles.userAvatarBrandLogo}
                                                                    resizeMode="contain"
                                                                />
                                                            </View>
                                                        ) : (
                                                            <Image
                                                                source={getEditorialAvatarForUser(userItem.id)}
                                                                style={styles.userAvatarPhoto}
                                                                resizeMode="cover"
                                                            />
                                                        )}
                                                        <View style={styles.userAvatarBrandDot}>
                                                            <Text style={styles.userAvatarBrandDotText}>✦</Text>
                                                        </View>
                                                    </View>

                                                    <View style={styles.userInfoCol}>
                                                        <Text style={styles.userName} numberOfLines={1}>
                                                            {userItem.full_name || 'Sin nombre registrado'}
                                                        </Text>
                                                        <Text style={styles.userEmail} numberOfLines={1}>
                                                            {userItem.email || 'Correo no disponible'}
                                                        </Text>
                                                        <Text style={styles.userDate}>
                                                            Registro: {formatDate(userItem.created_at)}
                                                            {userItem.updated_at &&
                                                            formatDate(userItem.updated_at) !==
                                                                formatDate(userItem.created_at)
                                                                ? ` · Act.: ${formatDate(userItem.updated_at)}`
                                                                : ''}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={styles.badgeCol}>
                                                    <View
                                                        style={[
                                                            styles.roleBadge,
                                                            { backgroundColor: badge.bg },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.roleBadgeText,
                                                                { color: badge.text },
                                                            ]}
                                                        >
                                                            {badge.label}
                                                        </Text>
                                                    </View>

                                                    {userItem.is_suspended && (
                                                        <View style={styles.suspendedBadge}>
                                                            <Text style={styles.suspendedBadgeText}>
                                                                ⛔ SUSPENDIDA
                                                            </Text>
                                                        </View>
                                                    )}

                                                    {isMain && (
                                                        <View style={styles.protectedBadge}>
                                                            <Text style={styles.protectedBadgeText}>
                                                                PROTEGIDO
                                                            </Text>
                                                        </View>
                                                    )}

                                                    {isSynthetic && !isMain && (
                                                        <View style={styles.syntheticTag}>
                                                            <Text style={styles.syntheticTagText}>
                                                                PRUEBA
                                                            </Text>
                                                        </View>
                                                    )}
                                                </View>
                                            </View>

                                            {/* Franja de información enriquecida del usuario */}
                                            <View style={styles.userMetaChipsRow}>
                                                <View style={styles.userMetaChip}>
                                                    <Text style={styles.userMetaChipText}>
                                                        📞 {resolvedPhone ? resolvedPhone : 'Sin teléfono'}
                                                    </Text>
                                                </View>

                                                {resolvedCity ? (
                                                    <View style={styles.userMetaChip}>
                                                        <Text style={styles.userMetaChipText}>
                                                            📍 {resolvedCity}
                                                        </Text>
                                                    </View>
                                                ) : null}

                                                {portalMeta ? (
                                                    <View
                                                        style={[
                                                            styles.userMetaChip,
                                                            {
                                                                backgroundColor: portalMeta.bg,
                                                                borderColor: 'transparent',
                                                            },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.userMetaChipText,
                                                                { color: portalMeta.color, fontWeight: '700' },
                                                            ]}
                                                        >
                                                            {portalMeta.label}
                                                        </Text>
                                                    </View>
                                                ) : null}

                                                {resolvedClientId ? (
                                                    <TouchableOpacity
                                                        style={styles.userMetaLinkChip}
                                                        onPress={() =>
                                                            router.push({
                                                                pathname: '/(admin)/clients',
                                                                params: { client_id: resolvedClientId },
                                                            } as any)
                                                        }
                                                        activeOpacity={0.8}
                                                    >
                                                        <Text style={styles.userMetaLinkText}>
                                                            Ver Ficha →
                                                        </Text>
                                                    </TouchableOpacity>
                                                ) : null}
                                            </View>

                                            {/* Acciones de tarjeta */}
                                            <View style={styles.userCardFooter}>
                                                <View style={styles.userActionButtonsRow}>
                                                    <TouchableOpacity
                                                        onPress={() => handleOpenEditUserModal(userItem)}
                                                        style={styles.editUserPrimaryBtn}
                                                        activeOpacity={0.82}
                                                    >
                                                        <Text style={styles.editUserPrimaryBtnText}>
                                                            ✏ Editar Usuario
                                                        </Text>
                                                    </TouchableOpacity>

                                                    {!isMain && !isSelf ? (
                                                        <TouchableOpacity
                                                            onPress={() => handleRequestDeleteUser(userItem)}
                                                            style={styles.deleteUserButton}
                                                            activeOpacity={0.8}
                                                        >
                                                            <Text style={styles.deleteUserButtonText}>
                                                                Eliminar
                                                            </Text>
                                                        </TouchableOpacity>
                                                    ) : (
                                                        <Text style={styles.lockedNoticeInline}>
                                                            ✦ Rol protegido
                                                        </Text>
                                                    )}
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>

                            {/* Paginación de usuarios */}
                            <View style={styles.paginationBar}>
                                <Text style={styles.paginationInfo}>
                                    Mostrando {(safeUserPage - 1) * USERS_PER_PAGE + 1}–
                                    {Math.min(safeUserPage * USERS_PER_PAGE, filteredUsers.length)} de{' '}
                                    {filteredUsers.length} cuenta(s)
                                </Text>
                                <View style={styles.paginationBtns}>
                                    <TouchableOpacity
                                        onPress={() => setUserPage((p) => Math.max(1, p - 1))}
                                        disabled={safeUserPage <= 1}
                                        style={[
                                            styles.paginationBtn,
                                            safeUserPage <= 1 && styles.paginationBtnDisabled,
                                        ]}
                                    >
                                        <Text style={styles.paginationBtnText}>← Anterior</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.paginationPageBadge}>
                                        Pág. {safeUserPage} / {totalUserPages}
                                    </Text>
                                    <TouchableOpacity
                                        onPress={() =>
                                            setUserPage((p) => Math.min(totalUserPages, p + 1))
                                        }
                                        disabled={safeUserPage >= totalUserPages}
                                        style={[
                                            styles.paginationBtn,
                                            safeUserPage >= totalUserPages &&
                                                styles.paginationBtnDisabled,
                                        ]}
                                    >
                                        <Text style={styles.paginationBtnText}>Siguiente →</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </>
                    )}
                </View>
            )}

            {/* PESTAÑA 3: RESPALDOS LOCALES DE BASE DE DATOS */}
            {activeAdminTab === 'backups' && (
                <AdminBackupCenterPanel onLogsUpdated={syncLastBackupSummary} />
            )}

            {/* Modal de edición integral de usuario (3 pestañas) */}
            <AdminEditUserModal
                visible={!!editingUser}
                user={editingUser}
                callerUserId={profile?.id}
                onClose={() => setEditingUser(null)}
                onSaved={handleUserSavedFromModal}
                onOpenClientRecord={(clientId) => {
                    setEditingUser(null);
                    router.push({
                        pathname: '/(admin)/clients',
                        params: { client_id: clientId },
                    } as any);
                }}
            />

            {/* Modal de confirmación para eliminar usuario */}
            <Modal
                visible={!!userToDelete}
                transparent
                animationType="fade"
                onRequestClose={() => !isDeletingUser && setUserToDelete(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalBadge}>SEGURIDAD · ACCIÓN IRREVERSIBLE</Text>
                            <Text style={styles.modalTitle}>¿Eliminar usuario?</Text>
                        </View>

                        <Text style={styles.modalDescription}>
                            Estás a punto de eliminar permanentemente la cuenta de{' '}
                            <Text style={styles.modalHighlight}>
                                {userToDelete?.full_name || userToDelete?.email}
                            </Text>
                            {userToDelete?.email ? ` (${userToDelete.email})` : ''}.
                        </Text>
                        <Text style={styles.modalWarning}>
                            Esta acción borrará sus credenciales de acceso, su perfil y sus registros asociados en la base de datos de manera definitiva.
                        </Text>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalDeleteButton}
                                onPress={handleConfirmDeleteUser}
                                disabled={isDeletingUser}
                                activeOpacity={0.85}
                            >
                                {isDeletingUser ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.modalDeleteButtonText}>
                                        Eliminar Usuario Definitivamente
                                    </Text>
                                )}
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.modalCancelButton}
                                onPress={() => !isDeletingUser && setUserToDelete(null)}
                                disabled={isDeletingUser}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.modalCancelButtonText}>Cancelar</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Modal para crear nuevo usuario */}
            <Modal
                visible={isCreateModalOpen}
                transparent
                animationType="fade"
                onRequestClose={handleCloseCreateModal}
            >
                <View style={styles.modalOverlay}>
                    <ScrollView
                        contentContainerStyle={styles.createModalScroll}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={[styles.modalContent, styles.createModalCard]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.createModalBadge}>
                                    ADMINISTRACIÓN · NUEVA CUENTA
                                </Text>
                                <Text style={styles.modalTitle}>Crear Nuevo Usuario</Text>
                                <Text style={styles.createModalSubtitle}>
                                    Crea una cuenta con acceso directo y asigna su rol en Atelier Digital.
                                </Text>
                            </View>

                            {createError && (
                                <View style={styles.createErrorBox}>
                                    <Text style={styles.createErrorText}>⚠ {createError}</Text>
                                </View>
                            )}

                            <View style={styles.createFormGroup}>
                                <Text style={styles.createInputLabel}>Nombre Completo *</Text>
                                <TextInput
                                    style={styles.createTextInput}
                                    placeholder="Ej. María Katherine Carroll"
                                    placeholderTextColor={colors.sand}
                                    value={newFullName}
                                    onChangeText={(t) => {
                                        setNewFullName(t);
                                        if (createError) setCreateError(null);
                                    }}
                                    editable={!isCreatingUser}
                                />
                            </View>

                            <View style={styles.createFormGroup}>
                                <Text style={styles.createInputLabel}>Correo Electrónico *</Text>
                                <TextInput
                                    style={styles.createTextInput}
                                    placeholder="usuario@bykatherinecarroll.com"
                                    placeholderTextColor={colors.sand}
                                    value={newEmail}
                                    onChangeText={(t) => {
                                        setNewEmail(t);
                                        if (createError) setCreateError(null);
                                    }}
                                    autoCapitalize="none"
                                    keyboardType="email-address"
                                    editable={!isCreatingUser}
                                />
                            </View>

                            <View style={styles.createFormGroup}>
                                <View style={styles.labelRow}>
                                    <Text style={styles.createInputLabel}>Contraseña Inicial *</Text>
                                    <TouchableOpacity
                                        onPress={() => setShowNewPassword((p) => !p)}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    >
                                        <Text style={styles.togglePasswordText}>
                                            {showNewPassword ? 'Ocultar' : 'Mostrar'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                                <TextInput
                                    style={styles.createTextInput}
                                    placeholder="Mínimo 6 caracteres"
                                    placeholderTextColor={colors.sand}
                                    value={newPassword}
                                    onChangeText={(t) => {
                                        setNewPassword(t);
                                        if (createError) setCreateError(null);
                                    }}
                                    secureTextEntry={!showNewPassword}
                                    editable={!isCreatingUser}
                                />
                            </View>

                            <View style={styles.createFormGroup}>
                                <Text style={styles.createInputLabel}>Teléfono de Contacto (Opcional)</Text>
                                <TextInput
                                    style={styles.createTextInput}
                                    placeholder="+57 300 123 4567"
                                    placeholderTextColor={colors.sand}
                                    value={newPhone}
                                    onChangeText={setNewPhone}
                                    keyboardType="phone-pad"
                                    editable={!isCreatingUser}
                                />
                            </View>

                            <View style={styles.createFormGroup}>
                                <Text style={styles.createInputLabel}>Rol Asignado *</Text>
                                <View style={styles.rolePickerRow}>
                                    <TouchableOpacity
                                        style={[
                                            styles.rolePickerOption,
                                            newRole === 'designer' && styles.rolePickerOptionActive,
                                        ]}
                                        onPress={() => setNewRole('designer')}
                                        disabled={isCreatingUser}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.rolePickerOptionText,
                                                newRole === 'designer' &&
                                                    styles.rolePickerOptionTextActive,
                                            ]}
                                        >
                                            Diseñadora
                                        </Text>
                                        <Text style={styles.rolePickerOptionDesc}>
                                            Atelier y Creación
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            styles.rolePickerOption,
                                            newRole === 'admin' && styles.rolePickerOptionActive,
                                        ]}
                                        onPress={() => setNewRole('admin')}
                                        disabled={isCreatingUser}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.rolePickerOptionText,
                                                newRole === 'admin' &&
                                                    styles.rolePickerOptionTextActive,
                                            ]}
                                        >
                                            Administrador
                                        </Text>
                                        <Text style={styles.rolePickerOptionDesc}>
                                            Control Total
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            styles.rolePickerOption,
                                            newRole === 'client' && styles.rolePickerOptionActive,
                                        ]}
                                        onPress={() => setNewRole('client')}
                                        disabled={isCreatingUser}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.rolePickerOptionText,
                                                newRole === 'client' &&
                                                    styles.rolePickerOptionTextActive,
                                            ]}
                                        >
                                            Clienta
                                        </Text>
                                        <Text style={styles.rolePickerOptionDesc}>
                                            Espacio Personal
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={styles.modalSubmitButton}
                                    onPress={handleConfirmCreateUser}
                                    disabled={isCreatingUser}
                                    activeOpacity={0.85}
                                >
                                    {isCreatingUser ? (
                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                    ) : (
                                        <Text style={styles.modalSubmitButtonText}>
                                            Crear y Autorizar Usuario
                                        </Text>
                                    )}
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.modalCancelButton}
                                    onPress={handleCloseCreateModal}
                                    disabled={isCreatingUser}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.modalCancelButtonText}>Cancelar</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </ScrollView>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 32,
        paddingBottom: 60,
        maxWidth: 1080,
        width: '100%',
        alignSelf: 'center',
    },
    header: {
        alignItems: 'center',
        marginBottom: 28,
    },
    brand: {
        color: colors.champagneGold,
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 4,
        textAlign: 'center',
    },
    divider: {
        height: 1,
        backgroundColor: colors.champagneGold,
        width: 60,
        marginTop: 14,
        marginBottom: 16,
    },
    eyebrow: {
        color: colors.textSecondary,
        fontSize: 11,
        letterSpacing: 2,
        textAlign: 'center',
    },
    title: {
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontSize: 32,
        textAlign: 'center',
        marginTop: 10,
    },
    subtitle: {
        color: colors.textSecondary,
        fontSize: 14,
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 20,
    },
    welcomeCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 24,
        marginBottom: 24,
        borderRadius: 4,
        shadowColor: '#171411',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    adminBadge: {
        backgroundColor: colors.atelierBlack,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 3,
    },
    adminBadgeText: {
        color: colors.champagneGold,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
    },
    statusIndicator: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    statusDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: colors.success,
    },
    statusText: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '500',
    },
    adminName: {
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontSize: 26,
    },
    adminEmail: {
        color: colors.textSecondary,
        fontSize: 14,
        marginTop: 4,
    },
    cardInfoDivider: {
        height: 1,
        backgroundColor: colors.sand,
        marginVertical: 16,
    },
    adminDescription: {
        color: colors.textSecondary,
        fontSize: 13,
        lineHeight: 20,
    },
    successBanner: {
        backgroundColor: colors.successBg,
        borderColor: colors.successBorder,
        borderWidth: 1,
        borderRadius: 4,
        padding: 14,
        marginBottom: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    successText: {
        color: colors.success,
        fontSize: 13,
        flex: 1,
        lineHeight: 18,
    },
    errorBanner: {
        backgroundColor: colors.errorBg,
        borderColor: colors.errorBorder,
        borderWidth: 1,
        borderRadius: 4,
        padding: 14,
        marginBottom: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    errorText: {
        color: colors.error,
        fontSize: 13,
        flex: 1,
        lineHeight: 18,
    },
    dismissButton: {
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    dismissText: {
        color: colors.textSecondary,
        fontSize: 14,
        fontWeight: 'bold',
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        marginTop: 10,
        marginBottom: 16,
    },
    sectionTitle: {
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontSize: 22,
    },
    sectionSubtitle: {
        color: colors.textSecondary,
        fontSize: 13,
        marginTop: 4,
    },
    refreshButton: {
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 4,
    },
    refreshButtonText: {
        color: colors.bronze,
        fontSize: 12,
        fontWeight: '600',
    },
    filterCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 14,
        marginBottom: 16,
        borderRadius: 4,
    },
    searchInput: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        color: colors.atelierBlack,
        marginBottom: 12,
    },
    filterTabs: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    filterTab: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 4,
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
    },
    filterTabActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    filterTabText: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    filterTabTextActive: {
        color: colors.champagneGold,
    },
    loadingBox: {
        padding: 40,
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
    },
    loadingText: {
        marginTop: 12,
        color: colors.textSecondary,
        fontSize: 13,
    },
    emptyBox: {
        padding: 36,
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
    },
    emptyTitle: {
        color: colors.atelierBlack,
        fontSize: 16,
        fontWeight: '600',
    },
    emptySubtitle: {
        color: colors.textSecondary,
        fontSize: 13,
        marginTop: 6,
        textAlign: 'center',
    },
    usersList: {
        gap: 12,
        marginBottom: 32,
    },
    userCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        padding: 18,
    },
    userCardMainAdmin: {
        borderColor: colors.champagneGold,
        backgroundColor: '#FCFAF6',
    },
    userCardTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    userInfoCol: {
        flex: 1,
        paddingRight: 12,
    },
    userName: {
        color: colors.atelierBlack,
        fontSize: 16,
        fontWeight: '600',
    },
    userEmail: {
        color: colors.textSecondary,
        fontSize: 13,
        marginTop: 2,
    },
    userDate: {
        color: colors.textMuted,
        fontSize: 11,
        marginTop: 6,
    },
    badgeCol: {
        alignItems: 'flex-end',
        gap: 6,
    },
    roleBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 3,
    },
    roleBadgeText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
    },
    protectedBadge: {
        backgroundColor: colors.sand,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 2,
    },
    protectedBadgeText: {
        color: colors.bronze,
        fontSize: 8,
        fontWeight: '700',
        letterSpacing: 1,
    },
    userCardFooter: {
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: colors.sand,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
    },
    lockedNotice: {
        color: colors.bronze,
        fontSize: 11,
        fontStyle: 'italic',
    },
    editRoleButton: {
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 4,
        backgroundColor: colors.ivoryWarm,
    },
    editRoleButtonText: {
        color: colors.atelierBlack,
        fontSize: 12,
        fontWeight: '600',
    },
    editRoleBox: {
        marginTop: 16,
        paddingTop: 16,
        borderTopWidth: 1,
        borderTopColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
        padding: 14,
        borderRadius: 4,
    },
    editRoleTitle: {
        color: colors.atelierBlack,
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 10,
    },
    roleSelectorRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    roleOptButton: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
        borderRadius: 4,
    },
    roleOptButtonActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    roleOptText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    roleOptTextActive: {
        color: colors.champagneGold,
        fontWeight: '700',
    },
    confirmPrompt: {
        color: colors.textSecondary,
        fontSize: 12,
        marginBottom: 14,
        fontStyle: 'italic',
    },
    actionButtonsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    confirmButton: {
        flex: 1,
        backgroundColor: colors.atelierBlack,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: 4,
    },
    confirmButtonText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    cancelButton: {
        flex: 1,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: 4,
    },
    cancelButtonText: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: '500',
    },
    sectionTitleSecondary: {
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontSize: 22,
        marginTop: 8,
        marginBottom: 14,
    },
    moduleCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 20,
        borderRadius: 4,
        marginBottom: 24,
    },
    moduleCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    moduleTitle: {
        color: colors.atelierBlack,
        fontSize: 16,
        fontWeight: '600',
    },
    pendingBadge: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 3,
    },
    pendingBadgeText: {
        color: colors.bronze,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
    },
    activeBadge: {
        backgroundColor: colors.successBg,
        borderWidth: 1,
        borderColor: colors.successBorder,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 2,
    },
    activeBadgeText: {
        color: colors.success,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
        fontFamily: typography.sans,
    },
    openSettingsButton: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        paddingVertical: 12,
        paddingHorizontal: 18,
        borderRadius: 2,
        alignItems: 'center',
        marginTop: 14,
    },
    openSettingsButtonText: {
        color: colors.ivoryWarm,
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 1,
        textTransform: 'uppercase',
    },
    navBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 20,
    },
    navItem: {
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 2,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
    },
    navItemActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.champagneGold,
    },
    navItemText: {
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
        letterSpacing: 0.5,
    },
    navItemTextActive: {
        color: colors.ivoryWarm,
    },
    moduleDescription: {
        color: colors.textSecondary,
        fontSize: 13,
        lineHeight: 19,
    },
    signOutButton: {
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
        paddingVertical: 16,
        alignItems: 'center',
        borderRadius: 4,
        marginTop: 10,
    },
    signOutText: {
        color: colors.bronze,
        fontSize: 13,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    userActionButtonsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    deleteUserButton: {
        borderWidth: 1,
        borderColor: '#FCA5A5',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 4,
        backgroundColor: '#FEF2F2',
    },
    deleteUserButtonText: {
        color: '#DC2626',
        fontSize: 12,
        fontWeight: '600',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 24,
        width: '100%',
        maxWidth: 460,
    },
    modalHeader: {
        marginBottom: 14,
    },
    modalBadge: {
        color: '#DC2626',
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 6,
    },
    modalTitle: {
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontSize: 20,
        fontWeight: '600',
    },
    modalDescription: {
        color: colors.atelierBlack,
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 10,
    },
    modalHighlight: {
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    modalWarning: {
        color: colors.textSecondary,
        fontSize: 12,
        lineHeight: 18,
        marginBottom: 20,
        fontStyle: 'italic',
    },
    modalActions: {
        flexDirection: 'column',
        gap: 10,
    },
    modalDeleteButton: {
        backgroundColor: '#DC2626',
        paddingVertical: 12,
        borderRadius: 4,
        alignItems: 'center',
    },
    modalDeleteButtonText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    modalCancelButton: {
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
        paddingVertical: 11,
        borderRadius: 4,
        alignItems: 'center',
    },
    modalCancelButtonText: {
        color: colors.textSecondary,
        fontSize: 13,
        fontWeight: '500',
    },
    sectionTitleContainer: {
        flex: 1,
        marginRight: 12,
    },
    sectionActionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    createUserButton: {
        backgroundColor: colors.atelierBlack,
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.champagneGold,
    },
    createUserButtonText: {
        color: colors.champagneGold,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    createModalScroll: {
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 24,
    },
    createModalCard: {
        maxWidth: 500,
    },
    createModalBadge: {
        color: colors.champagneGold,
        fontFamily: typography.sans,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 6,
    },
    createModalSubtitle: {
        color: colors.textSecondary,
        fontSize: 13,
        marginTop: 4,
        lineHeight: 18,
    },
    createErrorBox: {
        backgroundColor: colors.errorBg,
        borderColor: colors.errorBorder,
        borderWidth: 1,
        borderRadius: 4,
        padding: 10,
        marginBottom: 14,
    },
    createErrorText: {
        color: colors.error,
        fontSize: 12,
        lineHeight: 16,
    },
    createFormGroup: {
        marginBottom: 14,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    createInputLabel: {
        color: colors.atelierBlack,
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 6,
    },
    togglePasswordText: {
        color: colors.champagneGold,
        fontSize: 11,
        fontWeight: '600',
    },
    createTextInput: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        color: colors.atelierBlack,
    },
    rolePickerRow: {
        flexDirection: 'row',
        gap: 8,
    },
    rolePickerOption: {
        flex: 1,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    rolePickerOptionActive: {
        borderColor: colors.champagneGold,
        backgroundColor: colors.atelierBlack,
    },
    rolePickerOptionText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginBottom: 2,
    },
    rolePickerOptionTextActive: {
        color: colors.champagneGold,
    },
    rolePickerOptionDesc: {
        fontSize: 10,
        color: colors.textMuted,
        textAlign: 'center',
    },
    modalSubmitButton: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        paddingVertical: 12,
        borderRadius: 4,
        alignItems: 'center',
    },
    modalSubmitButtonText: {
        color: colors.champagneGold,
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    // Estilos Editorial Luxury Frente B (Hero Oscuro, KPIs, Avatares, Escaparate Journal y Grilla)
    heroDarkCard: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: '#3D3327',
        padding: 24,
        marginBottom: 20,
        gap: 6,
    },
    heroGoldBadge: {
        backgroundColor: 'rgba(197, 165, 114, 0.16)',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    heroGoldBadgeText: {
        color: colors.champagneGold,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    heroStatusText: {
        fontSize: 11,
        color: '#CFC5B8',
        fontWeight: '600',
    },
    heroAdminName: {
        fontFamily: typography.serif,
        fontSize: 26,
        color: '#FAF8F4',
        marginTop: 6,
    },
    heroAdminEmail: {
        fontSize: 13,
        color: '#C9B99F',
    },
    heroInfoDivider: {
        height: 1,
        backgroundColor: '#342C23',
        marginVertical: 10,
    },
    heroAdminDescription: {
        fontSize: 13,
        lineHeight: 20,
        color: '#D8CFC2',
        marginBottom: 8,
    },
    adminKpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    adminKpiBox: {
        flex: 1,
        minWidth: 130,
        backgroundColor: '#221E1A',
        borderWidth: 1,
        borderColor: '#3B3228',
        borderRadius: 8,
        padding: 12,
        gap: 2,
    },
    adminKpiLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: '#B8ADA0',
    },
    adminKpiValue: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: '#FAF8F4',
    },
    adminKpiValueGold: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: colors.champagneGold,
    },
    searchInputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    clearSearchBtn: {
        width: 34,
        height: 34,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
        alignItems: 'center',
        justifyContent: 'center',
    },
    clearSearchBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    filterTabGoldActive: {
        backgroundColor: '#F5EFE2',
        borderColor: colors.champagneGold,
    },
    filterTabGoldActiveText: {
        color: colors.bronze,
        fontWeight: '700',
    },
    userIdentityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
        minWidth: 0,
    },
    userAvatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        alignItems: 'center',
        justifyContent: 'center',
    },
    userAvatarMain: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.champagneGold,
    },
    userAvatarText: {
        fontFamily: typography.serif,
        fontSize: 14,
        fontWeight: '700',
        color: colors.bronze,
    },
    userAvatarTextMain: {
        color: colors.champagneGold,
    },
    adminJournalCard: {
        backgroundColor: '#171411',
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: colors.champagneGold,
        overflow: 'hidden',
        marginBottom: 16,
    },
    adminJournalLayout: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    adminJournalLayoutMobile: {
        flexDirection: 'column',
    },
    adminJournalPosterBox: {
        width: 190,
        height: 240,
        backgroundColor: '#120F0D',
        padding: 10,
        position: 'relative',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    adminJournalPosterBoxMobile: {
        width: '100%',
        height: 250,
    },
    adminJournalPosterImg: {
        width: '100%',
        height: '100%',
    },
    adminJournalBody: {
        flex: 1,
        padding: 20,
        justifyContent: 'center',
        gap: 8,
    },
    adminJournalEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
    },
    adminJournalTitle: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: '#FAF8F4',
    },
    adminJournalSubtitle: {
        fontFamily: typography.serif,
        fontSize: 13,
        fontStyle: 'italic',
        color: colors.champagneGold,
    },
    adminJournalDraftBadge: {
        backgroundColor: 'rgba(197, 160, 89, 0.18)',
        borderColor: 'rgba(197, 160, 89, 0.45)',
    },
    adminJournalDraftBadgeText: {
        color: colors.champagneGold,
    },
    adminJournalStatsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    adminJournalStatChip: {
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(197, 160, 89, 0.25)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    adminJournalStatChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#E5DCCB',
    },
    adminJournalStatChipDraft: {
        backgroundColor: 'rgba(197, 160, 89, 0.14)',
        borderColor: 'rgba(197, 160, 89, 0.45)',
    },
    adminJournalStatChipDraftText: {
        color: colors.champagneGold,
    },
    adminJournalDesc: {
        fontSize: 13,
        lineHeight: 19,
        color: '#D4C9BA',
    },
    adminJournalBtns: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    adminJournalPrimaryBtn: {
        backgroundColor: colors.champagneGold,
        borderRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    adminJournalPrimaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    adminJournalGhostBtn: {
        borderWidth: 1,
        borderColor: '#5B4E3E',
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    adminJournalGhostBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#EAE2D6',
    },
    adminModulesGrid: {
        gap: 14,
        marginBottom: 8,
    },
    // ZONA 1: Cabecera Editorial Superior con Logo y Cerrar Sesión
    topEditorialHeader: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 20,
        paddingVertical: 16,
        marginBottom: 18,
        width: '100%',
        overflow: 'hidden',
    },
    topEditorialInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 14,
        width: '100%',
    },
    topEditorialInnerMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    topBrandCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        flexGrow: 1,
        flexShrink: 1,
        minWidth: 240,
    },
    topLogoMedallion: {
        width: 58,
        height: 58,
        borderRadius: 12,
        backgroundColor: colors.atelierBlack,
        borderWidth: 1.5,
        borderColor: colors.champagneGold,
        padding: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    topLogoImg: {
        width: '100%',
        height: '100%',
    },
    topBrandTextCol: {
        flex: 1,
        gap: 2,
    },
    topEyebrowRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    topGoldStar: {
        color: colors.champagneGold,
        fontSize: 11,
    },
    topEyebrowText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.8,
        color: colors.champagneGold,
    },
    topTitle: {
        fontFamily: typography.serif,
        fontSize: 24,
        color: colors.atelierBlack,
    },
    topSubtitle: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    topSessionActionsCluster: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 8,
        flexShrink: 1,
        maxWidth: '100%',
    },
    topSessionActionsClusterMobile: {
        width: '100%',
        justifyContent: 'flex-start',
    },
    topQuickLinksStrip: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#EFE6D9',
    },
    topActionsCluster: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        minWidth: 0,
    },
    topActionPill: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    topActionPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    topAnalyticsPill: {
        backgroundColor: '#FBF3E4',
        borderColor: colors.champagneGold,
    },
    topAnalyticsPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    topSignOutPill: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    topSignOutPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.champagneGold,
    },
    // ZONA 3: Tarjetas Visuales Modernas de Navegación
    visualNavGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 22,
    },
    visualNavCard: {
        flex: 1,
        minWidth: 155,
        backgroundColor: colors.surface,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
    },
    visualNavCardActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.champagneGold,
        borderWidth: 1.5,
    },
    visualNavThumbWrap: {
        width: '100%',
        height: 68,
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#171411',
    },
    visualNavThumbImg: {
        width: '100%',
        height: '100%',
    },
    visualNavThumbScrim: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.36)',
    },
    visualNavActivePill: {
        position: 'absolute',
        left: 8,
        bottom: 8,
        backgroundColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    visualNavActivePillText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.atelierBlack,
    },
    visualNavTag: {
        position: 'absolute',
        left: 8,
        bottom: 8,
        backgroundColor: 'rgba(23, 20, 17, 0.82)',
        borderRadius: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    visualNavTagText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: colors.ivoryWarm,
    },
    visualNavGoldTag: {
        position: 'absolute',
        left: 8,
        bottom: 8,
        backgroundColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    visualNavGoldTagText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: colors.atelierBlack,
    },
    visualNavBody: {
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 2,
    },
    visualNavTitle: {
        fontFamily: typography.serif,
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    visualNavTitleActive: {
        fontFamily: typography.serif,
        fontSize: 14,
        fontWeight: '700',
        color: colors.champagneGold,
    },
    visualNavSub: {
        fontSize: 11,
        color: colors.textSecondary,
    },
    visualNavSubActive: {
        fontSize: 11,
        color: '#D4C9BA',
    },
    // ZONA 2: Avatares fotográficos By Katherine Carroll y metadatos enriquecidos
    userAvatarRich: {
        width: 54,
        height: 54,
        borderRadius: 27,
        borderWidth: 2,
        borderColor: colors.champagneGold,
        backgroundColor: colors.atelierBlack,
        position: 'relative',
        overflow: 'visible',
        alignItems: 'center',
        justifyContent: 'center',
    },
    userAvatarRichMain: {
        borderColor: colors.champagneGold,
        borderWidth: 2.5,
    },
    userAvatarPhoto: {
        width: 50,
        height: 50,
        borderRadius: 25,
    },
    userAvatarBrandSeal: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: colors.atelierBlack,
        padding: 7,
        alignItems: 'center',
        justifyContent: 'center',
    },
    userAvatarBrandLogo: {
        width: '100%',
        height: '100%',
    },
    userAvatarBrandDot: {
        position: 'absolute',
        right: -2,
        bottom: -2,
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        alignItems: 'center',
        justifyContent: 'center',
    },
    userAvatarBrandDotText: {
        fontSize: 9,
        color: colors.champagneGold,
        fontWeight: '700',
    },
    syntheticTag: {
        backgroundColor: '#F3ECE2',
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    syntheticTagText: {
        fontSize: 8,
        fontWeight: '700',
        letterSpacing: 0.7,
        color: colors.textMuted,
    },
    userMetaChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F0E9DE',
    },
    userMetaChip: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    userMetaChipText: {
        fontSize: 11,
        color: colors.textSecondary,
    },
    userMetaLinkChip: {
        backgroundColor: '#F5EFE2',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    userMetaLinkText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    pendingRegAlertBanner: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#A78350',
        borderRadius: 12,
        paddingHorizontal: 18,
        paddingVertical: 14,
        marginBottom: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
    },
    pendingRegAlertTextCol: {
        flex: 1,
        minWidth: 220,
        gap: 3,
    },
    pendingRegAlertEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: '#A78350',
    },
    pendingRegAlertTitle: {
        fontFamily: typography.serif,
        fontSize: 17,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    pendingRegAlertSub: {
        fontSize: 12,
        color: '#D7C7B2',
    },
    pendingRegAlertCta: {
        backgroundColor: '#A78350',
        borderRadius: 8,
        paddingVertical: 9,
        paddingHorizontal: 14,
    },
    pendingRegAlertCtaText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
    },
    topBackupPillActive: {
        backgroundColor: '#1A1714',
        borderColor: '#C5A059',
    },
    topBackupPillActiveText: {
        color: '#F3DFB6',
    },
    adminKpiBoxWarn: {
        borderColor: 'rgba(229, 169, 60, 0.55)',
        backgroundColor: 'rgba(180, 120, 30, 0.14)',
    },
    adminKpiValueCompact: {
        fontFamily: typography.serif,
        fontSize: 18,
        fontWeight: '700',
        color: '#F8F2E9',
        marginTop: 4,
    },
    adminKpiValueWarn: {
        color: '#F5C469',
    },
    adminMainTabBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 18,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 14,
        padding: 6,
    },
    adminMainTabBtn: {
        flexGrow: 1,
        minWidth: 165,
        paddingVertical: 11,
        paddingHorizontal: 14,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
    },
    adminMainTabBtnActive: {
        backgroundColor: '#171411',
    },
    adminMainTabText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    adminMainTabTextActive: {
        color: '#F3DFB6',
    },
    overviewStack: {
        gap: 14,
    },
    categoryHeaderBlock: {
        marginTop: 4,
        gap: 2,
    },
    categoryEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        color: '#A78350',
    },
    categoryTitle: {
        fontFamily: typography.serif,
        fontSize: 20,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    moduleCardBackup: {
        borderColor: '#C5A059',
        backgroundColor: '#FFFDF8',
    },
    backupWarnBadge: {
        backgroundColor: '#FFF4E0',
        borderColor: '#D6A44B',
    },
    backupWarnBadgeText: {
        color: '#9A6310',
    },
    backupQuickActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
    },
    backupFullPageBtn: {
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
    },
    backupFullPageBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    exportExcelBtn: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#C5A059',
        backgroundColor: '#FFFDF8',
    },
    exportExcelBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#6E4E1B',
    },
    userCardSuspended: {
        borderColor: '#E2B6B6',
        backgroundColor: '#FFF9F9',
    },
    suspendedBadge: {
        backgroundColor: '#FDECEC',
        borderWidth: 1,
        borderColor: '#E3B0B0',
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    suspendedBadgeText: {
        fontSize: 8,
        fontWeight: '700',
        letterSpacing: 0.6,
        color: '#9C2B2B',
    },
    editUserPrimaryBtn: {
        backgroundColor: '#171411',
        borderRadius: 7,
        paddingVertical: 8,
        paddingHorizontal: 13,
    },
    editUserPrimaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F3DFB6',
    },
    lockedNoticeInline: {
        fontSize: 11,
        fontStyle: 'italic',
        color: '#9A743B',
        alignSelf: 'center',
    },
    paginationBar: {
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: colors.sand,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    paginationInfo: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    paginationBtns: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    paginationBtn: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FFFFFF',
    },
    paginationBtnDisabled: {
        opacity: 0.45,
    },
    paginationBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    paginationPageBadge: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
        paddingHorizontal: 6,
    },
});
