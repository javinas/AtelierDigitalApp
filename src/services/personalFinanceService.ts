// ==============================================================================
// ATELIER DIGITAL — M14: SERVICIO SUPABASE DE FINANZAS PERSONALES
// Archivo: src/services/personalFinanceService.ts
// ==============================================================================

import { supabase } from '../supabase';
import {
    PersonalAccount,
    PersonalBudget,
    PersonalCategory,
    PersonalContact,
    PersonalFinanceBundle,
    PersonalFinancePreferences,
    PersonalMovement,
    PersonalRecurrence,
    PersonalTemplate,
    PersonalWorkspace,
    SavePersonalAccountDTO,
    SavePersonalBudgetDTO,
    SavePersonalCategoryDTO,
    SavePersonalContactDTO,
    SavePersonalMovementDTO,
    SavePersonalRecurrenceDTO,
    SavePersonalTemplateDTO,
    SavePersonalTransferDTO,
    SavePersonalWorkspaceDTO,
    UpsertPersonalPreferencesDTO,
} from '../types/personalFinance';
import {
    addDaysToIso,
    advanceRecurrenceDate,
    computeDueRecurrenceOccurrences,
    getTodayIsoLocal,
    shiftMonthKey,
} from '../utils/personalFinanceEngine';

const DEFAULT_PREFS = (userId: string): PersonalFinancePreferences => ({
    user_id: userId,
    currency_code: 'COP',
    date_format: 'DD/MM/YYYY',
    first_day_of_week: 1,
    show_inactive_accounts: false,
    active_workspace_id: null,
});

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
    if (!err) return false;
    const code = (err.code || '').toUpperCase();
    const msg = (err.message || '').toLowerCase();
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.includes('does not exist') ||
        msg.includes('could not find the table')
    );
}

async function requireAuthenticatedDesignerId(): Promise<string> {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user?.id) {
        throw new Error('Sesión no válida. Inicia sesión nuevamente como Diseñadora.');
    }
    return data.user.id;
}

export async function fetchPersonalFinanceBundle(
    requestedWorkspaceId?: string | null,
): Promise<PersonalFinanceBundle> {
    const userId = await requireAuthenticatedDesignerId();

    const [prefsRes, workspacesRes, categoriesRes, contactsRes] = await Promise.all([
        supabase
            .from('personal_finance_preferences')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle(),
        supabase
            .from('personal_finance_workspaces')
            .select('*')
            .eq('user_id', userId)
            .order('is_default', { ascending: false })
            .order('created_at', { ascending: true }),
        supabase
            .from('personal_finance_categories')
            .select('*')
            .eq('user_id', userId)
            .order('is_active', { ascending: false })
            .order('name', { ascending: true }),
        supabase
            .from('personal_finance_contacts')
            .select('*')
            .eq('user_id', userId)
            .order('is_active', { ascending: false })
            .order('name', { ascending: true }),
    ]);

    const initialErrors = [
        prefsRes.error,
        workspacesRes.error,
        categoriesRes.error,
        contactsRes.error,
    ].filter(Boolean);

    if (initialErrors.some((e) => isMissingSchemaError(e))) {
        return {
            preferences: DEFAULT_PREFS(userId),
            workspaces: [],
            activeWorkspaceId: null,
            accounts: [],
            categories: [],
            contacts: [],
            movements: [],
            budgets: [],
            templates: [],
            recurrences: [],
            schemaNotReady: true,
            error: 'Las tablas o migraciones de M14 aún no han sido aplicadas en Supabase.',
        };
    }

    if (initialErrors.length > 0) {
        const firstMsg = initialErrors[0]?.message || 'Error consultando espacios de finanzas personales.';
        return {
            preferences: DEFAULT_PREFS(userId),
            workspaces: [],
            activeWorkspaceId: null,
            accounts: [],
            categories: [],
            contacts: [],
            movements: [],
            budgets: [],
            templates: [],
            recurrences: [],
            error: firstMsg,
        };
    }

    let workspaces = (workspacesRes.data || []) as PersonalWorkspace[];
    if (workspaces.length === 0) {
        const { data: createdDefault, error: defErr } = await supabase
            .from('personal_finance_workspaces')
            .insert({
                user_id: userId,
                name: 'Finanzas Personales',
                description: 'Libro principal de ingresos, gastos, cuentas y presupuestos reales.',
                icon: 'workspace',
                color_hex: '#A78350',
                is_default: true,
                is_sandbox: false,
            })
            .select('*')
            .single();

        if (!defErr && createdDefault) {
            workspaces = [createdDefault as PersonalWorkspace];
        } else if (defErr) {
            // Posible condición de carrera con dos cargas simultáneas: reintentar lectura
            const retryRes = await supabase
                .from('personal_finance_workspaces')
                .select('*')
                .eq('user_id', userId)
                .order('is_default', { ascending: false })
                .order('created_at', { ascending: true });
            workspaces = (retryRes.data || []) as PersonalWorkspace[];
        }
    }

    const rawPrefs = (prefsRes.data as PersonalFinancePreferences | null) || DEFAULT_PREFS(userId);
    const preferredId = requestedWorkspaceId ?? rawPrefs.active_workspace_id ?? null;
    const activeWorkspace =
        workspaces.find((w) => w.id === preferredId) ||
        workspaces.find((w) => w.is_default) ||
        workspaces[0] ||
        null;
    const activeWorkspaceId = activeWorkspace ? activeWorkspace.id : null;
    const includeLegacyNulls = Boolean(activeWorkspace?.is_default);

    let accountsQuery = supabase
        .from('personal_finance_accounts')
        .select('*')
        .eq('user_id', userId);
    let movementsQuery = supabase
        .from('personal_finance_movements')
        .select('*')
        .eq('user_id', userId);
    let budgetsQuery = supabase
        .from('personal_finance_budgets')
        .select('*')
        .eq('user_id', userId);
    let templatesQuery = supabase
        .from('personal_finance_templates')
        .select('*')
        .eq('user_id', userId);
    let recurrencesQuery = supabase
        .from('personal_finance_recurrences')
        .select('*')
        .eq('user_id', userId);

    if (activeWorkspaceId) {
        if (includeLegacyNulls) {
            const orFilter = `workspace_id.eq.${activeWorkspaceId},workspace_id.is.null`;
            accountsQuery = accountsQuery.or(orFilter);
            movementsQuery = movementsQuery.or(orFilter);
            budgetsQuery = budgetsQuery.or(orFilter);
            templatesQuery = templatesQuery.or(orFilter);
            recurrencesQuery = recurrencesQuery.or(orFilter);
        } else {
            accountsQuery = accountsQuery.eq('workspace_id', activeWorkspaceId);
            movementsQuery = movementsQuery.eq('workspace_id', activeWorkspaceId);
            budgetsQuery = budgetsQuery.eq('workspace_id', activeWorkspaceId);
            templatesQuery = templatesQuery.eq('workspace_id', activeWorkspaceId);
            recurrencesQuery = recurrencesQuery.eq('workspace_id', activeWorkspaceId);
        }
    }

    const [accountsRes, movementsRes, budgetsRes, templatesRes, recurrencesRes] = await Promise.all([
        accountsQuery
            .order('display_order', { ascending: true })
            .order('is_active', { ascending: false })
            .order('name', { ascending: true }),
        movementsQuery
            .order('movement_date', { ascending: false })
            .order('created_at', { ascending: false })
            .range(0, 4999),
        budgetsQuery
            .order('period_month', { ascending: false })
            .order('name', { ascending: true }),
        templatesQuery.order('template_name', { ascending: true }),
        recurrencesQuery.order('next_run_date', { ascending: true }),
    ]);

    const scopedErrors = [
        accountsRes.error,
        movementsRes.error,
        budgetsRes.error,
        templatesRes.error,
        recurrencesRes.error,
    ].filter(Boolean);

    if (scopedErrors.length > 0) {
        const firstMsg = scopedErrors[0]?.message || 'Error consultando finanzas personales.';
        return {
            preferences: rawPrefs,
            workspaces,
            activeWorkspaceId,
            accounts: [],
            categories: (categoriesRes.data || []) as PersonalCategory[],
            contacts: (contactsRes.data || []) as PersonalContact[],
            movements: [],
            budgets: [],
            templates: [],
            recurrences: [],
            error: firstMsg,
        };
    }

    return {
        preferences: { ...rawPrefs, active_workspace_id: activeWorkspaceId },
        workspaces,
        activeWorkspaceId,
        accounts: ((accountsRes.data || []) as PersonalAccount[]).map((a) => ({
            ...a,
            account_group: a.account_group || (a.account_type === 'pocket' ? 'pocket' : 'account'),
            custom_type_label: a.custom_type_label || null,
            icon: a.icon || 'bank',
            color_hex: a.color_hex || '#A78350',
            display_order: Number(a.display_order) || 0,
            initial_balance: Number(a.initial_balance) || 0,
        })),
        categories: (categoriesRes.data || []) as PersonalCategory[],
        contacts: (contactsRes.data || []) as PersonalContact[],
        movements: ((movementsRes.data || []) as PersonalMovement[]).map((m) => ({
            ...m,
            amount: Number(m.amount) || 0,
        })),
        budgets: ((budgetsRes.data || []) as PersonalBudget[]).map((b) => ({
            ...b,
            limit_amount: Number(b.limit_amount) || 0,
        })),
        templates: ((templatesRes.data || []) as PersonalTemplate[]).map((t) => ({
            ...t,
            amount: Number(t.amount) || 0,
        })),
        recurrences: ((recurrencesRes.data || []) as PersonalRecurrence[]).map((r) => ({
            ...r,
            amount: Number(r.amount) || 0,
        })),
        schemaNotReady: false,
        error: null,
    };
}

export async function createPersonalWorkspace(
    dto: SavePersonalWorkspaceDTO,
): Promise<PersonalWorkspace> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_workspaces')
        .insert({
            user_id: userId,
            name: dto.name.trim(),
            description: dto.description?.trim() || null,
            icon: dto.icon || (dto.is_sandbox ? 'sandbox' : 'workspace'),
            color_hex: dto.color_hex || (dto.is_sandbox ? '#B57A3D' : '#A78350'),
            is_default: false,
            is_sandbox: Boolean(dto.is_sandbox),
        })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return data as PersonalWorkspace;
}

export async function updatePersonalWorkspace(
    id: string,
    dto: Partial<SavePersonalWorkspaceDTO>,
): Promise<PersonalWorkspace> {
    const userId = await requireAuthenticatedDesignerId();
    const payload: Record<string, unknown> = {};
    if (dto.name !== undefined) payload.name = dto.name.trim();
    if (dto.description !== undefined) payload.description = dto.description?.trim() || null;
    if (dto.icon !== undefined) payload.icon = dto.icon;
    if (dto.color_hex !== undefined) payload.color_hex = dto.color_hex;

    const { data, error } = await supabase
        .from('personal_finance_workspaces')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return data as PersonalWorkspace;
}

export async function setActivePersonalWorkspace(workspaceId: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { error } = await supabase
        .from('personal_finance_preferences')
        .upsert(
            { user_id: userId, active_workspace_id: workspaceId },
            { onConflict: 'user_id' },
        );

    if (error) throw new Error(error.message);
}

async function deleteScopedWorkspaceRecords(userId: string, workspaceId: string): Promise<void> {
    // Borrado en orden seguro respetando RESTRICT entre movements.account_id y accounts
    const steps: { table: string; errLabel: string }[] = [
        { table: 'personal_finance_movements', errLabel: 'movimientos' },
        { table: 'personal_finance_recurrences', errLabel: 'repeticiones' },
        { table: 'personal_finance_templates', errLabel: 'plantillas' },
        { table: 'personal_finance_budgets', errLabel: 'presupuestos' },
        { table: 'personal_finance_accounts', errLabel: 'cuentas' },
    ];

    for (const step of steps) {
        const { error } = await supabase
            .from(step.table)
            .delete()
            .eq('user_id', userId)
            .eq('workspace_id', workspaceId);
        if (error) {
            throw new Error(`No se pudieron eliminar ${step.errLabel} de este espacio: ${error.message}`);
        }
    }
}

export async function clearSandboxWorkspaceData(workspaceId: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { data: ws, error: wsErr } = await supabase
        .from('personal_finance_workspaces')
        .select('id, is_default, is_sandbox')
        .eq('id', workspaceId)
        .eq('user_id', userId)
        .single();

    if (wsErr || !ws) throw new Error(wsErr?.message || 'Espacio no encontrado.');
    if (ws.is_default || !ws.is_sandbox) {
        throw new Error('Solo se pueden vaciar espacios marcados como Modo Pruebas.');
    }

    await deleteScopedWorkspaceRecords(userId, workspaceId);
}

export async function deletePersonalWorkspace(workspaceId: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { data: ws, error: wsErr } = await supabase
        .from('personal_finance_workspaces')
        .select('id, is_default')
        .eq('id', workspaceId)
        .eq('user_id', userId)
        .single();

    if (wsErr || !ws) throw new Error(wsErr?.message || 'Espacio no encontrado.');
    if (ws.is_default) {
        throw new Error('El libro principal de finanzas reales está protegido y no puede eliminarse.');
    }

    await deleteScopedWorkspaceRecords(userId, workspaceId);

    const { data: defaultWs } = await supabase
        .from('personal_finance_workspaces')
        .select('id')
        .eq('user_id', userId)
        .eq('is_default', true)
        .maybeSingle();

    await supabase
        .from('personal_finance_preferences')
        .update({ active_workspace_id: defaultWs?.id || null })
        .eq('user_id', userId)
        .eq('active_workspace_id', workspaceId);

    const { error: delErr } = await supabase
        .from('personal_finance_workspaces')
        .delete()
        .eq('id', workspaceId)
        .eq('user_id', userId);

    if (delErr) throw new Error(delErr.message);
}

export async function seedSandboxWorkspaceSampleData(
    workspaceId: string,
    existingCategories: PersonalCategory[],
): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { data: ws, error: wsErr } = await supabase
        .from('personal_finance_workspaces')
        .select('id, is_sandbox, is_default')
        .eq('id', workspaceId)
        .eq('user_id', userId)
        .single();

    if (wsErr || !ws) throw new Error(wsErr?.message || 'Espacio no encontrado.');
    if (ws.is_default || !ws.is_sandbox) {
        throw new Error('Los datos de ensayo solo pueden cargarse dentro de un Espacio de Pruebas.');
    }

    let categories = existingCategories;
    if (categories.length === 0) {
        await createSuggestedStarterCategories();
        const { data: refreshedCats } = await supabase
            .from('personal_finance_categories')
            .select('*')
            .eq('user_id', userId);
        categories = (refreshedCats || []) as PersonalCategory[];
    }

    const expenseCat = (needle: string) =>
        categories.find((c) => c.kind === 'expense' && c.name.toLowerCase().includes(needle))?.id ||
        categories.find((c) => c.kind === 'expense')?.id ||
        null;
    const incomeCat = (needle: string) =>
        categories.find((c) => c.kind === 'income' && c.name.toLowerCase().includes(needle))?.id ||
        categories.find((c) => c.kind === 'income')?.id ||
        null;

    const { data: createdAccounts, error: accErr } = await supabase
        .from('personal_finance_accounts')
        .insert([
            {
                user_id: userId,
                workspace_id: workspaceId,
                name: 'Bancolombia (Ensayo)',
                account_group: 'account',
                account_type: 'bank',
                icon: 'bank',
                color_hex: '#A78350',
                display_order: 1,
                initial_balance: 3500000,
                is_active: true,
                notes: 'Cuenta bancaria de simulación',
            },
            {
                user_id: userId,
                workspace_id: workspaceId,
                name: 'Efectivo Cartera (Ensayo)',
                account_group: 'account',
                account_type: 'cash',
                icon: 'cash',
                color_hex: '#3D6346',
                display_order: 2,
                initial_balance: 450000,
                is_active: true,
                notes: 'Efectivo diario de simulación',
            },
            {
                user_id: userId,
                workspace_id: workspaceId,
                name: 'Bolsillo Viajes (Ensayo)',
                account_group: 'pocket',
                account_type: 'pocket',
                icon: 'travel_pocket',
                color_hex: '#2F528F',
                display_order: 3,
                initial_balance: 1200000,
                is_active: true,
                notes: 'Apartado de metas y viajes',
            },
        ])
        .select('*');

    if (accErr || !createdAccounts || createdAccounts.length < 3) {
        throw new Error(accErr?.message || 'No se pudieron crear las cuentas de prueba.');
    }

    const bankAcc = createdAccounts[0];
    const cashAcc = createdAccounts[1];
    const pocketAcc = createdAccounts[2];
    const todayIso = getTodayIsoLocal();
    const curMonth = todayIso.slice(0, 7);
    const prevMonth = shiftMonthKey(curMonth, -1);
    const prev2Month = shiftMonthKey(curMonth, -2);
    const transferGroupId = generateUuidV4Fallback();

    const sampleMovements = [
        // Hace 2 meses
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'income',
            amount: 6800000,
            movement_date: `${prev2Month}-05`,
            account_id: bankAcc.id,
            category_id: incomeCat('honorarios'),
            contact_name: 'Honorarios Personales',
            notes: 'Ingreso de prueba mes -2',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 1850000,
            movement_date: `${prev2Month}-08`,
            account_id: bankAcc.id,
            category_id: expenseCat('vivienda'),
            contact_name: 'Administración y Servicios',
            notes: 'Pago hogar simulación',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 720000,
            movement_date: `${prev2Month}-15`,
            account_id: bankAcc.id,
            category_id: expenseCat('aliment'),
            contact_name: 'Carulla',
            notes: 'Mercado mensual ensayo',
        },
        // Mes anterior
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'income',
            amount: 7400000,
            movement_date: `${prevMonth}-04`,
            account_id: bankAcc.id,
            category_id: incomeCat('honorarios'),
            contact_name: 'Honorarios Personales',
            notes: 'Ingreso de prueba mes anterior',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'income',
            amount: 950000,
            movement_date: `${prevMonth}-18`,
            account_id: bankAcc.id,
            category_id: incomeCat('ahorr'),
            contact_name: 'Rendimientos',
            notes: 'Rendimientos cuenta ensayo',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 1900000,
            movement_date: `${prevMonth}-09`,
            account_id: bankAcc.id,
            category_id: expenseCat('vivienda'),
            contact_name: 'Administración y Servicios',
            notes: 'Hogar mes anterior',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 480000,
            movement_date: `${prevMonth}-14`,
            account_id: cashAcc.id,
            category_id: expenseCat('transporte'),
            contact_name: 'Estación Texaco',
            notes: 'Movilidad',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 640000,
            movement_date: `${prevMonth}-21`,
            account_id: bankAcc.id,
            category_id: expenseCat('salud'),
            contact_name: 'Medicina Prepagada',
            notes: 'Bienestar ensayo',
        },
        // Mes actual
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'income',
            amount: 8200000,
            movement_date: `${curMonth}-02`,
            account_id: bankAcc.id,
            category_id: incomeCat('honorarios'),
            contact_name: 'Honorarios Personales',
            notes: 'Ingreso principal mes actual (ensayo)',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 1920000,
            movement_date: `${curMonth}-04`,
            account_id: bankAcc.id,
            category_id: expenseCat('vivienda'),
            contact_name: 'Administración y Servicios',
            notes: 'Cuota vivienda mensual',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 540000,
            movement_date: `${curMonth}-07`,
            account_id: bankAcc.id,
            category_id: expenseCat('aliment'),
            contact_name: 'Éxito / Mercado',
            notes: 'Compras quincena',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 185000,
            movement_date: addDaysToIso(todayIso, -1),
            account_id: cashAcc.id,
            category_id: expenseCat('cuidado'),
            contact_name: 'Juan Valdez / Café',
            notes: 'Salidas y café',
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 320000,
            movement_date: todayIso,
            account_id: cashAcc.id,
            category_id: expenseCat('compras'),
            contact_name: 'Dólarcity / Hogar',
            notes: 'Detalles del hogar',
        },
        // Traslado de ensayo desde Bancolombia hacia Bolsillo Viajes
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'expense',
            amount: 600000,
            movement_date: `${curMonth}-06`,
            account_id: bankAcc.id,
            category_id: null,
            contact_name: pocketAcc.name,
            notes: 'Ahorro mensual para viaje (ensayo)',
            transfer_group_id: transferGroupId,
            transfer_counterpart_account_id: pocketAcc.id,
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            kind: 'income',
            amount: 600000,
            movement_date: `${curMonth}-06`,
            account_id: pocketAcc.id,
            category_id: null,
            contact_name: bankAcc.name,
            notes: 'Ahorro mensual para viaje (ensayo)',
            transfer_group_id: transferGroupId,
            transfer_counterpart_account_id: bankAcc.id,
        },
    ];

    const { error: movErr } = await supabase
        .from('personal_finance_movements')
        .insert(sampleMovements);
    if (movErr) throw new Error(movErr.message);

    await supabase.from('personal_finance_budgets').insert([
        {
            user_id: userId,
            workspace_id: workspaceId,
            name: 'Presupuesto General (Ensayo)',
            period_month: curMonth,
            category_id: null,
            limit_amount: 4500000,
            is_active: true,
        },
        {
            user_id: userId,
            workspace_id: workspaceId,
            name: 'Tope Alimentación (Ensayo)',
            period_month: curMonth,
            category_id: expenseCat('aliment'),
            limit_amount: 900000,
            is_active: true,
        },
    ]);
}

export async function copyBudgetsFromPreviousMonth(
    workspaceId: string | null,
    fromMonth: string,
    toMonth: string,
): Promise<{ copiedCount: number }> {
    const userId = await requireAuthenticatedDesignerId();
    let prevQuery = supabase
        .from('personal_finance_budgets')
        .select('*')
        .eq('user_id', userId)
        .eq('period_month', fromMonth);
    if (workspaceId) {
        prevQuery = prevQuery.eq('workspace_id', workspaceId);
    }

    const { data: prevRows, error: prevErr } = await prevQuery;
    if (prevErr) throw new Error(prevErr.message);
    const list = (prevRows || []) as PersonalBudget[];
    if (list.length === 0) return { copiedCount: 0 };

    let curQuery = supabase
        .from('personal_finance_budgets')
        .select('name, category_id')
        .eq('user_id', userId)
        .eq('period_month', toMonth);
    if (workspaceId) {
        curQuery = curQuery.eq('workspace_id', workspaceId);
    }
    const { data: curRows } = await curQuery;
    const existingKeys = new Set(
        (curRows || []).map((r) => `${r.category_id || 'all'}::${(r.name || '').toLowerCase()}`),
    );

    const toInsert = list
        .filter((b) => !existingKeys.has(`${b.category_id || 'all'}::${b.name.toLowerCase()}`))
        .map((b) => ({
            user_id: userId,
            workspace_id: workspaceId || null,
            name: b.name,
            period_month: toMonth,
            category_id: b.category_id,
            limit_amount: Number(b.limit_amount),
            is_active: b.is_active,
        }));

    if (toInsert.length === 0) return { copiedCount: 0 };

    const { error: insErr } = await supabase.from('personal_finance_budgets').insert(toInsert);
    if (insErr) throw new Error(insErr.message);
    return { copiedCount: toInsert.length };
}

export async function upsertPersonalPreferences(
    dto: UpsertPersonalPreferencesDTO,
): Promise<PersonalFinancePreferences> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_preferences')
        .upsert({ user_id: userId, ...dto }, { onConflict: 'user_id' })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return data as PersonalFinancePreferences;
}

export async function createPersonalAccount(
    dto: SavePersonalAccountDTO,
): Promise<PersonalAccount> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_accounts')
        .insert({
            user_id: userId,
            workspace_id: dto.workspace_id || null,
            name: dto.name.trim(),
            account_group:
                dto.account_group || (dto.account_type === 'pocket' ? 'pocket' : 'account'),
            account_type: dto.account_type,
            custom_type_label: dto.custom_type_label?.trim() || null,
            icon: dto.icon || 'bank',
            color_hex: dto.color_hex || '#A78350',
            display_order: Number(dto.display_order) || 0,
            initial_balance: Number(dto.initial_balance) || 0,
            notes: dto.notes?.trim() || null,
            is_active: dto.is_active ?? true,
        })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalAccount), initial_balance: Number(data.initial_balance) || 0 };
}

export async function updatePersonalAccount(
    id: string,
    dto: Partial<SavePersonalAccountDTO>,
): Promise<PersonalAccount> {
    const userId = await requireAuthenticatedDesignerId();
    const payload: Record<string, unknown> = {};
    if (dto.name !== undefined) payload.name = dto.name.trim();
    if (dto.account_group !== undefined) payload.account_group = dto.account_group;
    if (dto.account_type !== undefined) payload.account_type = dto.account_type;
    if (dto.custom_type_label !== undefined) {
        payload.custom_type_label = dto.custom_type_label?.trim() || null;
    }
    if (dto.icon !== undefined) payload.icon = dto.icon;
    if (dto.color_hex !== undefined) payload.color_hex = dto.color_hex;
    if (dto.display_order !== undefined) payload.display_order = Number(dto.display_order) || 0;
    if (dto.initial_balance !== undefined) payload.initial_balance = Number(dto.initial_balance) || 0;
    if (dto.notes !== undefined) payload.notes = dto.notes?.trim() || null;
    if (dto.is_active !== undefined) payload.is_active = dto.is_active;

    const { data, error } = await supabase
        .from('personal_finance_accounts')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalAccount), initial_balance: Number(data.initial_balance) || 0 };
}

export async function deletePersonalAccount(id: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { count, error: checkErr } = await supabase
        .from('personal_finance_movements')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('account_id', id);

    if (checkErr) throw new Error(checkErr.message);
    if ((count || 0) > 0) {
        throw new Error(
            'Esta cuenta tiene movimientos históricos. Para no perder su trazabilidad ni descuadrar otras cuentas, desactívala con el cuadro de verificación.',
        );
    }

    const { error } = await supabase
        .from('personal_finance_accounts')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

    if (error) throw new Error(error.message);
}

export async function reorderPersonalAccounts(orderedAccountIds: string[]): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    for (let idx = 0; idx < orderedAccountIds.length; idx += 1) {
        const accountId = orderedAccountIds[idx];
        const { error } = await supabase
            .from('personal_finance_accounts')
            .update({ display_order: idx + 1 })
            .eq('id', accountId)
            .eq('user_id', userId);
        if (error) throw new Error(error.message);
    }
}

export async function createPersonalCategory(
    dto: SavePersonalCategoryDTO,
): Promise<PersonalCategory> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_categories')
        .insert({
            user_id: userId,
            kind: dto.kind,
            name: dto.name.trim(),
            icon: dto.icon || '✦',
            color_hex: dto.color_hex || '#A78350',
            is_active: dto.is_active ?? true,
        })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return data as PersonalCategory;
}

export async function updatePersonalCategory(
    id: string,
    dto: Partial<SavePersonalCategoryDTO>,
): Promise<PersonalCategory> {
    const userId = await requireAuthenticatedDesignerId();
    const payload: Record<string, unknown> = {};
    if (dto.name !== undefined) payload.name = dto.name.trim();
    if (dto.icon !== undefined) payload.icon = dto.icon;
    if (dto.color_hex !== undefined) payload.color_hex = dto.color_hex;
    if (dto.is_active !== undefined) payload.is_active = dto.is_active;

    const { data, error } = await supabase
        .from('personal_finance_categories')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return data as PersonalCategory;
}

export async function createSuggestedStarterCategories(): Promise<PersonalCategory[]> {
    const userId = await requireAuthenticatedDesignerId();
    const rows: (SavePersonalCategoryDTO & { user_id: string })[] = [
        { user_id: userId, kind: 'expense', name: 'Alimentación', icon: 'food', color_hex: '#A78350' },
        { user_id: userId, kind: 'expense', name: 'Vivienda y Servicios', icon: 'home_house', color_hex: '#8A6A4A' },
        { user_id: userId, kind: 'expense', name: 'Transporte', icon: 'transport', color_hex: '#5E6D7E' },
        { user_id: userId, kind: 'expense', name: 'Salud y Bienestar', icon: 'wellness', color_hex: '#3D6346' },
        { user_id: userId, kind: 'expense', name: 'Cuidado Personal', icon: 'beauty', color_hex: '#7D5A68' },
        { user_id: userId, kind: 'expense', name: 'Educación y Viajes', icon: 'travel', color_hex: '#32699E' },
        { user_id: userId, kind: 'expense', name: 'Compras y Hogar', icon: 'grocery', color_hex: '#9E3B3B' },
        { user_id: userId, kind: 'income', name: 'Honorarios Personales', icon: 'fees', color_hex: '#3D6346' },
        { user_id: userId, kind: 'income', name: 'Ahorros / Rendimientos', icon: 'investment', color_hex: '#A78350' },
        { user_id: userId, kind: 'income', name: 'Otros Ingresos', icon: 'other', color_hex: '#8A6A4A' },
    ];

    const { data, error } = await supabase
        .from('personal_finance_categories')
        .upsert(rows, { onConflict: 'user_id,kind,name', ignoreDuplicates: true })
        .select('*');

    if (error) throw new Error(error.message);
    return (data || []) as PersonalCategory[];
}

export async function createPersonalContact(
    dto: SavePersonalContactDTO,
): Promise<PersonalContact> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_contacts')
        .upsert(
            {
                user_id: userId,
                contact_role: dto.contact_role,
                name: dto.name.trim(),
                is_active: dto.is_active ?? true,
            },
            { onConflict: 'user_id,contact_role,name' },
        )
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return data as PersonalContact;
}

export async function updatePersonalContact(
    id: string,
    dto: Partial<SavePersonalContactDTO>,
): Promise<PersonalContact> {
    const userId = await requireAuthenticatedDesignerId();
    const payload: Record<string, unknown> = {};
    if (dto.name !== undefined) payload.name = dto.name.trim();
    if (dto.is_active !== undefined) payload.is_active = dto.is_active;

    const { data, error } = await supabase
        .from('personal_finance_contacts')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return data as PersonalContact;
}

export async function createPersonalMovement(
    dto: SavePersonalMovementDTO,
): Promise<PersonalMovement> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_movements')
        .insert({
            user_id: userId,
            workspace_id: dto.workspace_id || null,
            kind: dto.kind,
            amount: Number(dto.amount),
            movement_date: dto.movement_date,
            account_id: dto.account_id,
            category_id: dto.category_id || null,
            contact_id: dto.contact_id || null,
            contact_name: dto.contact_name?.trim() || null,
            notes: dto.notes?.trim() || null,
            template_id: dto.template_id || null,
            recurrence_id: dto.recurrence_id || null,
            recurrence_occurrence_date: dto.recurrence_occurrence_date || null,
            transfer_group_id: dto.transfer_group_id || null,
            transfer_counterpart_account_id: dto.transfer_counterpart_account_id || null,
        })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalMovement), amount: Number(data.amount) || 0 };
}

export async function updatePersonalMovement(
    id: string,
    dto: Partial<SavePersonalMovementDTO>,
): Promise<PersonalMovement> {
    const userId = await requireAuthenticatedDesignerId();
    const payload: Record<string, unknown> = {};
    if (dto.kind !== undefined) payload.kind = dto.kind;
    if (dto.amount !== undefined) payload.amount = Number(dto.amount);
    if (dto.movement_date !== undefined) payload.movement_date = dto.movement_date;
    if (dto.account_id !== undefined) payload.account_id = dto.account_id;
    if (dto.category_id !== undefined) payload.category_id = dto.category_id || null;
    if (dto.contact_id !== undefined) payload.contact_id = dto.contact_id || null;
    if (dto.contact_name !== undefined) payload.contact_name = dto.contact_name?.trim() || null;
    if (dto.notes !== undefined) payload.notes = dto.notes?.trim() || null;

    const { data, error } = await supabase
        .from('personal_finance_movements')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalMovement), amount: Number(data.amount) || 0 };
}

export async function deletePersonalMovement(id: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { data: existing, error: fetchErr } = await supabase
        .from('personal_finance_movements')
        .select('id, transfer_group_id')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);

    if (existing?.transfer_group_id) {
        const { error } = await supabase
            .from('personal_finance_movements')
            .delete()
            .eq('transfer_group_id', existing.transfer_group_id)
            .eq('user_id', userId);
        if (error) throw new Error(error.message);
        return;
    }

    const { error } = await supabase
        .from('personal_finance_movements')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

    if (error) throw new Error(error.message);
}

function generateUuidV4Fallback(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return globalThis.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = Math.floor(Math.random() * 16);
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

/**
 * Registra un traslado atómico enlazado entre dos cuentas/bolsillos propios:
 * - Pata salida (expense) en from_account_id -> contraparte to_account_id
 * - Pata entrada (income) en to_account_id -> contraparte from_account_id
 */
export async function createPersonalTransfer(dto: SavePersonalTransferDTO): Promise<void> {
    if (dto.from_account_id === dto.to_account_id) {
        throw new Error('La cuenta de origen y la cuenta de destino deben ser diferentes.');
    }
    const amount = Number(dto.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('El valor del traslado debe ser mayor que cero.');
    }

    const userId = await requireAuthenticatedDesignerId();
    const { data: accs, error: accErr } = await supabase
        .from('personal_finance_accounts')
        .select('id, name')
        .eq('user_id', userId)
        .in('id', [dto.from_account_id, dto.to_account_id]);

    if (accErr) throw new Error(accErr.message);
    const nameMap = new Map<string, string>();
    for (const a of accs || []) nameMap.set(a.id, a.name);

    const fromName = nameMap.get(dto.from_account_id) || 'Cuenta origen';
    const toName = nameMap.get(dto.to_account_id) || 'Cuenta destino';
    const transferGroupId = generateUuidV4Fallback();
    const cleanNotes = dto.notes?.trim() || null;

    const { error } = await supabase.from('personal_finance_movements').insert([
        {
            user_id: userId,
            workspace_id: dto.workspace_id || null,
            kind: 'expense',
            amount,
            movement_date: dto.movement_date,
            account_id: dto.from_account_id,
            category_id: null,
            contact_id: null,
            contact_name: toName,
            notes: cleanNotes,
            transfer_group_id: transferGroupId,
            transfer_counterpart_account_id: dto.to_account_id,
        },
        {
            user_id: userId,
            workspace_id: dto.workspace_id || null,
            kind: 'income',
            amount,
            movement_date: dto.movement_date,
            account_id: dto.to_account_id,
            category_id: null,
            contact_id: null,
            contact_name: fromName,
            notes: cleanNotes,
            transfer_group_id: transferGroupId,
            transfer_counterpart_account_id: dto.from_account_id,
        },
    ]);

    if (error) throw new Error(error.message);
}

export async function updatePersonalTransfer(
    transferGroupId: string,
    dto: SavePersonalTransferDTO,
): Promise<void> {
    if (dto.from_account_id === dto.to_account_id) {
        throw new Error('La cuenta de origen y la cuenta de destino deben ser diferentes.');
    }
    const amount = Number(dto.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('El valor del traslado debe ser mayor que cero.');
    }

    const userId = await requireAuthenticatedDesignerId();
    const { data: accs, error: accErr } = await supabase
        .from('personal_finance_accounts')
        .select('id, name')
        .eq('user_id', userId)
        .in('id', [dto.from_account_id, dto.to_account_id]);

    if (accErr) throw new Error(accErr.message);
    const nameMap = new Map<string, string>();
    for (const a of accs || []) nameMap.set(a.id, a.name);

    const fromName = nameMap.get(dto.from_account_id) || 'Cuenta origen';
    const toName = nameMap.get(dto.to_account_id) || 'Cuenta destino';
    const cleanNotes = dto.notes?.trim() || null;

    const { error: outErr } = await supabase
        .from('personal_finance_movements')
        .update({
            amount,
            movement_date: dto.movement_date,
            account_id: dto.from_account_id,
            contact_name: toName,
            notes: cleanNotes,
            transfer_counterpart_account_id: dto.to_account_id,
        })
        .eq('transfer_group_id', transferGroupId)
        .eq('user_id', userId)
        .eq('kind', 'expense');

    if (outErr) throw new Error(outErr.message);

    const { error: inErr } = await supabase
        .from('personal_finance_movements')
        .update({
            amount,
            movement_date: dto.movement_date,
            account_id: dto.to_account_id,
            contact_name: fromName,
            notes: cleanNotes,
            transfer_counterpart_account_id: dto.from_account_id,
        })
        .eq('transfer_group_id', transferGroupId)
        .eq('user_id', userId)
        .eq('kind', 'income');

    if (inErr) throw new Error(inErr.message);
}

export async function createPersonalBudget(
    dto: SavePersonalBudgetDTO,
): Promise<PersonalBudget> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_budgets')
        .insert({
            user_id: userId,
            workspace_id: dto.workspace_id || null,
            name: dto.name.trim(),
            period_month: dto.period_month,
            category_id: dto.category_id || null,
            limit_amount: Number(dto.limit_amount),
            is_active: dto.is_active ?? true,
        })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalBudget), limit_amount: Number(data.limit_amount) || 0 };
}

export async function updatePersonalBudget(
    id: string,
    dto: Partial<SavePersonalBudgetDTO>,
): Promise<PersonalBudget> {
    const userId = await requireAuthenticatedDesignerId();
    const payload: Record<string, unknown> = {};
    if (dto.name !== undefined) payload.name = dto.name.trim();
    if (dto.period_month !== undefined) payload.period_month = dto.period_month;
    if (dto.category_id !== undefined) payload.category_id = dto.category_id || null;
    if (dto.limit_amount !== undefined) payload.limit_amount = Number(dto.limit_amount);
    if (dto.is_active !== undefined) payload.is_active = dto.is_active;

    const { data, error } = await supabase
        .from('personal_finance_budgets')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalBudget), limit_amount: Number(data.limit_amount) || 0 };
}

export async function deletePersonalBudget(id: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { error } = await supabase
        .from('personal_finance_budgets')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

    if (error) throw new Error(error.message);
}

export async function createPersonalTemplate(
    dto: SavePersonalTemplateDTO,
): Promise<PersonalTemplate> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_templates')
        .insert({
            user_id: userId,
            workspace_id: dto.workspace_id || null,
            kind: dto.kind,
            template_name: dto.template_name.trim(),
            amount: Number(dto.amount),
            category_id: dto.category_id || null,
            account_id: dto.account_id || null,
            contact_id: dto.contact_id || null,
            contact_name: dto.contact_name?.trim() || null,
            notes: dto.notes?.trim() || null,
            is_active: dto.is_active ?? true,
        })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalTemplate), amount: Number(data.amount) || 0 };
}

export async function deletePersonalTemplate(id: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { error } = await supabase
        .from('personal_finance_templates')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

    if (error) throw new Error(error.message);
}

export async function createPersonalRecurrence(
    dto: SavePersonalRecurrenceDTO,
): Promise<PersonalRecurrence> {
    const userId = await requireAuthenticatedDesignerId();
    const { data, error } = await supabase
        .from('personal_finance_recurrences')
        .insert({
            user_id: userId,
            workspace_id: dto.workspace_id || null,
            kind: dto.kind,
            title: dto.title.trim(),
            amount: Number(dto.amount),
            category_id: dto.category_id || null,
            account_id: dto.account_id,
            contact_id: dto.contact_id || null,
            contact_name: dto.contact_name?.trim() || null,
            notes: dto.notes?.trim() || null,
            frequency: dto.frequency,
            interval_count: Math.max(1, Math.floor(dto.interval_count || 1)),
            start_date: dto.start_date,
            end_date: dto.end_date || null,
            next_run_date: dto.next_run_date || dto.start_date,
            is_active: dto.is_active ?? true,
        })
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalRecurrence), amount: Number(data.amount) || 0 };
}

/**
 * Edita o pausa una regla de repetición futura.
 * Nunca modifica movimientos históricos ya registrados en `personal_finance_movements`.
 */
export async function updatePersonalRecurrence(
    id: string,
    dto: Partial<SavePersonalRecurrenceDTO>,
): Promise<PersonalRecurrence> {
    const userId = await requireAuthenticatedDesignerId();
    const payload: Record<string, unknown> = {};
    if (dto.title !== undefined) payload.title = dto.title.trim();
    if (dto.amount !== undefined) payload.amount = Number(dto.amount);
    if (dto.category_id !== undefined) payload.category_id = dto.category_id || null;
    if (dto.account_id !== undefined) payload.account_id = dto.account_id;
    if (dto.contact_id !== undefined) payload.contact_id = dto.contact_id || null;
    if (dto.contact_name !== undefined) payload.contact_name = dto.contact_name?.trim() || null;
    if (dto.notes !== undefined) payload.notes = dto.notes?.trim() || null;
    if (dto.frequency !== undefined) payload.frequency = dto.frequency;
    if (dto.interval_count !== undefined) {
        payload.interval_count = Math.max(1, Math.floor(dto.interval_count || 1));
    }
    if (dto.end_date !== undefined) payload.end_date = dto.end_date || null;
    if (dto.next_run_date !== undefined) payload.next_run_date = dto.next_run_date;
    if (dto.is_active !== undefined) payload.is_active = dto.is_active;

    const { data, error } = await supabase
        .from('personal_finance_recurrences')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data as PersonalRecurrence), amount: Number(data.amount) || 0 };
}

/**
 * Elimina la regla futura de repetición; gracias a `ON DELETE SET NULL`,
 * los movimientos históricos ya registrados permanecen intactos.
 */
export async function deletePersonalRecurrence(id: string): Promise<void> {
    const userId = await requireAuthenticatedDesignerId();
    const { error } = await supabase
        .from('personal_finance_recurrences')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

    if (error) throw new Error(error.message);
}

/**
 * Ejecuta repeticiones vencidas hasta `upToDateIso` de forma idempotente,
 * capturando posibles colisiones únicas (23505) para evitar duplicados.
 */
export async function syncDuePersonalRecurrences(
    recurrences: PersonalRecurrence[],
    existingMovements: PersonalMovement[],
    upToDateIso: string = getTodayIsoLocal(),
): Promise<{ generatedCount: number }> {
    const userId = await requireAuthenticatedDesignerId();
    const due = computeDueRecurrenceOccurrences(recurrences, existingMovements, upToDateIso);
    if (due.length === 0) {
        return { generatedCount: 0 };
    }

    let generatedCount = 0;
    const latestDateByRecurrence = new Map<string, { lastDate: string; rec: PersonalRecurrence }>();

    for (const item of due) {
        const { recurrence, occurrenceDate } = item;
        const { error } = await supabase.from('personal_finance_movements').insert({
            user_id: userId,
            workspace_id: recurrence.workspace_id || null,
            kind: recurrence.kind,
            amount: Number(recurrence.amount),
            movement_date: occurrenceDate,
            account_id: recurrence.account_id,
            category_id: recurrence.category_id,
            contact_id: recurrence.contact_id,
            contact_name: recurrence.contact_name,
            notes: recurrence.notes || recurrence.title,
            recurrence_id: recurrence.id,
            recurrence_occurrence_date: occurrenceDate,
        });

        if (!error) {
            generatedCount += 1;
        } else if (error.code !== '23505') {
            throw new Error(error.message);
        }

        const prev = latestDateByRecurrence.get(recurrence.id);
        if (!prev || occurrenceDate > prev.lastDate) {
            latestDateByRecurrence.set(recurrence.id, { lastDate: occurrenceDate, rec: recurrence });
        }
    }

    for (const [recId, info] of latestDateByRecurrence.entries()) {
        const nextRunDate = advanceRecurrenceDate(
            info.lastDate,
            info.rec.frequency,
            info.rec.interval_count,
        );
        const shouldDeactivate = Boolean(info.rec.end_date && nextRunDate > info.rec.end_date);
        await supabase
            .from('personal_finance_recurrences')
            .update({
                next_run_date: nextRunDate,
                is_active: shouldDeactivate ? false : info.rec.is_active,
            })
            .eq('id', recId)
            .eq('user_id', userId);
    }

    return { generatedCount };
}
