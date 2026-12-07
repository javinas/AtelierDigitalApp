// ==============================================================================
// ATELIER DIGITAL — ETIQUETAS EN ESPAÑOL PARA BITÁCORA DE ACTIVIDAD M09
// Archivo: src/utils/portalActivityLabels.ts
// ==============================================================================
// Traduce para visualización los códigos almacenados en
// public.client_portal_activity_log.event_type sin modificar los códigos,
// identificadores ni la estructura almacenada en base de datos.
// ==============================================================================

export const PORTAL_ACTIVITY_EVENT_LABELS: Record<string, string> = {
    // Eventos de negocio (triggers y RPCs del sistema)
    access_created: 'Acceso al portal registrado',
    access_status_changed: 'Estado de acceso actualizado',
    access_identity_linked: 'Cuenta de clienta vinculada al portal',
    access_deleted: 'Acceso al portal eliminado',
    invitation_issued: 'Invitación criptográfica emitida',
    invitation_email_dispatched: 'Correo de invitación despachado vía SMTP',
    invitation_accepted: 'Invitación aceptada y cuenta vinculada',
    invitation_revoked: 'Invitación revocada',
    invitation_expired: 'Invitación expirada',
    invitation_failed: 'Intento de aceptación de invitación fallido',
    invitation_updated: 'Estado de invitación actualizado',
    invitation_deleted: 'Registro de invitación eliminado',
    permission_granted: 'Permiso del portal otorgado',
    permission_revoked: 'Permiso del portal revocado',
    permission_deleted: 'Permiso del portal eliminado',
    client_approval_submitted: 'Visto bueno formal registrado por la clienta',
    client_observation_submitted: 'Observación enviada por la clienta',
    interaction_acknowledged: 'Interacción de clienta revisada por el atelier',

    // Eventos de telemetría de uso (public.log_portal_event)
    view_portal_home: 'Ingreso a portada del portal',
    view_creation: 'Consulta de ficha de creación',
    view_sketches: 'Consulta de bocetos y moodboard',
    view_fabrics: 'Consulta de telas y materiales',
    view_quotation: 'Consulta de cotización y resumen económico',
    view_appointment: 'Consulta de citas y agenda',
    view_measurements: 'Consulta de historial de sesiones de medidas',
    view_fittings: 'Consulta de pruebas de calce',
    auth_logout: 'Cierre de sesión en el portal',

    // Evento local de demostración (compatibilidad histórica)
    portal_switches_updated_demo: 'Permisos modulares actualizados (DEMO)',
};

export function getPortalActivityEventLabel(eventType?: string | null): string {
    if (!eventType) return 'Evento registrado';
    return PORTAL_ACTIVITY_EVENT_LABELS[eventType] || eventType;
}
