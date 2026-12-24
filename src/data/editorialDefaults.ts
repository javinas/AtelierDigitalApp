// ==============================================================================
// ATELIER DIGITAL — ACTIVOS ORIGINALES Y CONTENIDO SEMILLA: RUNWAY 7 NEW YORK
// Archivo: src/data/editorialDefaults.ts
// ==============================================================================
// Conserva intactas las 5 piezas promocionales originales suministradas para
// Runway 7 (febrero de 2027 · Barranquilla: Alma del Caribe) y provee el
// contenido editorial inicial si la migración SQL aún no ha sido aplicada.
// ==============================================================================

import { EditorialEvent, EditorialPost, EditorialSource } from '../types/editorial';

export const LOCAL_EDITORIAL_ASSETS: Record<string, number> = {
    'local:journal/navidad-2026': require('../../assets/journal/navidad-2026-katherine-carroll.jpg'),
    'local:runway7/save-the-date-courtyard': require('../../assets/journal/runway7/save-the-date-courtyard.jpg'),
    'local:runway7/buy-tickets-sunset-sand': require('../../assets/journal/runway7/buy-tickets-sunset-sand.jpg'),
    'local:runway7/save-the-date-atelier-lace': require('../../assets/journal/runway7/save-the-date-atelier-lace.jpg'),
    'local:runway7/watch-nyfw-live-tropical': require('../../assets/journal/runway7/watch-nyfw-live-tropical.jpg'),
    'local:runway7/buy-tickets-silver-gala': require('../../assets/journal/runway7/buy-tickets-silver-gala.jpg'),
};

export const LOCAL_EDITORIAL_ASSET_META: Record<
    string,
    { label: string; aspectRatio: number }
> = {
    'local:journal/navidad-2026': {
        label: 'Feliz Navidad — Postal oficial By Katherine Carroll (desde el Caribe)',
        aspectRatio: 9 / 16,
    },
    'local:runway7/save-the-date-courtyard': {
        label: 'Save the Date — Conjunto marfil bordado (Runway 7)',
        aspectRatio: 576 / 1024,
    },
    'local:runway7/buy-tickets-sunset-sand': {
        label: 'Buy Your NYFW Tickets — Vestido resort arena (Runway 7)',
        aspectRatio: 768 / 1024,
    },
    'local:runway7/save-the-date-atelier-lace': {
        label: 'Save the Date — Vestido blanco encaje negro (Runway 7)',
        aspectRatio: 576 / 1024,
    },
    'local:runway7/watch-nyfw-live-tropical': {
        label: 'Watch NYFW Live — Vestido floral caribeño (Runway 7)',
        aspectRatio: 768 / 1024,
    },
    'local:runway7/buy-tickets-silver-gala': {
        label: 'Buy Your NYFW Tickets — Vestido de gala pedrería plata (Runway 7)',
        aspectRatio: 768 / 1024,
    },
};

export const SEED_RUNWAY7_EVENT: EditorialEvent = {
    id: 'seed-event-runway7-nyfw-2027',
    slug: 'runway-7-nyfw-febrero-2027',
    title_es: 'BARRANQUILLA LLEGA A NUEVA YORK',
    title_en: 'BARRANQUILLA ARRIVES IN NEW YORK',
    subtitle_es: 'Barranquilla: Alma del Caribe',
    subtitle_en: 'Barranquilla: Soul of the Caribbean',
    summary_es:
        'By Katherine Carroll presenta su colección "Barranquilla: Alma del Caribe" dentro de la programación de Runway 7 durante la temporada de New York Fashion Week.',
    summary_en:
        'By Katherine Carroll presents her collection "Barranquilla: Alma del Caribe" within Runway 7 programming during the New York Fashion Week season.',
    content_es:
        'El 10 de febrero de 2027 a las 7:00 PM (hora de Nueva York), la diseñadora colombiana Katherine Carroll llevará la luz, el oficio artesanal y la elegancia contemporánea del Caribe colombiano a la programación de Runway 7 durante la temporada de New York Fashion Week, en 235 W 46th St, Nueva York.\n\nConcebida bajo la filosofía Made in Colombia, la colección "Barranquilla: Alma del Caribe" dialoga entre siluetas fluidas de resort couture, bordados florales de inspiración artesanal y vestidos de noche estructurados que honran la identidad cultural barranquillera con una mirada internacional.\n\nEsta participación consolida el posicionamiento de By Katherine Carroll como casa de moda de autor con proyección global, manteniendo intacto el trabajo a medida desde su atelier en Barranquilla.',
    content_en:
        'On February 10, 2027 at 7:00 PM (New York time), Colombian designer Katherine Carroll brings the light, artisanal craftsmanship, and contemporary elegance of the Colombian Caribbean to Runway 7 programming during the New York Fashion Week season at 235 W 46th St, New York.\n\nConceived under a Made in Colombia ethos, "Barranquilla: Alma del Caribe" bridges fluid resort couture silhouettes, intricate artisanal floral embroidery, and structured eveningwear honoring Barranquilla cultural heritage with an international sensibility.\n\nThis milestone strengthens By Katherine Carroll\'s international presence as an independent luxury couture house rooted in bespoke tailoring from Barranquilla.',
    cta_label_es: 'CONOCE EL EVENTO',
    cta_label_en: 'DISCOVER THE EVENT',
    collection_name: 'Barranquilla: Alma del Caribe',
    organizer_name: 'Runway 7',
    event_date: '2027-02-10',
    event_time_label: '7:00 PM · Hora de Nueva York (EST)',
    location_name: 'Runway 7 · Midtown Manhattan',
    location_address: '235 W 46th St, New York, NY 10036, USA',
    category: 'runway_events',
    event_status: 'upcoming',
    hero_image_path: 'local:runway7/save-the-date-courtyard',
    hero_image_alt_es:
        'Save the Date — By Katherine Carroll en Runway 7, 10 de febrero de 2027 a las 7:00 PM en Nueva York',
    hero_image_alt_en:
        'Save the Date — By Katherine Carroll at Runway 7, February 10, 2027 at 7:00 PM in New York',
    gallery: [
        {
            id: 'r7-sunset-sand',
            image_path: 'local:runway7/buy-tickets-sunset-sand',
            alt_es: 'Pieza promocional Buy Your NYFW Tickets — Vestido resort color arena con lazo bordado By Katherine Carroll',
            alt_en: 'Buy Your NYFW Tickets promotional piece — Sand resort gown with embroidered sash by Katherine Carroll',
            caption_es: 'Silueta resort en tono arena cálida · Colección Barranquilla: Alma del Caribe',
            caption_en: 'Warm sand resort silhouette · Barranquilla: Alma del Caribe Collection',
            aspect_ratio: 0.75,
            sort_order: 1,
        },
        {
            id: 'r7-atelier-lace',
            image_path: 'local:runway7/save-the-date-atelier-lace',
            alt_es: 'Save the Date — Vestido halter blanco con paneles de encaje floral negro By Katherine Carroll',
            alt_en: 'Save the Date — White halter gown with black floral lace panels by Katherine Carroll',
            caption_es: 'Contraste gráfico en marfil y encaje negro artesanal · 10 de febrero de 2027',
            caption_en: 'Graphic contrast in ivory and artisanal black lace · February 10, 2027',
            aspect_ratio: 0.5625,
            sort_order: 2,
        },
        {
            id: 'r7-watch-live-tropical',
            image_path: 'local:runway7/watch-nyfw-live-tropical',
            alt_es: 'Watch NYFW Live — Vestido floral caribeño con pedrería en escote By Katherine Carroll en Runway 7',
            alt_en: 'Watch NYFW Live — Vibrant Caribbean floral gown with beaded bodice by Katherine Carroll at Runway 7',
            caption_es: 'Energía cromática del Caribe colombiano · Runway 7 New York',
            caption_en: 'Chromatic energy of the Colombian Caribbean · Runway 7 New York',
            aspect_ratio: 0.75,
            sort_order: 3,
        },
        {
            id: 'r7-silver-gala',
            image_path: 'local:runway7/buy-tickets-silver-gala',
            alt_es: 'Buy Your NYFW Tickets — Vestido de gala en pedrería plata By Katherine Carroll',
            alt_en: 'Buy Your NYFW Tickets — Silver beaded evening gown by Katherine Carroll',
            caption_es: 'Alta costura de noche con destellos en pedrería · 235 W 46th St, New York',
            caption_en: 'Evening couture with shimmering beadwork · 235 W 46th St, New York',
            aspect_ratio: 0.75,
            sort_order: 4,
        },
    ],
    external_url: 'https://runway7fashion.com/katherine-carroll/',
    is_published: true,
    is_featured: true,
    display_order: 1,
    seo_title_es: 'Barranquilla llega a Nueva York · By Katherine Carroll en Runway 7',
    seo_title_en: 'Barranquilla Arrives in New York · By Katherine Carroll at Runway 7',
    seo_description_es:
        'Participación de By Katherine Carroll con la colección Barranquilla: Alma del Caribe en Runway 7 durante la temporada de New York Fashion Week, 10 de febrero de 2027.',
    seo_description_en:
        'By Katherine Carroll presents Barranquilla: Alma del Caribe at Runway 7 during New York Fashion Week season, February 10, 2027.',
};

export const SEED_EDITORIAL_POSTS: EditorialPost[] = [
    {
        id: 'seed-post-feliz-navidad-2026',
        slug: 'feliz-navidad-by-katherine-carroll-2026',
        title_es: 'Feliz Navidad desde el Caribe · Carta de Katherine Carroll',
        title_en: 'Merry Christmas from the Caribbean · A Holiday Note from Katherine Carroll',
        summary_es:
            'Gracias por ser parte de la familia By Katherine Carroll, por acompañar, inspirar y creer en el diseño hecho con el alma desde el Caribe.',
        summary_en:
            'Thank you for being part of the By Katherine Carroll family — for accompanying, inspiring, and believing in couture crafted with soul from the Caribbean.',
        content_es:
            'Gracias por ser parte de la familia By Katherine Carroll, por acompañar, inspirar y creer en el diseño hecho con el alma desde el Caribe.\n\nCada prenda que nace en nuestro atelier lleva consigo el tiempo, la dedicación artesanal y el privilegio de vestir momentos inolvidables. Cerramos este año con profunda gratitud hacia cada clienta, aliada y amiga de la casa que confía en nuestra visión Made in Colombia.\n\nQue esta Navidad esté llena de amor, salud, unión y nuevos sueños por cumplir.\n\nCon todo mi cariño,\nKatherine Carroll',
        content_en:
            'Thank you for being part of the By Katherine Carroll family — for accompanying, inspiring, and believing in design crafted with soul from the Caribbean.\n\nEvery garment created in our atelier carries artisanal devotion, timeless tailoring, and the privilege of dressing unforgettable moments. We close this year with deep gratitude for every client, partner, and friend of the Maison who believes in our Made in Colombia vision.\n\nMay this Christmas be filled with love, health, togetherness, and inspiring new dreams.\n\nWith all my love,\nKatherine Carroll',
        category: 'backstage_experiences',
        primary_language: 'both',
        published_date: '2026-12-24',
        cover_image_path: 'local:journal/navidad-2026',
        cover_image_alt_es:
            'Postal oficial de Feliz Navidad By Katherine Carroll con cayenas caribeñas sobre lino natural y firma de Katherine Carroll',
        cover_image_alt_en:
            'Official Merry Christmas greeting card by Katherine Carroll featuring Caribbean hibiscus on natural linen and designer signature',
        gallery: [],
        external_source_url: null,
        external_source_name: 'Atelier By Katherine Carroll',
        related_event_id: null,
        origin_type: 'manual',
        publication_status: 'published',
        is_featured: true,
        vip_portal_only: false,
        display_order: 0,
        seo_title_es: 'Feliz Navidad · Carta de Katherine Carroll | The Journal',
        seo_title_en: 'Merry Christmas · A Note from Katherine Carroll | The Journal',
        seo_description_es:
            'Mensaje oficial de Navidad de Katherine Carroll para toda la familia y clientas del Atelier desde el Caribe colombiano.',
        seo_description_en:
            'Official Christmas greeting from Katherine Carroll to the Maison family and bespoke couture clients from the Colombian Caribbean.',
    },
    {
        id: 'seed-post-runway7-confirmation',
        slug: 'by-katherine-carroll-en-runway-7-nueva-york-2027',
        title_es:
            'By Katherine Carroll confirma su pasarela en Runway 7 durante la temporada de New York Fashion Week',
        title_en:
            'By Katherine Carroll Confirms Runway 7 Showcase During New York Fashion Week Season',
        summary_es:
            'La casa barranquillera presentará "Barranquilla: Alma del Caribe" el 10 de febrero de 2027 a las 7:00 PM en Midtown Manhattan.',
        summary_en:
            'The Barranquilla fashion house will unveil "Barranquilla: Alma del Caribe" on February 10, 2027 at 7:00 PM in Midtown Manhattan.',
        content_es:
            'La moda de autor hecha en Colombia vuelve a proyectarse en el escenario internacional. By Katherine Carroll participará dentro de la programación de Runway 7 durante la temporada de New York Fashion Week el miércoles 10 de febrero de 2027 a las 7:00 PM (hora de Nueva York), en 235 W 46th St, New York, NY 10036.\n\nBajo el título "Barranquilla: Alma del Caribe", Katherine Carroll presenta una propuesta que celebra el orgullo caribeño, la feminidad atemporal y la confección artesanal de su atelier en Barranquilla.\n\nLos detalles oficiales de la programación y la ficha de la diseñadora pueden consultarse directamente en el portal de Runway 7.',
        content_en:
            'Independent Colombian couture takes the international stage once again. By Katherine Carroll will participate in Runway 7 programming during the New York Fashion Week season on Wednesday, February 10, 2027 at 7:00 PM (New York time), at 235 W 46th St, New York, NY 10036.\n\nTitled "Barranquilla: Alma del Caribe", Katherine Carroll\'s collection celebrates Caribbean heritage, timeless femininity, and artisanal tailoring crafted in her Barranquilla atelier.\n\nOfficial designer profile details are available directly on Runway 7\'s website.',
        category: 'runway_events',
        primary_language: 'both',
        published_date: '2026-12-05',
        cover_image_path: 'local:runway7/buy-tickets-sunset-sand',
        cover_image_alt_es: 'By Katherine Carroll — Participación en Runway 7 Nueva York',
        cover_image_alt_en: 'By Katherine Carroll — Runway 7 New York Showcase',
        gallery: [],
        external_source_url: 'https://runway7fashion.com/katherine-carroll/',
        external_source_name: 'Runway 7 Fashion',
        related_event_id: SEED_RUNWAY7_EVENT.id,
        origin_type: 'manual',
        publication_status: 'published',
        is_featured: false,
        display_order: 1,
        seo_title_es: 'By Katherine Carroll en Runway 7 Nueva York · Febrero 2027',
        seo_title_en: 'By Katherine Carroll at Runway 7 New York · February 2027',
        seo_description_es:
            'Conoce los detalles de la participación de By Katherine Carroll en Runway 7 durante la temporada de New York Fashion Week el 10 de febrero de 2027.',
        seo_description_en:
            'Discover details about By Katherine Carroll\'s Runway 7 showcase during New York Fashion Week season on February 10, 2027.',
    },
    {
        id: 'seed-post-barranquilla-alma-caribe',
        slug: 'barranquilla-alma-del-caribe-coleccion-made-in-colombia',
        title_es: 'Barranquilla: Alma del Caribe — La narrativa textil detrás de la colección',
        title_en: 'Barranquilla: Alma del Caribe — The Textile Narrative Behind the Collection',
        summary_es:
            'Linos luminosos, calados artesanales, encajes en contraste y fuerza cromática tropical definen la identidad Made in Colombia de esta entrega.',
        summary_en:
            'Luminous linens, artisanal eyelet embroidery, graphic lace contrast, and tropical vibrancy define the Made in Colombia identity of this collection.',
        content_es:
            'Cada pieza de "Barranquilla: Alma del Caribe" nace de una conversación íntima entre el trópico y la sastrería de autor. Desde conjuntos de líneas limpias en marfil con bordado botánico negro hasta vestidos de noche con trabajo minucioso de pedrería y estampados vibrantes, la colección traduce el carácter alegre y sofisticado de Barranquilla a un lenguaje global.\n\nFiel a su esencia de atelier, Katherine Carroll combina patronaje de precisión, selección textil cuidada y terminaciones a mano para ofrecer piezas que trascienden tendencias pasajeras.',
        content_en:
            'Every piece in "Barranquilla: Alma del Caribe" emerges from an intimate dialogue between the tropics and bespoke couture tailoring. From crisp ivory ensembles accented with black botanical embroidery to shimmering beaded evening gowns and vibrant prints, the collection translates Barranquilla\'s spirited sophistication into a global fashion language.\n\nTrue to her atelier heritage, Katherine Carroll pairs precision patternmaking, curated textiles, and hand-finished craftsmanship to create garments that transcend fleeting trends.',
        category: 'collections_launches',
        primary_language: 'both',
        published_date: '2026-12-04',
        cover_image_path: 'local:runway7/save-the-date-atelier-lace',
        cover_image_alt_es: 'Colección Barranquilla: Alma del Caribe por Katherine Carroll',
        cover_image_alt_en: 'Barranquilla: Alma del Caribe Collection by Katherine Carroll',
        gallery: [],
        external_source_url: null,
        external_source_name: '',
        related_event_id: SEED_RUNWAY7_EVENT.id,
        origin_type: 'manual',
        publication_status: 'published',
        is_featured: false,
        display_order: 2,
        seo_title_es: 'Barranquilla: Alma del Caribe · Colección By Katherine Carroll',
        seo_title_en: 'Barranquilla: Alma del Caribe · By Katherine Carroll Collection',
        seo_description_es:
            'Explora el concepto Made in Colombia y la inspiración caribeña de la colección Barranquilla: Alma del Caribe.',
        seo_description_en:
            'Explore the Made in Colombia vision and Caribbean inspiration behind Barranquilla: Alma del Caribe.',
    },
];

export const SEED_EDITORIAL_SOURCES: EditorialSource[] = [
    {
        id: 'seed-source-runway7-rss',
        name: 'Runway 7 Fashion — Noticias Oficiales (RSS)',
        source_url: 'https://runway7fashion.com/feed/',
        source_type: 'rss',
        keyword_filter: 'Katherine Carroll',
        is_active: true,
        last_checked_at: null,
        last_status: 'idle',
        last_error: null,
    },
];

export function cloneSeedEditorialEvents(): EditorialEvent[] {
    return [
        {
            ...SEED_RUNWAY7_EVENT,
            gallery: SEED_RUNWAY7_EVENT.gallery.map((item) => ({ ...item })),
        },
    ];
}

export function cloneSeedEditorialPosts(): EditorialPost[] {
    return SEED_EDITORIAL_POSTS.map((post) => ({
        ...post,
        gallery: post.gallery.map((item) => ({ ...item })),
    }));
}

export function cloneSeedEditorialSources(): EditorialSource[] {
    return SEED_EDITORIAL_SOURCES.map((source) => ({ ...source }));
}
