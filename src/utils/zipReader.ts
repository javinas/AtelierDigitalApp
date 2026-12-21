// ==============================================================================
// ATELIER DIGITAL — LECTOR ZIP PURO (ES / META EXPORT / ARCHIVOS PERSONALES)
// Archivo: src/utils/zipReader.ts
// ==============================================================================
// Desempaqueta archivos ZIP (p. ej. exportación oficial de Meta / Instagram o
// paquetes ZIP de fotografías personales) sin depender de herramientas externas
// no autorizadas. Soporta compresión STORED (0) y DEFLATE (8).
// ==============================================================================

export interface ExtractedZipEntry {
    path: string;
    compressedSize: number;
    uncompressedSize: number;
    compressionMethod: number;
    bytes: Uint8Array;
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;

function readUint16LE(buf: Uint8Array, offset: number): number {
    return buf[offset] | (buf[offset + 1] << 8);
}

function readUint32LE(buf: Uint8Array, offset: number): number {
    return (
        (buf[offset] |
            (buf[offset + 1] << 8) |
            (buf[offset + 2] << 16) |
            (buf[offset + 3] << 24)) >>>
        0
    );
}

function decodeZipFilename(bytes: Uint8Array, utf8Flag: boolean): string {
    if (typeof TextDecoder !== 'undefined') {
        try {
            return new TextDecoder(utf8Flag ? 'utf-8' : 'latin1').decode(bytes);
        } catch {
            // Fallback manual ASCII/UTF-8
        }
    }
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) {
        out += String.fromCharCode(bytes[i]);
    }
    return out;
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
    // 1. Web / Deno / Node 18+ estándar (DecompressionStream)
    const DecompCtor = (globalThis as any)?.DecompressionStream;
    if (typeof DecompCtor === 'function') {
        const stream = new DecompCtor('deflate-raw');
        const writer = stream.writable.getWriter();
        const chunk = new Uint8Array(compressed);
        await writer.write(chunk);
        await writer.close();

        const reader = stream.readable.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
                chunks.push(value);
                total += value.byteLength;
            }
        }
        const merged = new Uint8Array(total);
        let pos = 0;
        for (const c of chunks) {
            merged.set(c, pos);
            pos += c.byteLength;
        }
        return merged;
    }

    // 2. Fallback para pruebas unitarias en Node sin DecompressionStream global
    const proc = (globalThis as any)?.process;
    const zlibMod = proc?.getBuiltinModule?.('zlib');
    if (zlibMod && typeof zlibMod.inflateRawSync === 'function') {
        const inflated = zlibMod.inflateRawSync(compressed);
        return new Uint8Array(inflated);
    }

    // 3. Fallback fflate si está disponible en entorno bundler
    try {
        const fflate = await import('fflate');
        if (typeof fflate.inflateSync === 'function') {
            return fflate.inflateSync(compressed);
        }
    } catch {
        // Ignorar y reportar abajo
    }

    throw new Error(
        'Este entorno no soporta descompresión DEFLATE para ZIP. Usa un navegador moderno o carga los JSON/imágenes sueltos.'
    );
}

/**
 * Extrae las entradas válidas (archivos, excluyendo directorios) desde el buffer
 * binario de un archivo `.zip`.
 */
export async function extractEntriesFromZipBuffer(
    arrayBuffer: ArrayBuffer | Uint8Array
): Promise<ExtractedZipEntry[]> {
    const view =
        arrayBuffer instanceof Uint8Array
            ? arrayBuffer
            : new Uint8Array(arrayBuffer);

    if (view.byteLength < 22) {
        throw new Error('El archivo ZIP está vacío o truncado.');
    }

    // Buscar End of Central Directory (máximo 65KB desde el final)
    const minOffset = Math.max(0, view.byteLength - 65557);
    let eocdOffset = -1;
    for (let i = view.byteLength - 22; i >= minOffset; i -= 1) {
        if (readUint32LE(view, i) === EOCD_SIGNATURE) {
            eocdOffset = i;
            break;
        }
    }

    if (eocdOffset < 0) {
        throw new Error('El archivo seleccionado no es un ZIP válido (firma EOCD ausente).');
    }

    const totalEntries = readUint16LE(view, eocdOffset + 10);
    const centralDirSize = readUint32LE(view, eocdOffset + 12);
    const centralDirOffset = readUint32LE(view, eocdOffset + 16);

    if (centralDirOffset + centralDirSize > view.byteLength) {
        throw new Error('El directorio central del ZIP está dañado o incompleto.');
    }

    const results: ExtractedZipEntry[] = [];
    let cursor = centralDirOffset;

    for (let idx = 0; idx < totalEntries && cursor + 46 <= view.byteLength; idx += 1) {
        if (readUint32LE(view, cursor) !== CENTRAL_DIR_SIGNATURE) {
            break;
        }

        const flags = readUint16LE(view, cursor + 8);
        const compressionMethod = readUint16LE(view, cursor + 10);
        const compressedSize = readUint32LE(view, cursor + 20);
        const uncompressedSize = readUint32LE(view, cursor + 24);
        const fileNameLen = readUint16LE(view, cursor + 28);
        const extraLen = readUint16LE(view, cursor + 30);
        const commentLen = readUint16LE(view, cursor + 32);
        const localHeaderOffset = readUint32LE(view, cursor + 42);

        const nameBytes = view.subarray(cursor + 46, cursor + 46 + fileNameLen);
        const path = decodeZipFilename(nameBytes, (flags & 0x0800) !== 0).replace(/\\/g, '/');

        cursor += 46 + fileNameLen + extraLen + commentLen;

        // Saltar entradas de directorio
        if (!path || path.endsWith('/')) continue;

        if (localHeaderOffset + 30 > view.byteLength) continue;
        if (readUint32LE(view, localHeaderOffset) !== LOCAL_FILE_SIGNATURE) continue;

        const localNameLen = readUint16LE(view, localHeaderOffset + 26);
        const localExtraLen = readUint16LE(view, localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = Math.min(view.byteLength, dataStart + compressedSize);
        const rawSlice = view.subarray(dataStart, dataEnd);

        let fileBytes: Uint8Array;
        if (compressionMethod === 0) {
            fileBytes = new Uint8Array(rawSlice);
        } else if (compressionMethod === 8) {
            fileBytes = await inflateRawBytes(rawSlice);
        } else {
            // Métodos propietarios (p. ej. BZIP2/LZMA/cifrado): omitir sin romper el lote
            continue;
        }

        results.push({
            path,
            compressedSize,
            uncompressedSize,
            compressionMethod,
            bytes: fileBytes,
        });
    }

    return results;
}

export function decodeUtf8Bytes(bytes: Uint8Array): string {
    if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) {
        out += String.fromCharCode(bytes[i]);
    }
    return out;
}
