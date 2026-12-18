// ==============================================================================
// ATELIER DIGITAL — MEDIA EDITORIAL DE PRENDAS PARA SALÓN PRIVADO M09
// Archivo: src/utils/portalGarmentMedia.ts
// ==============================================================================

import { ImageSourcePropType } from 'react-native';

const FALLBACK_COUTURE = require('../../assets/service_couture.jpg');

const GARMENT_EDITORIAL_MAP: Record<string, ImageSourcePropType> = {
    dress: require('../../assets/garments/dress.jpg'),
    evening_gown: require('../../assets/garments/evening_gown.jpg'),
    bridal_gown: require('../../assets/garments/bridal_gown.jpg'),
    draped_asymmetric_dress: require('../../assets/garments/draped_asymmetric_dress.jpg'),
    shirt_dress: require('../../assets/garments/shirt_dress.jpg'),
    bodice: require('../../assets/garments/bodice.jpg'),
    corset: require('../../assets/garments/corset.jpg'),
    jacket: require('../../assets/garments/jacket.jpg'),
    bomber_jacket: require('../../assets/garments/bomber_jacket.jpg'),
    denim_couture_jacket: require('../../assets/garments/denim_couture_jacket.jpg'),
    tailored_vest: require('../../assets/garments/tailored_vest.jpg'),
    trench_coat: require('../../assets/garments/trench_coat.jpg'),
    coat: require('../../assets/garments/coat.jpg'),
    atelier_robe: require('../../assets/garments/atelier_robe.jpg'),
    blouse: require('../../assets/garments/blouse.jpg'),
    shirt: require('../../assets/garments/shirt.jpg'),
    skirt: require('../../assets/garments/skirt.jpg'),
    pants: require('../../assets/garments/pants.jpg'),
    cargo_pants: require('../../assets/garments/cargo_pants.jpg'),
    short: require('../../assets/garments/short.jpg'),
    sleeve: require('../../assets/garments/sleeve.jpg'),
};

export function resolvePortalGarmentPhoto(
    garmentType?: string | null,
    creationType?: string | null,
): ImageSourcePropType {
    const gt = (garmentType || '').trim().toLowerCase();
    if (gt && GARMENT_EDITORIAL_MAP[gt]) {
        return GARMENT_EDITORIAL_MAP[gt];
    }
    const ct = (creationType || '').trim().toLowerCase();
    if (ct === 'bridal') return GARMENT_EDITORIAL_MAP.bridal_gown;
    if (ct === 'gala') return GARMENT_EDITORIAL_MAP.evening_gown;
    if (ct === 'corporate') return GARMENT_EDITORIAL_MAP.jacket;
    return FALLBACK_COUTURE;
}
