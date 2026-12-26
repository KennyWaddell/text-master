/* Text Master - Motor de operaciones puras (sin dependencias del DOM) */

const SIGN_OPTIONS = [
    { id: 'openQ',     glyph: '¿', label: 'Apertura de interrogación (¿)', fn: (t) => t.replace(/¿+/g, '') },
    { id: 'closeQ',    glyph: '?', label: 'Cierre de interrogación (?)',   fn: (t) => t.replace(/\?+/g, '') },
    { id: 'openE',     glyph: '¡', label: 'Apertura de exclamación (¡)',   fn: (t) => t.replace(/¡+/g, '') },
    { id: 'closeE',    glyph: '!', label: 'Cierre de exclamación (!)',     fn: (t) => t.replace(/!+/g, '') },
    { id: 'dots',      glyph: '.', label: 'Puntos (.)',                    fn: (t) => t.replace(/\.+/g, '') },
    { id: 'commas',    glyph: ',', label: 'Comas (,)',                     fn: (t) => t.replace(/,+/g, '') },
    { id: 'semicolon', glyph: ';', label: 'Punto y coma (;)',             fn: (t) => t.replace(/;+/g, '') },
    { id: 'colon',     glyph: ':', label: 'Dos puntos (:)',               fn: (t) => t.replace(/:+/g, '') },
];

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function removeAccents(text) {
    // Protegemos ñ/Ñ antes de descomponer: ñ = n + U+0303 en NFD,
    // y sin esto "quitar tildes" también convertiría ñ en n.
    return text
        .replace(/ñ/g, '\uE000')
        .replace(/Ñ/g, '\uE001')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\uE000/g, 'ñ')
        .replace(/\uE001/g, 'Ñ');
}

function removeEmojis(text) {
    // Cubre la mayoría de emojis/pictogramas comunes sin tocar letras/números.
    return text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]+/gu, '');
}

function removeUrls(text) {
    // Borra la URL pero conserva la puntuación final (ej. "ver https://x.com." -> "ver .").
    return text.replace(/(?:https?:\/\/|www\.)[^\s<>"']+/gi, (match) => {
        return match.match(/[.,;:!?¿¡)\]]+$/)?.[0] || '';
    });
}

function removeMarkdownSyntax(text) {
    return text
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/^\s{0,3}>\s?/gm, '')
        .replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
        .replace(/(\*\*|__)(.*?)\1/g, '$2')
        .replace(/~~(.*?)~~/g, '$1')
        .replace(/\*(?!\s)([^*]+?)(?<!\s)\*/g, '$1')
        .replace(/(?<!\w)_(?!\s)([^_]+?)(?<!\s)_(?!\w)/g, '$1')
        .replace(/`{1,3}([^`]*)`{1,3}/g, '$1');
}

const CLEAN_OPTIONS = [
    // Limpiezas estructurales primero: Markdown/HTML antes de URLs, y todo antes de signos/símbolos sueltos.
    { id: 'mdLinks', label: 'Enlaces Markdown', desc: '[texto](url) → texto', fn: (t) => t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') },
    { id: 'htmlTags', label: 'Etiquetas HTML', desc: 'Quita <tags>', fn: (t) => t.replace(/<[^>]+>/g, '') },
    { id: 'mdSyntax', label: 'Sintaxis Markdown', desc: '#, **, `, >, listas', fn: removeMarkdownSyntax },
    { id: 'urls', label: 'URLs / enlaces', desc: 'Quita http(s):// y www.', fn: removeUrls },
    ...SIGN_OPTIONS,
    { id: 'tildes', label: 'Tildes / acentos', desc: 'áéíóú → aeiou (respeta ñ)', fn: removeAccents },
    { id: 'enies', label: 'Ñ / ñ', desc: 'Convierte ñ en n', fn: (t) => t.replace(/ñ/g, 'n').replace(/Ñ/g, 'N') },
    { id: 'digits', label: 'Números (0-9)', desc: 'Elimina dígitos', fn: (t) => t.replace(/\d+/g, '') },
    { id: 'hyphens', label: 'Guiones (- _ – —)', desc: 'Guion, bajo y largos', fn: (t) => t.replace(/[-_–—]+/g, '') },
    { id: 'asterisks', label: 'Asteriscos (*)', desc: 'Quita *', fn: (t) => t.replace(/\*+/g, '') },
    { id: 'slashes', label: 'Barras (/ \\ |)', desc: 'Barras y barra vertical', fn: (t) => t.replace(/[\/\\|]+/g, '') },
    { id: 'brackets', label: 'Paréntesis y corchetes', desc: '() [] {} <>', fn: (t) => t.replace(/[()[\]{}<>]+/g, '') },
    { id: 'quotes', label: 'Comillas', desc: `' " ´ \` « »`, fn: (t) => t.replace(/['"`´«»“”‘’]+/g, '') },
    { id: 'symbols', label: 'Símbolos especiales', desc: '@#$%^&+=~ etc.', fn: (t) => t.replace(/[@#$%^&+=~]+/g, '') },
    { id: 'nonAlnum', label: 'Todo lo no alfanumérico', desc: 'Deja solo letras, números, espacios y saltos', fn: (t) => t.replace(/[^\p{L}\p{N}\s]/gu, '') },
    { id: 'emoji', label: 'Emojis / pictogramas', desc: 'Limpia símbolos emoji comunes', fn: removeEmojis },
    { id: 'invisible', label: 'Caracteres invisibles', desc: 'Zero-width, BOM, soft hyphen', fn: (t) => t.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g, '') },
    { id: 'nbsp', label: 'NBSP → espacio normal', desc: 'Espacios duros de webs/PDF', fn: (t) => t.replace(/\u00A0/g, ' ') },
    { id: 'tabs', label: 'Tabulaciones → espacios', desc: '\\t por espacio', fn: (t) => t.replace(/\t+/g, ' ') },
    { id: 'lineBreaks', label: 'Saltos de línea → espacio', desc: 'Une todo en una línea', fn: (t) => t.replace(/[\r\n]+/g, ' ').replace(/[ \t]{2,}/g, ' ').trim() },
    { id: 'extraSpaces', label: 'Espacios duplicados', desc: 'Deja un solo espacio', fn: (t) => t.replace(/[ \t]{2,}/g, ' ') },
    // Recortar cada línea antes de compactar líneas vacías y quitar duplicados.
    { id: 'trimLines', label: 'Recortar cada línea', desc: 'Quita espacios al inicio/fin de líneas', fn: (t) => t.split(/\r?\n/).map(l => l.trim()).join('\n') },
    { id: 'emptyLines', label: 'Líneas vacías extra', desc: 'Compacta saltos de línea', fn: (t) => t.replace(/(\r?\n){3,}/g, '\n\n') },
    { id: 'allEmptyLines', label: 'Todas las líneas vacías', desc: 'Borra cualquier línea en blanco', fn: (t) => t.split(/\r?\n/).filter(l => l.trim() !== '').join('\n') },
    { id: 'duplicateLines', label: 'Líneas duplicadas', desc: 'Conserva solo la primera aparición', fn: (t) => Array.from(new Set(t.split(/\r?\n/))).join('\n') },
];

const TRANSFORM_NAMES = {
    upper: 'MAYÚSCULAS',
    lower: 'minúsculas',
    title: 'Capitalizar',
    sentence: 'Tipo oración',
    invert: 'Invertir caso',
    alternate: 'AlTeRnAr',
    trim: 'Recortar bordes',
};

const REGEX_EXAMPLES = {
    spaces:     { pattern: ' {2,}',                          replace: ' ',    flags: ['g'] },
    html:       { pattern: '<[^>]+>',                        replace: '',     flags: ['g', 'i'] },
    urls:       { pattern: 'https?://\\S+',                  replace: '',     flags: ['g', 'i'] },
    emails:     { pattern: '([\\w.+-]+@[\\w-]+\\.[\\w.-]+)', replace: '[$1]', flags: ['g', 'i', 'u'] },
    emptyLines: { pattern: '^\\s*$\\n?',                     replace: '',     flags: ['g', 'm'] },
};

const BUILTIN_PRESETS = {
    plain: { name: 'Texto plano', ops: [{ kind: 'clean', ids: ['urls', 'mdLinks', 'mdSyntax', 'htmlTags', 'emoji', 'invisible', 'nbsp', 'extraSpaces', 'emptyLines', 'trimLines'] }] },
    markdown: { name: 'Limpiar Markdown', ops: [{ kind: 'clean', ids: ['mdLinks', 'mdSyntax', 'extraSpaces', 'emptyLines', 'trimLines'] }] },
    urlsSigns: { name: 'URLs + signos', ops: [{ kind: 'clean', ids: ['urls', 'openQ', 'closeQ', 'openE', 'closeE', 'dots', 'commas', 'semicolon', 'colon', 'extraSpaces', 'trimLines'] }] },
    subtitles: {
        name: 'Subtítulos/SRT',
        ops: [
            { kind: 'regex', pattern: '^\\d+\\s*$', replace: '', flags: 'gm' },
            { kind: 'regex', pattern: '\\d{2}:\\d{2}:\\d{2}[,.]\\d{3}\\s*-->\\s*\\d{2}:\\d{2}:\\d{2}[,.]\\d{3}.*$', replace: '', flags: 'gm' },
            { kind: 'clean', ids: ['htmlTags', 'extraSpaces', 'trimLines', 'emptyLines'] },
            { kind: 'transform', action: 'trim' },
        ],
    },
    codeClean: { name: 'Limpiar código copiado', ops: [{ kind: 'clean', ids: ['invisible', 'nbsp', 'tabs', 'trimLines', 'emptyLines'] }] },
    invisible: { name: 'Invisibles/espacios', ops: [{ kind: 'clean', ids: ['invisible', 'nbsp', 'tabs', 'extraSpaces', 'emptyLines', 'trimLines'] }] },
    whatsapp: {
        name: 'WhatsApp/Chat',
        ops: [
            { kind: 'regex', pattern: '^\\[?\\d{1,2}[\\/\\.-]\\d{1,2}[\\/\\.-]\\d{2,4}[,\\s]+\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*[ap]\\.?\\s*m\\.?)?\\]?\\s*-?\\s*', replace: '', flags: 'gmi' },
            { kind: 'clean', ids: ['invisible', 'extraSpaces', 'emptyLines', 'trimLines'] },
        ],
    },
};

function countWords(text) {
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
}

function transformValue(text, action) {
    let result = text;
    switch (action) {
        case 'upper':
            result = text.toUpperCase();
            break;
        case 'lower':
            result = text.toLowerCase();
            break;
        case 'title':
            // Capitaliza tras inicio o separadores, pero no tras apóstrofo (don't -> Don't)
            result = text.toLocaleLowerCase('es').replace(/(^|[^\p{L}\p{N}'’]+)([\p{L}])/gu, (m, sep, ch) => sep + ch.toLocaleUpperCase('es'));
            break;
        case 'sentence':
            result = text.toLocaleLowerCase('es').replace(/(^\s*|[.!?¡¿]\s+|\n\s*)([\p{L}])/gu, (m, sep, ch) => sep + ch.toLocaleUpperCase('es'));
            break;
        case 'invert':
            result = Array.from(text).map(ch => {
                const up = ch.toLocaleUpperCase('es');
                const low = ch.toLocaleLowerCase('es');
                if (ch === up && ch !== low) return low;
                if (ch === low && ch !== up) return up;
                return ch;
            }).join('');
            break;
        case 'alternate': {
            let upper = true;
            result = Array.from(text).map(ch => {
                const isLetter = ch.toLocaleLowerCase('es') !== ch.toLocaleUpperCase('es');
                if (!isLetter) return ch;
                const out = upper ? ch.toLocaleUpperCase('es') : ch.toLocaleLowerCase('es');
                upper = !upper;
                return out;
            }).join('');
            break;
        }
        case 'trim':
            result = text.trim();
            break;
    }
    return { text: result, count: result === text ? 0 : 1 };
}

function normalizeSpacesValue(text) {
    const result = text
        .replace(/\u00A0/g, ' ')
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return { text: result, count: result === text ? 0 : 1 };
}

function cleanValue(text, selectedIds) {
    const selectedSet = new Set(selectedIds);
    let result = text;
    const breakdown = [];
    for (const opt of CLEAN_OPTIONS) {
        if (selectedSet.has(opt.id)) {
            const before = result;
            result = opt.fn(result);
            const removed = before.length - result.length;
            if (removed !== 0) {
                breakdown.push({ id: opt.id, label: opt.glyph || opt.label, removed });
            }
        }
    }
    return { text: result, count: result === text ? 0 : 1, breakdown };
}

function replaceValue(text, op) {
    const { find, caseSensitive } = op;
    const replace = String(op.replace ?? '');
    if (typeof find !== 'string' || !find) return { text, count: 0 };
    const flags = caseSensitive ? 'g' : 'gi';
    const regex = new RegExp(escapeRegExp(find), flags);
    let count = 0;

    const newText = text.replace(regex, (match) => {
        count++;
        if (caseSensitive) return replace;

        const isAllUpper = match === match.toLocaleUpperCase('es') && match !== match.toLocaleLowerCase('es');
        const isAllLower = match === match.toLocaleLowerCase('es') && match !== match.toLocaleUpperCase('es');
        if (isAllUpper) return replace.toLocaleUpperCase('es');
        if (isAllLower) return replace.toLocaleLowerCase('es');

        const first = match.charAt(0);
        const rest = match.slice(1);
        const isCapitalized = first === first.toLocaleUpperCase('es') && rest === rest.toLocaleLowerCase('es');
        if (isCapitalized && replace) {
            return replace.charAt(0).toLocaleUpperCase('es') + replace.slice(1).toLocaleLowerCase('es');
        }
        return replace;
    });

    return { text: newText, count };
}

function customRemoveValue(text, op) {
    const targets = Array.isArray(op.targets)
        ? op.targets.filter(t => typeof t === 'string' && t.length > 0)
        : [];
    const { caseSensitive } = op;
    if (!targets.length) return { text, count: 0 };
    const regex = new RegExp(targets.map(escapeRegExp).join('|'), caseSensitive ? 'g' : 'gi');
    let count = 0;
    const result = text.replace(regex, () => { count++; return ''; });
    return { text: result, count };
}

function countRegexMatches(regex, text) {
    const MAX = 10000;
    if (!regex.global && !regex.sticky) return regex.test(text) ? 1 : 0;
    const re = new RegExp(regex.source, regex.flags);
    let count = 0;
    let match;
    while ((match = re.exec(text)) !== null) {
        count++;
        if (count >= MAX) break;
        // Evitar bucle infinito con patrones de longitud 0 (ej. \b*)
        if (match[0].length === 0) re.lastIndex++;
    }
    return count;
}

function regexReplacementValue(raw) {
    return raw.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
}

function regexValue(text, op) {
    if (typeof op.pattern !== 'string' || !op.pattern) {
        return { text, count: 0, error: 'Regex inválida: patrón vacío o no válido' };
    }
    const flags = typeof op.flags === 'string' ? op.flags : '';
    let regex;
    try {
        regex = new RegExp(op.pattern, flags);
    } catch (err) {
        return { text, count: 0, error: 'Regex inválida: ' + err.message };
    }
    const count = countRegexMatches(regex, text);
    if (!count) return { text, count: 0 };
    const result = text.replace(regex, regexReplacementValue(String(op.replace ?? '')));
    return { text: result, count };
}

const OPERATION_RUNNERS = {
    transform: (text, op) => transformValue(text, op.action),
    normalize: (text) => normalizeSpacesValue(text),
    clean: (text, op) => cleanValue(text, op.ids),
    replace: (text, op) => replaceValue(text, op),
    customRemove: (text, op) => customRemoveValue(text, op),
    regex: (text, op) => regexValue(text, op),
};

function isValidOperation(op) {
    if (!op || typeof op !== 'object' || Array.isArray(op)) return false;
    if (typeof op.kind !== 'string' || !Object.prototype.hasOwnProperty.call(OPERATION_RUNNERS, op.kind)) return false;
    switch (op.kind) {
        case 'transform':
            return typeof op.action === 'string' && Object.prototype.hasOwnProperty.call(TRANSFORM_NAMES, op.action);
        case 'normalize':
            return true;
        case 'clean':
            return Array.isArray(op.ids) && op.ids.every(id => typeof id === 'string');
        case 'replace':
            return typeof op.find === 'string' && op.find.length > 0;
        case 'customRemove':
            return Array.isArray(op.targets) && op.targets.every(t => typeof t === 'string');
        case 'regex':
            return typeof op.pattern === 'string' && op.pattern.length > 0 && (op.flags === undefined || typeof op.flags === 'string');
        default:
            return false;
    }
}

function describeOperation(op) {
    if (!isValidOperation(op)) return 'Operación';
    switch (op.kind) {
        case 'transform': return TRANSFORM_NAMES[op.action] || 'Transformar';
        case 'normalize': return 'Normalizar espacios';
        case 'clean': {
            const names = op.ids.map(id => {
                const found = CLEAN_OPTIONS.find(o => o.id === id);
                return found ? (found.glyph || found.label) : id;
            });
            return `Limpieza: ${names.length > 3 ? names.slice(0, 3).join(', ') + ` +${names.length - 3} más` : names.join(', ')}`;
        }
        case 'replace': return `Reemplazar "${op.find}" → "${String(op.replace ?? '')}"${op.caseSensitive ? ' (exacto)' : ''}`;
        case 'customRemove': return `Quitar ${op.targets.length} ${op.blockMode ? 'bloque(s)' : 'carácter(es)'}: ${op.targets.join('').slice(0, 40)}`;
        case 'regex': {
            const rep = String(op.replace ?? '');
            const flags = typeof op.flags === 'string' ? op.flags : '';
            return `Regex /${op.pattern.slice(0, 45)}${op.pattern.length > 45 ? '…' : ''}/${flags} → "${rep.slice(0, 25)}"`;
        }
        default: return 'Operación';
    }
}

function computeRemovalBreakdown(before, after, op, res) {
    const items = [];
    const totalRemoved = Math.max(0, before.length - after.length);
    if (res && Array.isArray(res.breakdown) && res.breakdown.length) {
        for (const b of res.breakdown) items.push({ label: b.label, removed: b.removed });
    } else if (op && op.kind === 'clean') {
        items.push({ label: 'Limpieza seleccionada', removed: totalRemoved });
    } else if (op && op.kind === 'replace') {
        items.push({ label: `Reemplazo "${op.find}"`, removed: before.length - after.length });
    } else if (op && op.kind === 'customRemove') {
        items.push({ label: 'Caracteres/bloques quitados', removed: before.length - after.length });
    } else if (op && op.kind === 'regex') {
        items.push({ label: `Regex (${res.count || 0} coincidencias)`, removed: before.length - after.length });
    } else if (op && op.kind === 'normalize') {
        items.push({ label: 'Espacios/saltos normalizados', removed: totalRemoved });
    } else if (op && op.kind === 'transform') {
        items.push({ label: `Transformación (${TRANSFORM_NAMES[op.action] || op.action})`, removed: 0 });
    } else {
        items.push({ label: describeOperation(op) || 'Cambio', removed: totalRemoved });
    }
    return { before, after, totalRemoved, totalAdded: Math.max(0, after.length - before.length), items, op };
}

function extractRecipeJson(raw) {
    let text = String(raw || '').trim();
    const marker = '--- Receta JSON ---';
    const idx = text.indexOf(marker);
    if (idx !== -1) text = text.slice(idx + marker.length).trim();
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try { JSON.parse(text); return text; } catch {}
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start !== -1 && end > start) return text.slice(start, end + 1);
    return text;
}

function diffTokens(before, after) {
    const a = before.match(/\S+|\s+/g) || [];
    const b = after.match(/\S+|\s+/g) || [];
    const n = a.length;
    const m = b.length;
    const MAX = 1000;
    if (n > MAX || m > MAX) return null;
    const dp = Array(n + 1).fill(0).map(() => Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
    }
    const out = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
        if (a[i] === b[j]) { out.push({ t: 'eq', v: a[i] }); i++; j++; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ t: 'del', v: a[i++] }); }
        else { out.push({ t: 'add', v: b[j++] }); }
    }
    while (i < n) out.push({ t: 'del', v: a[i++] });
    while (j < m) out.push({ t: 'add', v: b[j++] });
    return out;
}
