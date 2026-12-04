// ==============================================================================
// ATELIER DIGITAL — RESOLUCIÓN DE RUTA DE CONTINUACIÓN DESDE PORTADA
// Archivo: src/utils/homeRoute.ts
// ==============================================================================
// Determina la ruta de continuación desde la portada pública (`app/index.tsx`)
// según el rol autenticado, evitando redirecciones erróneas del perfil admin
// hacia `/(client)`.
// ==============================================================================

export type AuthenticatedAppRole = 'admin' | 'designer' | 'client' | null | undefined;
export type HomeContinueRoute = '/(admin)' | '/(designer)' | '/(client)' | '/(auth)/login';

export function resolveHomeContinueRoute(role: AuthenticatedAppRole): HomeContinueRoute {
    if (role === 'admin') {
        return '/(admin)';
    }
    if (role === 'designer') {
        return '/(designer)';
    }
    if (role === 'client') {
        return '/(client)';
    }
    return '/(auth)/login';
}
