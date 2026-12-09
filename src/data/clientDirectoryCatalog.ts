// ==============================================================================
// ATELIER DIGITAL — CATÁLOGO GEOGRÁFICO, INDICATIVOS Y ESTILO (MÓDULO 01)
// Archivo: src/data/clientDirectoryCatalog.ts
// ==============================================================================
// Catálogo curado de países principales, ciudades en cascada, indicativos
// telefónicos internacionales (E.164), chips de Alta Costura y helpers puros
// 100 % retrocompatibles con public.clients (cero migraciones SQL requeridas).
// ==============================================================================

export interface CountryCatalogItem {
    code: string;
    name: string;
    flag: string;
    dialCode: string;
    phonePlaceholder: string;
    minDigits: number;
    maxDigits: number;
    cities: string[];
}

export const OTHER_COUNTRY_CODE = 'OTHER';
export const OTHER_CITY_SENTINEL = '__OTHER_CITY__';

export const CLIENT_COUNTRY_CATALOG: CountryCatalogItem[] = [
    {
        code: 'CO',
        name: 'Colombia',
        flag: '🇨🇴',
        dialCode: '+57',
        phonePlaceholder: '310 987 6543',
        minDigits: 10,
        maxDigits: 10,
        cities: [
            'Barranquilla',
            'Bogotá',
            'Medellín',
            'Cartagena',
            'Cali',
            'Santa Marta',
            'Bucaramanga',
            'Pereira',
            'Valledupar',
            'Montería',
            'Sincelejo',
            'Cúcuta',
            'Manizales',
            'Armenia',
            'Villavicencio',
            'Ibagué',
            'Pasto',
            'Neiva',
        ],
    },
    {
        code: 'US',
        name: 'Estados Unidos',
        flag: '🇺🇸',
        dialCode: '+1',
        phonePlaceholder: '305 555 0198',
        minDigits: 10,
        maxDigits: 10,
        cities: [
            'New York',
            'Miami',
            'Orlando',
            'Houston',
            'Los Angeles',
            'Dallas',
            'Atlanta',
            'Chicago',
            'Washington D. C.',
            'Boston',
            'San Francisco',
            'Tampa',
            'West Palm Beach',
        ],
    },
    {
        code: 'ES',
        name: 'España',
        flag: '🇪🇸',
        dialCode: '+34',
        phonePlaceholder: '612 345 678',
        minDigits: 9,
        maxDigits: 9,
        cities: [
            'Madrid',
            'Barcelona',
            'Valencia',
            'Sevilla',
            'Marbella',
            'Málaga',
            'Bilbao',
            'Palma de Mallorca',
            'Alicante',
        ],
    },
    {
        code: 'PA',
        name: 'Panamá',
        flag: '🇵🇦',
        dialCode: '+507',
        phonePlaceholder: '6123 4567',
        minDigits: 7,
        maxDigits: 8,
        cities: ['Ciudad de Panamá', 'Colón', 'David', 'Santiago', 'Boquete', 'Chitré'],
    },
    {
        code: 'MX',
        name: 'México',
        flag: '🇲🇽',
        dialCode: '+52',
        phonePlaceholder: '55 1234 5678',
        minDigits: 10,
        maxDigits: 10,
        cities: [
            'Ciudad de México',
            'Monterrey',
            'Guadalajara',
            'Cancún',
            'Playa del Carmen',
            'Puebla',
            'Querétaro',
            'Mérida',
            'San Miguel de Allende',
        ],
    },
    {
        code: 'DO',
        name: 'República Dominicana',
        flag: '🇩🇴',
        dialCode: '+1',
        phonePlaceholder: '809 555 0142',
        minDigits: 10,
        maxDigits: 10,
        cities: ['Santo Domingo', 'Punta Cana', 'Santiago de los Caballeros', 'La Romana', 'Casa de Campo'],
    },
    {
        code: 'EC',
        name: 'Ecuador',
        flag: '🇪🇨',
        dialCode: '+593',
        phonePlaceholder: '99 123 4567',
        minDigits: 9,
        maxDigits: 10,
        cities: ['Quito', 'Guayaquil', 'Cuenca', 'Manta', 'Salinas'],
    },
    {
        code: 'PE',
        name: 'Perú',
        flag: '🇵🇪',
        dialCode: '+51',
        phonePlaceholder: '987 654 321',
        minDigits: 9,
        maxDigits: 9,
        cities: ['Lima', 'Arequipa', 'Cusco', 'Trujillo', 'Piura'],
    },
    {
        code: 'CL',
        name: 'Chile',
        flag: '🇨🇱',
        dialCode: '+56',
        phonePlaceholder: '9 8765 4321',
        minDigits: 9,
        maxDigits: 9,
        cities: ['Santiago', 'Viña del Mar', 'Valparaíso', 'Concepción', 'Antofagasta'],
    },
    {
        code: 'AR',
        name: 'Argentina',
        flag: '🇦🇷',
        dialCode: '+54',
        phonePlaceholder: '11 2345 6789',
        minDigits: 10,
        maxDigits: 11,
        cities: ['Buenos Aires', 'Córdoba', 'Mendoza', 'Rosario', 'Mar del Plata'],
    },
    {
        code: 'VE',
        name: 'Venezuela',
        flag: '🇻🇪',
        dialCode: '+58',
        phonePlaceholder: '414 123 4567',
        minDigits: 10,
        maxDigits: 10,
        cities: ['Caracas', 'Maracaibo', 'Valencia', 'Barquisimeto', 'Lechería', 'Margarita'],
    },
    {
        code: 'CA',
        name: 'Canadá',
        flag: '🇨🇦',
        dialCode: '+1',
        phonePlaceholder: '416 555 0199',
        minDigits: 10,
        maxDigits: 10,
        cities: ['Toronto', 'Montreal', 'Vancouver', 'Calgary', 'Ottawa'],
    },
    {
        code: 'FR',
        name: 'Francia',
        flag: '🇫🇷',
        dialCode: '+33',
        phonePlaceholder: '6 12 34 56 78',
        minDigits: 9,
        maxDigits: 9,
        cities: ['París', 'Niza', 'Cannes', 'Lyon', 'Marsella', 'Burdeos'],
    },
    {
        code: 'IT',
        name: 'Italia',
        flag: '🇮🇹',
        dialCode: '+39',
        phonePlaceholder: '347 123 4567',
        minDigits: 9,
        maxDigits: 10,
        cities: ['Milán', 'Roma', 'Florencia', 'Venecia', 'Nápoles', 'Turín'],
    },
    {
        code: 'GB',
        name: 'Reino Unido',
        flag: '🇬🇧',
        dialCode: '+44',
        phonePlaceholder: '7700 900123',
        minDigits: 10,
        maxDigits: 10,
        cities: ['Londres', 'Mánchester', 'Edimburgo', 'Birmingham', 'Oxford'],
    },
    {
        code: 'BR',
        name: 'Brasil',
        flag: '🇧🇷',
        dialCode: '+55',
        phonePlaceholder: '11 98765 4321',
        minDigits: 10,
        maxDigits: 11,
        cities: ['São Paulo', 'Río de Janeiro', 'Brasilia', 'Belo Horizonte', 'Curitiba'],
    },
];

export const COUTURE_STYLE_CHIPS: string[] = [
    'Alta Costura',
    'Novia / Bridal',
    'Gala & Red Carpet',
    'Cóctel',
    'Resort / Caribe',
    'Sastrería a Medida',
    'Carnaval / Fantasía',
    'Silueta Estructurada',
    'Drapeado Fluido',
    'Bordado Artesanal',
];

export function getCountryByCode(code: string): CountryCatalogItem | undefined {
    return CLIENT_COUNTRY_CATALOG.find((c) => c.code === code);
}

/**
 * Formatea dígitos locales de teléfono según estándar legible (ej. 333 236 2203).
 */
export function formatLocalPhoneDigits(raw: string, dialCode: string): string {
    const digits = raw.replace(/\D/g, '').slice(0, 12);
    if (!digits) return '';
    if (dialCode === '+57' || dialCode === '+1' || dialCode === '+52' || dialCode === '+58') {
        if (digits.length <= 3) return digits;
        if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
        return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 10)}`;
    }
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 10)}${digits.length > 10 ? ` ${digits.slice(10)}` : ''}`;
}

/**
 * Parsea un teléfono almacenado (ej. "+57 333 236 2203", "3332362203", "+1 305 555 0198")
 * en indicativo + número local + código de país.
 */
export function parseStoredPhone(rawPhone?: string | null): {
    dialCode: string;
    countryCode: string;
    localNumber: string;
} {
    const trimmed = (rawPhone || '').trim();
    if (!trimmed) {
        return { dialCode: '+57', countryCode: 'CO', localNumber: '' };
    }

    // Ordenar por longitud de indicativo descendente (+593 antes que +51, +507 antes que +5)
    const sortedByDialLen = [...CLIENT_COUNTRY_CATALOG].sort(
        (a, b) => b.dialCode.length - a.dialCode.length
    );

    if (trimmed.startsWith('+')) {
        const compact = trimmed.replace(/[^\d+]/g, '');
        for (const item of sortedByDialLen) {
            if (compact.startsWith(item.dialCode)) {
                const restDigits = compact.slice(item.dialCode.length);
                return {
                    dialCode: item.dialCode,
                    countryCode: item.code,
                    localNumber: formatLocalPhoneDigits(restDigits, item.dialCode),
                };
            }
        }
        // Indicativo internacional personalizado (ej. +971 ...)
        const customMatch = trimmed.match(/^(\+\d{1,4})\s*(.*)$/);
        if (customMatch) {
            return {
                dialCode: customMatch[1],
                countryCode: OTHER_COUNTRY_CODE,
                localNumber: formatLocalPhoneDigits(customMatch[2] || '', customMatch[1]),
            };
        }
    }

    const digitsOnly = trimmed.replace(/\D/g, '');
    return {
        dialCode: '+57',
        countryCode: 'CO',
        localNumber: formatLocalPhoneDigits(digitsOnly, '+57'),
    };
}

/**
 * Combina indicativo + número local en cadena estándar para guardar en public.clients.phone.
 */
export function composeStoredPhone(dialCode: string, localNumber: string): string {
    const cleanDigits = localNumber.replace(/\D/g, '');
    if (!cleanDigits) return '';
    const cleanDial = dialCode.trim().startsWith('+')
        ? `+${dialCode.replace(/\D/g, '')}`
        : `+${dialCode.replace(/\D/g, '') || '57'}`;
    return `${cleanDial} ${formatLocalPhoneDigits(cleanDigits, cleanDial)}`;
}

/**
 * Construye enlace directo de WhatsApp (https://wa.me/...) si el teléfono tiene suficientes dígitos.
 */
export function buildClientWhatsAppUrl(phone?: string | null, clientName?: string): string | null {
    const trimmed = (phone || '').trim();
    if (!trimmed) return null;

    let digits = trimmed.replace(/\D/g, '');
    if (digits.length < 8) return null;

    // Si es un celular colombiano antiguo sin indicativo (10 dígitos comenzando en 3), anteponer 57
    if (!trimmed.startsWith('+') && digits.length === 10 && digits.startsWith('3')) {
        digits = `57${digits}`;
    }

    const greeting = clientName
        ? `Hola ${clientName.split(' ')[0]}, te escribimos desde By Katherine Carroll · Atelier de Autor.`
        : 'Hola, te escribimos desde By Katherine Carroll · Atelier de Autor.';

    return `https://wa.me/${digits}?text=${encodeURIComponent(greeting)}`;
}

function normalizeText(str: string): string {
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

/**
 * Parsea la columna existente public.clients.city (ej. "Barranquilla, Colombia",
 * "Barranquilla", "Miami, Estados Unidos") para precargar País + Ciudad en edición.
 */
export function parseStoredLocation(rawCity?: string | null): {
    countryCode: string;
    citySelection: string;
    customCountry: string;
    customCity: string;
} {
    const trimmed = (rawCity || '').trim();
    if (!trimmed) {
        return {
            countryCode: 'CO',
            citySelection: '',
            customCountry: '',
            customCity: '',
        };
    }

    const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
    const firstPart = parts[0] || '';
    const secondPart = parts.length > 1 ? parts[parts.length - 1] : '';

    // 1. Si hay segunda parte (país explícito)
    if (secondPart) {
        const normCountry = normalizeText(secondPart);
        const matchedCountry = CLIENT_COUNTRY_CATALOG.find(
            (c) =>
                normalizeText(c.name) === normCountry ||
                normalizeText(c.code) === normCountry ||
                (c.code === 'US' && (normCountry === 'usa' || normCountry === 'ee.uu.' || normCountry === 'eeuu' || normCountry === 'united states'))
        );

        if (matchedCountry) {
            const matchedCity = matchedCountry.cities.find(
                (cityName) => normalizeText(cityName) === normalizeText(firstPart)
            );
            return {
                countryCode: matchedCountry.code,
                citySelection: matchedCity ? matchedCity : OTHER_CITY_SENTINEL,
                customCountry: '',
                customCity: matchedCity ? '' : firstPart,
            };
        }

        return {
            countryCode: OTHER_COUNTRY_CODE,
            citySelection: OTHER_CITY_SENTINEL,
            customCountry: secondPart,
            customCity: firstPart,
        };
    }

    // 2. Solo ciudad sin país: buscar en el catálogo de ciudades
    const normSingle = normalizeText(firstPart);
    for (const country of CLIENT_COUNTRY_CATALOG) {
        const matchedCity = country.cities.find(
            (cityName) => normalizeText(cityName) === normSingle
        );
        if (matchedCity) {
            return {
                countryCode: country.code,
                citySelection: matchedCity,
                customCountry: '',
                customCity: '',
            };
        }
    }

    // 3. Fallback: Colombia con ciudad personalizada
    return {
        countryCode: 'CO',
        citySelection: OTHER_CITY_SENTINEL,
        customCountry: '',
        customCity: firstPart,
    };
}

/**
 * Compone la cadena canónica "Ciudad, País" para almacenar en public.clients.city.
 */
export function composeStoredLocation(params: {
    countryCode: string;
    citySelection: string;
    customCountry: string;
    customCity: string;
}): string {
    const { countryCode, citySelection, customCountry, customCity } = params;
    const countryObj = getCountryByCode(countryCode);
    const finalCountry =
        countryCode === OTHER_COUNTRY_CODE ? customCountry.trim() : countryObj?.name || '';
    const finalCity =
        citySelection === OTHER_CITY_SENTINEL ? customCity.trim() : citySelection.trim();

    if (finalCity && finalCountry) return `${finalCity}, ${finalCountry}`;
    if (finalCity) return finalCity;
    if (finalCountry) return finalCountry;
    return '';
}

const TEST_CLIENT_PATTERNS = [
    /^\[test/i,
    /^\[piloto/i,
    /^\[pilot/i,
    /^\[e2e/i,
    /^\[qa/i,
    /^\[demo/i,
    /colegio\s+demostraci[oó]n/i,
    /demostraci[oó]n\s+atelier/i,
    /identidad\s+deshabilitada/i,
    /@atelier-pilot\.invalid$/i,
    /^clienta0[1-4]@bykatherinecarroll\.com$/i,
    /^prueba\s+bkc$/i,
];

/**
 * Detecta fichas de prueba/piloto/demostración para el filtro rápido "Ocultar pruebas/demo" en M01.
 */
export function isTestOrDemoClientRecord(client: {
    full_name?: string | null;
    email?: string | null;
}): boolean {
    const name = (client.full_name || '').trim();
    const email = (client.email || '').trim();
    return TEST_CLIENT_PATTERNS.some((rx) => rx.test(name) || rx.test(email));
}
