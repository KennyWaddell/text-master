/* Text Master - Interfaz, estado local, historial, presets, lotes y eventos */

const inputArea = document.getElementById('mainInput');
const statusBadge = document.getElementById('statusBadge');
const toastEl = document.getElementById('toast');
const replaceCountEl = document.getElementById('replaceCount');

const stats = {
    chars: document.getElementById('statChars'),
    charsNoSpaces: document.getElementById('statCharsNoSpaces'),
    words: document.getElementById('statWords'),
    lines: document.getElementById('statLines'),
};

const STORAGE_KEY = 'text-master-dark-v4';
let originalText = null;
let lastManualSnapshot = '';
let historyStack = [];
let redoStack = [];
let operationLog = [];
let redoOperations = [];
let loadedFileName = '';
let isProgrammaticChange = false;
let saveTimer = null;
let toastTimer = null;
let lastChangeReport = null;
let customPresets = [];
let favoriteRegexes = [];
let batchFiles = [];
let theme = 'dark';

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function showToast(message, tone = 'success') {
    toastEl.textContent = message;
    const toneClass = tone === 'error' ? 'toast--error' : tone === 'warn' ? 'toast--warn' : 'toast--success';
    toastEl.className = `toast ${toneClass}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('opacity-0'), 1800);
}

function setStatus(text) {
    statusBadge.textContent = text;
}

function updateStats() {
    const text = inputArea.value;
    stats.chars.textContent = text.length;
    stats.charsNoSpaces.textContent = text.replace(/\s/g, '').length;
    stats.words.textContent = countWords(text);
    stats.lines.textContent = text ? text.split(/\r\n|\r|\n/).length : 0;
}

function pushHistoryEntry(snapshot, op = null) {
    historyStack.push(snapshot);
    if (historyStack.length > 100) historyStack.shift();
    operationLog.push(op);
    if (operationLog.length > 100) operationLog.shift();
}

function flushPendingManualEdit() {
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }
    const current = inputArea.value;
    if (lastManualSnapshot !== current) {
        pushHistoryEntry(lastManualSnapshot, null);
        lastManualSnapshot = current;
        return true;
    }
    return false;
}

function setEditorValue(newValue, options = {}) {
    const { recordHistory = true, label = 'Cambio aplicado', silent = false, operation = null } = options;
    const current = inputArea.value;
    if (newValue === current) {
        if (!silent) showToast('No hubo cambios', 'warn');
        return false;
    }

    if (recordHistory) {
        flushPendingManualEdit();
        pushHistoryEntry(current, operation);
        redoStack = [];
        redoOperations = [];
    }

    isProgrammaticChange = true;
    inputArea.value = newValue;
    isProgrammaticChange = false;
    lastManualSnapshot = newValue;
    updateStats();
    persistState();
    updateUndoRedoButtons();
    renderOperationLog();
    updateRegexPreviewIfVisible();
    if (!silent) {
        setStatus('Modificado');
        showToast(label);
    }
    return true;
}

function pushManualHistorySnapshot() {
    if (!flushPendingManualEdit()) return;
    redoStack = [];
    redoOperations = [];
    updateUndoRedoButtons();
    renderOperationLog();
}

function updateUndoRedoButtons() {
    const undoBtn = document.getElementById('btnUndo');
    const redoBtn = document.getElementById('btnRedo');
    undoBtn.disabled = historyStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
    undoBtn.classList.toggle('is-disabled', undoBtn.disabled);
    redoBtn.classList.toggle('is-disabled', redoBtn.disabled);
}

function undo() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (lastManualSnapshot !== inputArea.value) pushManualHistorySnapshot();
    if (!historyStack.length) return;
    redoStack.push(inputArea.value);
    redoOperations.push(operationLog.pop() ?? null);
    const previous = historyStack.pop();
    isProgrammaticChange = true;
    inputArea.value = previous;
    isProgrammaticChange = false;
    lastManualSnapshot = previous;
    updateStats();
    persistState();
    updateUndoRedoButtons();
    renderOperationLog();
    updateRegexPreviewIfVisible();
    setStatus('Deshecho');
    showToast('Cambio deshecho');
}

function redo() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (lastManualSnapshot !== inputArea.value) pushManualHistorySnapshot();
    if (!redoStack.length) return;
    historyStack.push(inputArea.value);
    operationLog.push(redoOperations.pop() ?? null);
    const next = redoStack.pop();
    isProgrammaticChange = true;
    inputArea.value = next;
    isProgrammaticChange = false;
    lastManualSnapshot = next;
    updateStats();
    persistState();
    updateUndoRedoButtons();
    renderOperationLog();
    updateRegexPreviewIfVisible();
    setStatus('Rehecho');
    showToast('Cambio rehecho');
}

// --- Persistencia local ---
function persistState() {
    const payload = {
        text: inputArea.value,
        originalText,
        find: document.getElementById('findInput').value,
        replace: document.getElementById('replaceInput').value,
        caseSensitive: document.getElementById('replaceCaseSensitive').checked,
        cleanChecks: getCleanSelections(),
        customRemove: document.getElementById('customRemoveInput').value,
        customCaseSensitive: document.getElementById('customCaseSensitive').checked,
        customMatchBlock: document.getElementById('customMatchBlock').checked,
        regexPattern: document.getElementById('regexPattern').value,
        regexReplace: document.getElementById('regexReplace').value,
        regexFlags: getRegexFlags(),
        operationLog: operationLog.slice(-50),
        loadedFileName,
        theme,
        customPresets,
        favoriteRegexes,
    };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // Ignorar si el almacenamiento no está disponible
    }
}

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (typeof data.text === 'string') inputArea.value = data.text;
        if (typeof data.originalText === 'string') originalText = data.originalText;
        if (data.originalText === null) originalText = null;
        if (typeof data.find === 'string') document.getElementById('findInput').value = data.find;
        if (typeof data.replace === 'string') document.getElementById('replaceInput').value = data.replace;
        if (typeof data.caseSensitive === 'boolean') document.getElementById('replaceCaseSensitive').checked = data.caseSensitive;
        if (Array.isArray(data.cleanChecks)) {
            data.cleanChecks.forEach(id => {
                const cb = document.getElementById('clean-' + id);
                if (cb) cb.checked = true;
            });
        }
        if (typeof data.customRemove === 'string') document.getElementById('customRemoveInput').value = data.customRemove;
        if (typeof data.customCaseSensitive === 'boolean') document.getElementById('customCaseSensitive').checked = data.customCaseSensitive;
        if (typeof data.customMatchBlock === 'boolean') document.getElementById('customMatchBlock').checked = data.customMatchBlock;
        if (typeof data.regexPattern === 'string') document.getElementById('regexPattern').value = data.regexPattern;
        if (typeof data.regexReplace === 'string') document.getElementById('regexReplace').value = data.regexReplace;
        if (typeof data.regexFlags === 'string') {
            document.querySelectorAll('[data-flag]').forEach(cb => {
                cb.checked = data.regexFlags.includes(cb.dataset.flag);
            });
        }
        if (Array.isArray(data.operationLog)) {
            operationLog = data.operationLog.filter(isValidOperation);
        }
        if (typeof data.loadedFileName === 'string') {
            loadedFileName = data.loadedFileName;
            updateFileInfo();
        }
        if (data.theme === 'light' || data.theme === 'dark') theme = data.theme;
        if (Array.isArray(data.customPresets)) {
            customPresets = data.customPresets
                .filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.ops))
                .map(p => ({
                    id: p.id,
                    name: p.name.slice(0, 40),
                    ops: p.ops.filter(isValidOperation),
                }))
                .filter(p => p.ops.length > 0);
        }
        if (Array.isArray(data.favoriteRegexes)) {
            favoriteRegexes = data.favoriteRegexes
                .filter(f => f && typeof f.id === 'string' && typeof f.name === 'string' && typeof f.pattern === 'string')
                .map(f => ({
                    id: f.id,
                    name: f.name.slice(0, 40),
                    pattern: f.pattern,
                    replace: String(f.replace ?? ''),
                    flags: String(f.flags ?? 'igu'),
                }));
        }
    } catch {
        // Si hay datos corruptos, arrancar limpio
    }
}

function saveOriginalIfNeeded(force = false) {
    if (force || originalText === null) {
        originalText = inputArea.value;
        persistState();
    }
}

// --- Limpieza ---
function buildCleanOptions() {
    const signs = document.getElementById('signOptions');
    const container = document.getElementById('cleanOptions');
    const signNodes = SIGN_OPTIONS.map(opt => {
        const label = el('label', 'chip chip--sign');
        label.title = opt.label;
        const cb = el('input');
        cb.type = 'checkbox';
        cb.id = `clean-${opt.id}`;
        cb.setAttribute('data-clean-id', opt.id);
        cb.setAttribute('data-sign-id', opt.id);
        label.appendChild(cb);
        label.appendChild(el('span', '', opt.glyph));
        return label;
    });
    signs.replaceChildren(...signNodes);

    const cleanNodes = CLEAN_OPTIONS.filter(opt => !opt.glyph).map(opt => {
        const label = el('label', 'chip');
        label.title = opt.desc;
        const cb = el('input');
        cb.type = 'checkbox';
        cb.id = `clean-${opt.id}`;
        cb.setAttribute('data-clean-id', opt.id);
        const textWrap = el('span', 'chip-text');
        textWrap.appendChild(el('span', '', opt.label));
        textWrap.appendChild(el('span', 'chip-desc', opt.desc));
        label.appendChild(cb);
        label.appendChild(textWrap);
        return label;
    });
    container.replaceChildren(...cleanNodes);
}

function getCleanSelections() {
    return Array.from(document.querySelectorAll('[data-clean-id]:checked')).map(node => node.dataset.cleanId);
}

function setSigns(checked) {
    document.querySelectorAll('[data-sign-id]').forEach(cb => { cb.checked = checked; });
    persistState();
}

function handleApplyCleaning() {
    const selected = getCleanSelections();
    if (!selected.length) { showToast('Selecciona al menos una opción', 'warn'); return; }
    executeOperation({ kind: 'clean', ids: selected });
}

function selectAllClean(checked) {
    document.querySelectorAll('[data-clean-id]').forEach(cb => { cb.checked = checked; });
    persistState();
}

// --- Reemplazo ---
const REPLACE_EXAMPLES = {
    hyphens:    { find: '-', replace: ' ', caseSensitive: false },
    tabs:       { find: '\t', replace: ' ', caseSensitive: false },
    quotes:     { find: '“', replace: '"', caseSensitive: false },
    semicolons: { find: ';', replace: ',', caseSensitive: false },
};

function loadReplaceExample(key) {
    const ex = REPLACE_EXAMPLES[key];
    if (!ex) return;
    document.getElementById('findInput').value = ex.find;
    document.getElementById('replaceInput').value = ex.replace;
    document.getElementById('replaceCaseSensitive').checked = ex.caseSensitive;
    persistState();
    showToast('Ejemplo de reemplazo cargado');
}

function handleReplace() {
    const op = {
        kind: 'replace',
        find: document.getElementById('findInput').value,
        replace: document.getElementById('replaceInput').value,
        caseSensitive: document.getElementById('replaceCaseSensitive').checked,
    };
    if (!op.find) { showToast('Escribe qué quieres buscar', 'warn'); return; }
    const res = replaceValue(inputArea.value, op);
    replaceCountEl.textContent = `${res.count} cambio${res.count === 1 ? '' : 's'}`;
    executeOperation(op);
}

// --- Quitar solo X caracteres ---
function getCustomTargets() {
    const raw = document.getElementById('customRemoveInput').value;
    const blockMode = document.getElementById('customMatchBlock').checked;
    const caseSensitive = document.getElementById('customCaseSensitive').checked;
    if (!raw) return { targets: [], blockMode, caseSensitive };

    const targets = blockMode
        ? raw.split(',').filter(Boolean).sort((a, b) => b.length - a.length)
        : Array.from(new Set(Array.from(raw)));
    return { targets, blockMode, caseSensitive };
}

function updateCustomCount() {
    const { targets, blockMode } = getCustomTargets();
    const noun = blockMode ? 'bloque' : 'carácter';
    document.getElementById('customRemoveCount').textContent =
        `${targets.length} ${noun}${targets.length === 1 ? '' : 'es'} a borrar`;
}

function handleCustomRemove() {
    const { targets, caseSensitive, blockMode } = getCustomTargets();
    if (!targets.length) { showToast('Escribe qué quieres borrar', 'warn'); return; }
    executeOperation({ kind: 'customRemove', targets, caseSensitive, blockMode });
}

// --- Modo RegExp avanzado ---
function getRegexFlags() {
    return Array.from(document.querySelectorAll('[data-flag]:checked')).map(node => node.dataset.flag).join('');
}

function compileRegex() {
    const pattern = document.getElementById('regexPattern').value;
    if (!pattern) return { regex: null, error: null, empty: true };
    try {
        return { regex: new RegExp(pattern, getRegexFlags()), error: null, empty: false };
    } catch (err) {
        return { regex: null, error: err.message, empty: false };
    }
}

function updateRegexStatus() {
    const status = document.getElementById('regexStatus');
    const { regex, error, empty } = compileRegex();
    if (empty) {
        status.textContent = 'Patrón vacío';
        status.className = 'regex-status font-mono';
        return;
    }
    if (error) {
        status.textContent = 'Error: ' + error;
        status.className = 'regex-status regex-status--error font-mono';
        return;
    }
    const n = countRegexMatches(regex, inputArea.value);
    status.textContent = `Válida · ${n} coincidencia${n === 1 ? '' : 's'}`;
    status.className = 'regex-status regex-status--ok font-mono';
}

function handleApplyRegex(previewOnly = false) {
    const op = {
        kind: 'regex',
        pattern: document.getElementById('regexPattern').value,
        replace: document.getElementById('regexReplace').value,
        flags: getRegexFlags(),
    };
    if (!op.pattern) { showToast('Escribe un patrón regex', 'warn'); return; }
    const res = regexValue(inputArea.value, op);
    if (res.error) { showToast(res.error, 'error'); return; }
    if (!res.count) { showToast('Sin coincidencias', 'warn'); return; }
    if (previewOnly) {
        showToast(`${res.count} coincidencia${res.count === 1 ? '' : 's'} (sin aplicar)`);
        return;
    }
    executeOperation(op);
}

// --- Vista previa antes / después ---
function buildHighlightedNodes(text, regex) {
    const re = new RegExp(regex.source, regex.flags);
    const single = !re.global && !re.sticky;
    const nodes = [];
    let last = 0;
    let match;
    let guard = 0;
    while ((match = re.exec(text)) !== null && guard++ < 2000) {
        if (match.index > last) {
            nodes.push(document.createTextNode(text.slice(last, match.index)));
        }
        nodes.push(el('mark', 'regex-mark', match[0]));
        last = match.index + match[0].length;
        if (single) break;
        if (match[0].length === 0) re.lastIndex++;
    }
    if (last < text.length) {
        nodes.push(document.createTextNode(text.slice(last)));
    }
    return nodes;
}

function updateRegexPreviewIfVisible() {
    const panel = document.getElementById('regexPreview');
    if (panel.classList.contains('hidden')) return;
    renderRegexPreview();
}

function renderRegexPreview() {
    const panel = document.getElementById('regexPreview');
    const { regex, error, empty } = compileRegex();
    if (empty || error || !inputArea.value) {
        panel.classList.add('hidden');
        return;
    }
    const MAX = 20000;
    const raw = inputArea.value;
    const text = raw.length > MAX ? raw.slice(0, MAX) : raw;
    const truncated = raw.length > MAX ? ' · (primeros 20.000 caracteres)' : '';
    const replacement = regexReplacementValue(document.getElementById('regexReplace').value);
    const result = text.replace(regex, replacement);
    const count = countRegexMatches(regex, text);

    document.getElementById('previewBefore').replaceChildren(...buildHighlightedNodes(text, regex));
    document.getElementById('previewAfter').textContent = result || '(vacío)';
    document.getElementById('previewStats').textContent =
        `${count} coincidencia${count === 1 ? '' : 's'} · ${text.length} → ${result.length} caracteres${truncated}`;
    panel.classList.remove('hidden');
}

// --- Historial reproducible ---
function renderChangeReport(report) {
    lastChangeReport = report;
    const summary = document.getElementById('changeSummary');
    const box = document.getElementById('removalBreakdown');
    if (!report) {
        summary.textContent = 'Sin cambios aún';
        box.replaceChildren(el('span', 'muted-italic', 'Aquí verás qué se eliminó por categoría.'));
        return;
    }
    const delta = report.after.length - report.before.length;
    const sign = delta > 0 ? '+' : '';
    summary.textContent = `${report.before.length} → ${report.after.length} chars (${sign}${delta})`;
    if (!report.items.length) {
        box.replaceChildren(el('span', 'muted-italic', 'Sin eliminaciones registradas.'));
        return;
    }
    const pills = report.items.map(item => {
        const n = item.removed;
        const label = (n > 0) ? `${item.label}: -${n} chars` : (n < 0 ? `${item.label}: +${Math.abs(n)} chars` : `${item.label}: cambio`);
        return el('span', 'change-pill', label);
    });
    box.replaceChildren(...pills);
}

function executeOperation(op, { silent = false } = {}) {
    if (!isValidOperation(op)) return false;
    const runner = OPERATION_RUNNERS[op.kind];
    const before = inputArea.value;
    const res = runner(before, op);
    if (res.error) { if (!silent) showToast(res.error, 'error'); return false; }
    if (!res.count || res.text === before) { if (!silent) showToast('No hubo cambios', 'warn'); return false; }
    const report = computeRemovalBreakdown(before, res.text, op, res);
    const ok = setEditorValue(res.text, {
        operation: op,
        label: `${describeOperation(op)} (${res.count === 1 ? 'aplicado' : res.count + ' cambios'})`,
        silent,
    });
    if (ok) renderChangeReport(report);
    return ok;
}

function renderOperationLog() {
    const list = document.getElementById('operationLogList');
    const steps = operationLog.filter(Boolean);
    document.getElementById('historyCount').textContent = steps.length;
    document.getElementById('btnReplayCurrent').disabled = !steps.length;
    document.getElementById('btnReplayOriginal').disabled = !steps.length || originalText === null;
    document.getElementById('btnCopyRecipe').disabled = !steps.length;

    if (!steps.length) {
        list.replaceChildren(el('li', 'muted-italic', 'Todavía no has aplicado ninguna operación.'));
        return;
    }
    const items = steps.map((op, i) => {
        const li = el('li', 'op-log-item');
        li.appendChild(el('span', 'op-log-num', `${String(i + 1).padStart(2, '0')}.`));
        li.appendChild(el('span', 'op-log-desc', describeOperation(op)));
        return li;
    });
    list.replaceChildren(...items);
    list.scrollTop = list.scrollHeight;
}

function applyOperationSequence(ops) {
    let applied = 0;
    for (const op of ops) {
        if (!isValidOperation(op)) continue;
        const before = inputArea.value;
        const runner = OPERATION_RUNNERS[op.kind];
        const res = runner(before, op);
        if (res.error || !res.count || res.text === before) continue;
        pushHistoryEntry(before, op);
        isProgrammaticChange = true;
        inputArea.value = res.text;
        isProgrammaticChange = false;
        applied++;
    }
    return applied;
}

function replayOperations(useOriginal = false) {
    const ops = operationLog.filter(Boolean);
    if (!ops.length) { showToast('No hay operaciones para reproducir', 'warn'); return; }
    const fromOriginal = useOriginal && originalText !== null;
    const base = fromOriginal ? originalText : inputArea.value;
    if (!base) { showToast('No hay texto base', 'warn'); return; }
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }

    isProgrammaticChange = true;
    inputArea.value = base;
    isProgrammaticChange = false;
    lastManualSnapshot = base;
    updateStats();

    if (fromOriginal) {
        operationLog = [];
        redoOperations = [];
    }

    const applied = applyOperationSequence(ops);
    redoStack = [];
    redoOperations = [];
    lastManualSnapshot = inputArea.value;
    updateStats();
    persistState();
    updateUndoRedoButtons();
    renderOperationLog();
    updateRegexPreviewIfVisible();
    setStatus('Receta aplicada');
    showToast(`${applied} paso${applied === 1 ? '' : 's'} reproducido${applied === 1 ? '' : 's'}`);
    return applied;
}

async function copyRecipe() {
    const steps = operationLog.filter(Boolean);
    if (!steps.length) return;
    const text = steps.map((op, i) => `${i + 1}. ${describeOperation(op)}`).join('\n');
    const json = JSON.stringify(steps, null, 2);
    const full = text + '\n\n--- Receta JSON ---\n' + json;
    try {
        await navigator.clipboard.writeText(full);
        showToast('Receta copiada');
    } catch {
        const ta = el('textarea');
        ta.value = full;
        ta.setAttribute('readonly', '');
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch {}
        ta.remove();
        if (ok) showToast('Receta copiada');
        else showToast('No se pudo copiar la receta', 'error');
    }
}

function loadRegexExample(name) {
    const ex = REGEX_EXAMPLES[name];
    if (!ex) return;
    document.getElementById('regexPattern').value = ex.pattern;
    document.getElementById('regexReplace').value = ex.replace;
    document.querySelectorAll('[data-flag]').forEach(cb => {
        cb.checked = ex.flags.includes(cb.dataset.flag);
    });
    updateRegexStatus();
    updateRegexPreviewIfVisible();
    persistState();
    showToast('Ejemplo cargado');
}

// --- Tema, modal y atajos ---
function applyTheme(next) {
    theme = next === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
    document.getElementById('btnTheme').textContent = theme === 'light' ? '🌙 Oscuro' : '☀️ Claro';
    persistState();
}

function toggleTheme() {
    applyTheme(theme === 'light' ? 'dark' : 'light');
}

function openModal(title, contentNode) {
    document.getElementById('modalTitle').textContent = title;
    const body = document.getElementById('modalBody');
    if (typeof contentNode === 'string') {
        body.textContent = contentNode;
    } else {
        body.replaceChildren(contentNode);
    }
    document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
}

function openPromptModal({ title, label, placeholder = '', defaultValue = '', multiline = false, submitText = 'Guardar', onSubmit }) {
    const form = el('form', 'modal-form');
    const lbl = el('label', 'hint-text', label);
    lbl.htmlFor = 'modalPromptField';
    const field = multiline ? el('textarea', 'modal-textarea font-mono') : el('input', 'text-input text-input--emerald');
    field.id = 'modalPromptField';
    if (!multiline) field.type = 'text';
    field.placeholder = placeholder;
    field.value = defaultValue;

    const actions = el('div', 'modal-actions');
    const cancelBtn = el('button', 'btn btn-ghost btn-sm', 'Cancelar');
    cancelBtn.type = 'button';
    cancelBtn.id = 'modalCancelBtn';
    cancelBtn.addEventListener('click', closeModal);

    const submitBtn = el('button', 'btn-emerald btn-sm', submitText);
    submitBtn.type = 'submit';
    submitBtn.id = 'modalConfirmBtn';

    actions.appendChild(cancelBtn);
    actions.appendChild(submitBtn);
    form.appendChild(lbl);
    form.appendChild(field);
    form.appendChild(actions);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = field.value;
        if (!val.trim()) {
            showToast('Escribe un valor antes de continuar', 'warn');
            field.focus();
            return;
        }
        closeModal();
        onSubmit(val);
    });

    openModal(title, form);
    field.focus();
    if (!multiline && field.select) field.select();
}

function openConfirmModal({ title, message, confirmText = 'Confirmar', danger = false, onConfirm }) {
    const wrap = el('div', 'modal-form');
    wrap.appendChild(el('p', '', message));
    const actions = el('div', 'modal-actions');
    const cancelBtn = el('button', 'btn btn-ghost btn-sm', 'Cancelar');
    cancelBtn.type = 'button';
    cancelBtn.id = 'modalCancelBtn';
    cancelBtn.addEventListener('click', closeModal);

    const confirmBtn = el('button', danger ? 'btn-danger btn-sm' : 'btn-emerald btn-sm', confirmText);
    confirmBtn.type = 'button';
    confirmBtn.id = 'modalConfirmBtn';
    confirmBtn.addEventListener('click', () => {
        closeModal();
        onConfirm();
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    wrap.appendChild(actions);
    openModal(title, wrap);
    confirmBtn.focus();
}

function shortcutLine(parts) {
    const p = el('p');
    parts.forEach(part => {
        if (typeof part === 'string') p.appendChild(document.createTextNode(part));
        else p.appendChild(el('kbd', '', part.kbd));
    });
    return p;
}

function showShortcuts() {
    const grid = el('div', 'shortcuts-grid');
    const col1 = el('div', 'shortcuts-col');
    col1.appendChild(shortcutLine([{ kbd: 'Ctrl' }, ' + ', { kbd: 'Z' }, ' Deshacer (fuera del editor)']));
    col1.appendChild(shortcutLine([{ kbd: 'Ctrl' }, ' + ', { kbd: 'Y' }, ' / ', { kbd: 'Ctrl' }, '+', { kbd: 'Shift' }, '+', { kbd: 'Z' }, ' Rehacer']));
    col1.appendChild(shortcutLine([{ kbd: 'Ctrl' }, ' + ', { kbd: 'S' }, ' Descargar texto']));
    col1.appendChild(shortcutLine([{ kbd: 'Ctrl' }, ' + ', { kbd: 'O' }, ' Abrir archivo']));
    col1.appendChild(shortcutLine([{ kbd: 'Ctrl' }, ' + ', { kbd: '/' }, ' Mostrar atajos']));

    const col2 = el('div', 'shortcuts-col');
    col2.appendChild(shortcutLine([{ kbd: 'Ctrl' }, ' + ', { kbd: 'Enter' }, ' Aplicar limpieza seleccionada']));
    col2.appendChild(shortcutLine([{ kbd: 'Enter' }, ' en Buscar/Reemplazar/Regex: ejecutar acción']));
    col2.appendChild(shortcutLine([{ kbd: 'Esc' }, ' Cerrar ventana/modal']));
    col2.appendChild(shortcutLine([{ kbd: 'Ctrl' }, ' + ', { kbd: 'D' }, ' Alternar tema claro/oscuro']));
    col2.appendChild(el('p', 'hint-text', 'Nota: dentro del editor, Ctrl+Z usa el deshacer nativo del navegador.'));

    grid.appendChild(col1);
    grid.appendChild(col2);
    openModal('Atajos de teclado', grid);
}

// --- Diff general antes/después ---
function buildDiffElement(tokens) {
    if (!tokens) {
        return el('p', 'hint-text', 'El texto es muy grande para un diff detallado. Usa la vista previa de regex o compara manualmente.');
    }
    const pre = el('pre', 'diff-pre font-mono');
    const nodes = tokens.map(tok => {
        if (tok.t === 'add') return el('span', 'diff-add', tok.v);
        if (tok.t === 'del') return el('span', 'diff-del', tok.v);
        return document.createTextNode(tok.v);
    });
    pre.replaceChildren(...nodes);
    return pre;
}

function showDiffModal() {
    if (originalText === null) { showToast('No hay un original guardado todavía', 'warn'); return; }
    const before = originalText;
    const after = inputArea.value ?? '';
    if (before === after) { showToast('No hay diferencias con el original', 'warn'); return; }
    const tokens = diffTokens(before, after);
    const removed = Math.max(0, before.length - after.length);
    const added = Math.max(0, after.length - before.length);

    const wrap = el('div', 'diff-wrap');
    wrap.appendChild(el('p', 'hint-text font-mono', `Original: ${before.length} chars · Actual: ${after.length} chars · quitados: ${removed} · añadidos: ${added}`));
    const legend = el('div', 'diff-legend');
    legend.appendChild(el('span', 'diff-del', 'eliminado'));
    legend.appendChild(el('span', 'diff-add', 'añadido'));
    wrap.appendChild(legend);
    wrap.appendChild(buildDiffElement(tokens));
    openModal('Diff antes / después', wrap);
}

// --- Presets ---
function runPreset(key) {
    const preset = BUILTIN_PRESETS[key] || customPresets.find(p => p.id === key);
    if (!preset) return;
    if (!inputArea.value) { showToast('No hay texto para transformar', 'warn'); return; }
    saveOriginalIfNeeded();
    flushPendingManualEdit();
    const beforeAll = inputArea.value;
    const applied = applyOperationSequence(preset.ops || []);
    if (applied > 0) {
        redoStack = [];
        redoOperations = [];
    }
    lastManualSnapshot = inputArea.value;
    updateStats();
    persistState();
    updateUndoRedoButtons();
    renderOperationLog();
    updateRegexPreviewIfVisible();
    if (applied > 0) {
        renderChangeReport({
            before: beforeAll,
            after: inputArea.value,
            totalRemoved: Math.max(0, beforeAll.length - inputArea.value.length),
            totalAdded: Math.max(0, inputArea.value.length - beforeAll.length),
            items: [{ label: `Preset: ${preset.name}`, removed: beforeAll.length - inputArea.value.length }],
            op: { kind: 'preset' },
        });
    }
    setStatus(applied ? 'Preset aplicado' : 'Sin cambios');
    showToast(applied ? `${preset.name}: ${applied} paso${applied === 1 ? '' : 's'}` : 'El preset no produjo cambios', applied ? 'success' : 'warn');
}

function saveCurrentAsPreset() {
    const steps = operationLog.filter(Boolean);
    if (!steps.length) { showToast('No hay operaciones para guardar como preset', 'warn'); return; }
    openPromptModal({
        title: 'Guardar preset personalizado',
        label: 'Nombre del preset:',
        defaultValue: 'Mi preset',
        submitText: 'Guardar preset',
        onSubmit: (name) => {
            const preset = { id: 'custom_' + Date.now(), name: name.trim().slice(0, 40), ops: JSON.parse(JSON.stringify(steps)) };
            customPresets.push(preset);
            renderCustomPresets();
            persistState();
            showToast('Preset guardado');
        },
    });
}

function renderCustomPresets() {
    const wrap = document.getElementById('customPresets');
    const nodes = customPresets.map(p => {
        const pill = el('span', 'preset-pill');
        const runSpan = el('span', '', `⭐ ${p.name}`);
        runSpan.setAttribute('data-run-preset', p.id);
        const delBtn = el('button', 'pill-del', '×');
        delBtn.type = 'button';
        delBtn.title = 'Eliminar';
        delBtn.setAttribute('data-del-preset', p.id);
        pill.appendChild(runSpan);
        pill.appendChild(delBtn);
        return pill;
    });
    wrap.replaceChildren(...nodes);
}

// --- Favoritos de regex ---
function renderRegexFavorites() {
    const wrap = document.getElementById('regexFavorites');
    if (!favoriteRegexes.length) {
        wrap.replaceChildren(el('span', 'hint-text', 'Sin favoritos guardados.'));
        return;
    }
    const nodes = favoriteRegexes.map(fav => {
        const pill = el('span', 'preset-pill');
        const runSpan = el('span', '', `★ ${fav.name}`);
        runSpan.setAttribute('data-run-fav', fav.id);
        const delBtn = el('button', 'pill-del', '×');
        delBtn.type = 'button';
        delBtn.title = 'Eliminar';
        delBtn.setAttribute('data-del-fav', fav.id);
        pill.appendChild(runSpan);
        pill.appendChild(delBtn);
        return pill;
    });
    wrap.replaceChildren(...nodes);
}

function saveRegexFavorite() {
    const pattern = document.getElementById('regexPattern').value;
    if (!pattern) { showToast('Escribe un patrón regex primero', 'warn'); return; }
    openPromptModal({
        title: 'Guardar regex favorito',
        label: 'Nombre para este patrón:',
        defaultValue: pattern.slice(0, 30),
        submitText: 'Guardar favorito',
        onSubmit: (name) => {
            favoriteRegexes.push({
                id: 'fav_' + Date.now(),
                name: name.trim().slice(0, 40),
                pattern,
                replace: document.getElementById('regexReplace').value,
                flags: getRegexFlags(),
            });
            renderRegexFavorites();
            persistState();
            showToast('Regex favorito guardado');
        },
    });
}

function loadRegexFavorite(id) {
    const fav = favoriteRegexes.find(f => f.id === id);
    if (!fav) return;
    document.getElementById('regexPattern').value = fav.pattern;
    document.getElementById('regexReplace').value = fav.replace;
    document.querySelectorAll('[data-flag]').forEach(cb => { cb.checked = (fav.flags || '').includes(cb.dataset.flag); });
    updateRegexStatus();
    updateRegexPreviewIfVisible();
    persistState();
    showToast(`Favorito cargado: ${fav.name}`);
}

// --- Importar receta JSON ---
function applyImportedRecipe(raw) {
    if (!raw) return false;
    try {
        const parsed = JSON.parse(extractRecipeJson(raw));
        const ops = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.ops) ? parsed.ops : null);
        if (!ops) throw new Error('Formato inválido');
        const valid = ops.filter(isValidOperation);
        if (!valid.length) throw new Error('No se encontraron operaciones válidas');
        if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
        operationLog = valid.slice(-100);
        redoOperations = [];
        historyStack = [];
        redoStack = [];
        lastManualSnapshot = inputArea.value;
        updateUndoRedoButtons();
        renderOperationLog();
        persistState();
        showToast(`Receta importada: ${valid.length} pasos. Pulsa "Reproducir" para aplicarla.`);
        return true;
    } catch (err) {
        showToast('No se pudo importar la receta: ' + err.message, 'error');
        return false;
    }
}

function importRecipe() {
    openPromptModal({
        title: 'Importar receta JSON',
        label: 'Pega aquí la receta JSON (o el texto copiado con "Copiar receta"):',
        placeholder: '[{"kind":"transform","action":"upper"}]',
        multiline: true,
        submitText: 'Importar receta',
        onSubmit: applyImportedRecipe,
    });
}

// --- Modo por lotes ---
function renderBatchList() {
    const list = document.getElementById('batchList');
    document.getElementById('batchCount').textContent = batchFiles.length;
    if (!batchFiles.length) {
        list.replaceChildren(el('p', 'hint-text muted-italic', 'No hay archivos en el lote.'));
        return;
    }
    const rows = batchFiles.map((f, idx) => {
        const row = el('div', 'batch-item');
        const meta = el('div', 'batch-meta');
        meta.appendChild(el('div', 'batch-name', f.name));
        const status = f.status === 'done'
            ? `✅ ${f.appliedSteps || 0} paso${f.appliedSteps === 1 ? '' : 's'} · Δ${f.removed} chars`
            : f.status === 'error' ? '❌ error' : '⏳ pendiente';
        meta.appendChild(el('div', 'batch-sub', `${f.content.length} chars · ${status}`));

        const actions = el('div', 'batch-actions');
        const loadBtn = el('button', 'btn btn-ghost btn-xxs', 'Cargar');
        loadBtn.type = 'button';
        loadBtn.setAttribute('data-batch-load', String(idx));
        const remBtn = el('button', 'btn btn-ghost btn-xxs', 'Quitar');
        remBtn.type = 'button';
        remBtn.setAttribute('data-batch-remove', String(idx));
        actions.appendChild(loadBtn);
        actions.appendChild(remBtn);

        row.appendChild(meta);
        row.appendChild(actions);
        return row;
    });
    list.replaceChildren(...rows);
}

async function addBatchFiles(fileList) {
    const files = Array.from(fileList || []);
    for (const file of files) {
        if (batchFiles.length >= 100) { showToast('Máximo 100 archivos por lote', 'warn'); break; }
        if (file.size > 2 * 1024 * 1024) { showToast(`${file.name}: demasiado grande (máx 2MB)`, 'warn'); continue; }
        try {
            const content = await file.text();
            batchFiles.push({ name: file.name, content, result: null, status: 'pending', removed: 0 });
        } catch {
            showToast(`${file.name}: no se pudo leer`, 'error');
        }
    }
    renderBatchList();
    document.getElementById('batchStatus').textContent = `${batchFiles.length} archivo(s) en lote.`;
}

function getRecipeForBatch() {
    const ops = operationLog.filter(Boolean);
    if (ops.length) return ops;
    const selected = getCleanSelections();
    if (selected.length) return [{ kind: 'clean', ids: selected }];
    return [];
}

function runBatch() {
    if (!batchFiles.length) { showToast('Añade al menos un archivo al lote', 'warn'); return; }
    const ops = getRecipeForBatch();
    if (!ops.length) { showToast('No hay receta ni limpieza seleccionada para aplicar', 'warn'); return; }
    let processed = 0;
    for (const f of batchFiles) {
        let text = f.content;
        let changedChars = 0;
        let appliedSteps = 0;
        for (const op of ops) {
            if (!isValidOperation(op)) continue;
            const runner = OPERATION_RUNNERS[op.kind];
            const res = runner(text, op);
            if (res.error || !res.count || res.text === text) continue;
            changedChars += Math.abs(text.length - res.text.length);
            text = res.text;
            appliedSteps++;
        }
        f.result = text;
        f.removed = changedChars;
        f.appliedSteps = appliedSteps;
        f.status = 'done';
        processed++;
    }
    renderBatchList();
    document.getElementById('batchStatus').textContent = `Lote procesado: ${processed} archivo(s), receta de ${ops.length} paso(s).`;
    showToast(`Lote procesado (${processed} archivos)`);
}

function batchOutName(name) {
    const dot = name.lastIndexOf('.');
    const hasExt = dot > 0 && dot < name.length - 1;
    const base = (hasExt ? name.slice(0, dot) : name).replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ ]/g, '_');
    const ext = hasExt ? name.slice(dot).toLowerCase() : '.txt';
    return `${base}_limpio${ext}`;
}

function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function uniqueBatchOutName(name, used) {
    const candidate = batchOutName(name);
    if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
    }
    const dot = candidate.lastIndexOf('.');
    const base = dot > 0 ? candidate.slice(0, dot) : candidate;
    const ext = dot > 0 ? candidate.slice(dot) : '';
    let n = 2;
    while (used.has(`${base}_${n}${ext}`)) n++;
    const unique = `${base}_${n}${ext}`;
    used.add(unique);
    return unique;
}

async function downloadBatch() {
    const done = batchFiles.filter(f => f.status === 'done' && typeof f.result === 'string');
    if (!done.length) { showToast('Primero procesa el lote', 'warn'); return; }
    const usedNames = new Set();
    const entries = done.map(f => ({ name: uniqueBatchOutName(f.name, usedNames), content: f.result }));
    if (entries.length > 1) {
        try {
            const zip = makeZipStore(entries);
            downloadBlob(zip, `text-master-lote-${Date.now()}.zip`);
            showToast(`ZIP descargado (${entries.length} archivos)`);
            return;
        } catch {
            showToast('No se pudo crear el ZIP; descargando archivos sueltos', 'warn');
        }
    }
    entries.forEach((f, i) => setTimeout(() => downloadBlob(new Blob([f.content], { type: 'text/plain;charset=utf-8' }), f.name), i * 150));
    showToast(`Descargados ${entries.length} archivo(s)`);
}

// --- Acciones ---
async function copyToClipboard() {
    const text = inputArea.value;
    if (!text) {
        showToast('No hay texto para copiar', 'warn');
        return;
    }
    try {
        await navigator.clipboard.writeText(text);
        showToast('Copiado al portapapeles');
    } catch {
        let ok = false;
        try {
            inputArea.select();
            ok = document.execCommand('copy');
            window.getSelection()?.removeAllRanges();
        } catch {}
        if (ok) showToast('Copiado al portapapeles');
        else showToast('No se pudo copiar al portapapeles', 'error');
    }
}

function updateDownloadLabel() {
    const labelEl = document.getElementById('btnDownloadLabel');
    const selectEl = document.getElementById('downloadFormat');
    if (!labelEl) return;
    if (loadedFileName) {
        const dot = loadedFileName.lastIndexOf('.');
        const ext = (dot > 0 && dot < loadedFileName.length - 1) ? loadedFileName.slice(dot).toLowerCase() : '.txt';
        labelEl.textContent = `Descargar ${ext}`;
        if (selectEl) {
            selectEl.disabled = true;
            if (ext === '.txt' || ext === '.md') selectEl.value = ext;
        }
    } else {
        const ext = (selectEl && selectEl.value) ? selectEl.value : '.txt';
        labelEl.textContent = `Descargar ${ext}`;
        if (selectEl) selectEl.disabled = false;
    }
}

function updateFileInfo() {
    document.getElementById('fileInfo').textContent = loadedFileName ? `Archivo: ${loadedFileName}` : '';
    updateDownloadLabel();
}

async function loadFile(file) {
    if (!file) return;
    const MAX_BYTES = 2 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
        showToast('Archivo demasiado grande (máx. 2 MB)', 'warn');
        return;
    }
    try {
        const content = await file.text();
        if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
        loadedFileName = file.name;
        updateFileInfo();
        originalText = content;
        lastManualSnapshot = content;
        historyStack = [];
        redoStack = [];
        operationLog = [];
        redoOperations = [];
        isProgrammaticChange = true;
        inputArea.value = content;
        isProgrammaticChange = false;
        updateStats();
        persistState();
        updateUndoRedoButtons();
        renderOperationLog();
        renderChangeReport(null);
        updateRegexPreviewIfVisible();
        setStatus('Archivo cargado');
        showToast(`Cargado: ${file.name}`);
    } catch {
        showToast('No se pudo leer el archivo', 'error');
    }
}

function downloadText() {
    const text = inputArea.value;
    if (!text) {
        showToast('No hay texto para descargar', 'warn');
        return;
    }
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const formatEl = document.getElementById('downloadFormat');
    const ext = (formatEl && formatEl.value) ? formatEl.value : '.txt';
    const name = loadedFileName ? batchOutName(loadedFileName) : `texto-limpio-${stamp}${ext}`;
    downloadBlob(blob, name);
    showToast(`Descargado: ${name}`);
}

function restoreOriginal() {
    if (originalText === null) {
        showToast('No hay un original guardado todavía', 'warn');
        return;
    }
    setEditorValue(originalText, { label: 'Texto original restaurado' });
}

function clearAll() {
    const hasContent = inputArea.value ||
        document.getElementById('findInput').value ||
        document.getElementById('replaceInput').value ||
        document.getElementById('customRemoveInput').value ||
        document.getElementById('regexPattern').value ||
        document.getElementById('regexReplace').value ||
        operationLog.length ||
        loadedFileName;
    if (!hasContent) {
        showToast('Ya está todo limpio', 'warn');
        return;
    }
    if (inputArea.value || operationLog.length) {
        openConfirmModal({
            title: 'Limpiar todo',
            message: '¿Seguro que quieres limpiar todo el texto, las opciones y el historial?',
            confirmText: 'Sí, limpiar todo',
            danger: true,
            onConfirm: performClearAll,
        });
        return;
    }
    performClearAll();
}

function performClearAll() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (inputArea.value) {
        pushHistoryEntry(inputArea.value, null);
    }
    redoStack = [];
    redoOperations = [];
    isProgrammaticChange = true;
    inputArea.value = '';
    isProgrammaticChange = false;
    originalText = null;
    lastManualSnapshot = '';
    loadedFileName = '';
    updateFileInfo();
    document.getElementById('regexPreview').classList.add('hidden');
    document.getElementById('findInput').value = '';
    document.getElementById('replaceInput').value = '';
    document.getElementById('replaceCaseSensitive').checked = false;
    document.getElementById('customRemoveInput').value = '';
    document.getElementById('customCaseSensitive').checked = false;
    document.getElementById('customMatchBlock').checked = false;
    document.getElementById('regexPattern').value = '';
    document.getElementById('regexReplace').value = '';
    document.getElementById('regexStatus').textContent = 'Patrón vacío';
    document.getElementById('regexStatus').className = 'regex-status font-mono';
    replaceCountEl.textContent = '0 cambios';
    selectAllClean(false);
    updateCustomCount();
    renderOperationLog();
    renderChangeReport(null);
    updateStats();
    persistState();
    updateUndoRedoButtons();
    setStatus('Limpio');
    showToast('Todo limpio');
}

// --- Eventos ---
function bindEvents() {
    inputArea.addEventListener('input', () => {
        if (isProgrammaticChange) return;
        if (!originalText && lastManualSnapshot !== inputArea.value) {
            originalText = lastManualSnapshot;
        }
        setStatus('Editando');
        updateStats();

        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
            pushManualHistorySnapshot();
            persistState();
        }, 400);
    });

    document.addEventListener('keydown', (e) => {
        const mod = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        if (key === 'escape') { closeModal(); return; }
        // Evitar ejecutar atajos globales sobre el editor oculto cuando hay un modal abierto.
        if (!document.getElementById('modalBackdrop').classList.contains('hidden')) return;
        if (mod && key === 'z' && !e.shiftKey) {
            if (document.activeElement === inputArea) return;
            e.preventDefault();
            undo();
        }
        if (mod && (key === 'y' || (e.shiftKey && key === 'z'))) {
            if (document.activeElement === inputArea) return;
            e.preventDefault();
            redo();
        }
        if (mod && key === 's') { e.preventDefault(); downloadText(); }
        if (mod && key === 'o') { e.preventDefault(); document.getElementById('fileInput').click(); }
        if (mod && key === '/') { e.preventDefault(); showShortcuts(); }
        if (mod && key === 'd') { e.preventDefault(); toggleTheme(); }
        if (mod && key === 'enter') { e.preventDefault(); saveOriginalIfNeeded(); handleApplyCleaning(); }
    });

    document.querySelectorAll('.transform-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            saveOriginalIfNeeded();
            executeOperation({ kind: 'transform', action: btn.dataset.action });
        });
    });

    document.getElementById('btnApplyClean').addEventListener('click', () => {
        saveOriginalIfNeeded();
        handleApplyCleaning();
    });
    document.getElementById('btnSelectAllClean').addEventListener('click', () => selectAllClean(true));
    document.getElementById('btnClearClean').addEventListener('click', () => selectAllClean(false));
    document.getElementById('btnAllSigns').addEventListener('click', () => setSigns(true));
    document.getElementById('btnNoSigns').addEventListener('click', () => setSigns(false));

    document.getElementById('btnReplace').addEventListener('click', () => {
        saveOriginalIfNeeded();
        handleReplace();
    });
    document.getElementById('findInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveOriginalIfNeeded(); handleReplace(); }
    });
    document.getElementById('replaceInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveOriginalIfNeeded(); handleReplace(); }
    });

    document.getElementById('btnCustomRemove').addEventListener('click', () => {
        saveOriginalIfNeeded();
        handleCustomRemove();
    });
    document.getElementById('customRemoveInput').addEventListener('input', () => {
        updateCustomCount();
        persistState();
    });
    document.getElementById('customRemoveInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveOriginalIfNeeded(); handleCustomRemove(); }
    });
    document.querySelectorAll('[data-insert]').forEach(btn => {
        btn.addEventListener('click', () => {
            const input = document.getElementById('customRemoveInput');
            input.value += btn.dataset.insert;
            updateCustomCount();
            persistState();
            input.focus();
        });
    });

    document.getElementById('btnRegexApply').addEventListener('click', () => {
        saveOriginalIfNeeded();
        handleApplyRegex(false);
    });
    document.getElementById('btnRegexPreview').addEventListener('click', () => {
        renderRegexPreview();
        if (!document.getElementById('regexPreview').classList.contains('hidden')) {
            showToast('Vista previa actualizada');
        } else {
            showToast('Escribe un patrón válido para ver la vista previa', 'warn');
        }
    });
    document.querySelectorAll('[data-regex-example]').forEach(btn => {
        btn.addEventListener('click', () => loadRegexExample(btn.dataset.regexExample));
    });
    document.getElementById('regexPattern').addEventListener('input', () => {
        updateRegexStatus();
        updateRegexPreviewIfVisible();
        persistState();
    });
    document.getElementById('regexPattern').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveOriginalIfNeeded(); handleApplyRegex(false); }
    });
    document.getElementById('regexReplace').addEventListener('input', () => {
        updateRegexPreviewIfVisible();
        persistState();
    });
    document.getElementById('regexReplace').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveOriginalIfNeeded(); handleApplyRegex(false); }
    });

    document.getElementById('btnReplayCurrent').addEventListener('click', () => replayOperations(false));
    document.getElementById('btnReplayOriginal').addEventListener('click', () => replayOperations(true));
    document.getElementById('btnCopyRecipe').addEventListener('click', copyRecipe);
    document.getElementById('btnImportRecipe').addEventListener('click', importRecipe);
    document.getElementById('btnClearHistory').addEventListener('click', () => {
        operationLog = [];
        redoOperations = [];
        renderOperationLog();
        persistState();
        showToast('Historial borrado');
    });

    document.getElementById('btnTheme').addEventListener('click', toggleTheme);
    document.getElementById('btnShortcuts').addEventListener('click', showShortcuts);
    document.getElementById('modalClose').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
        if (e.target.id === 'modalBackdrop') closeModal();
    });

    document.getElementById('btnShowDiff').addEventListener('click', showDiffModal);
    document.getElementById('btnClearChanges').addEventListener('click', () => {
        renderChangeReport(null);
        showToast('Contador reiniciado');
    });

    document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.addEventListener('click', () => runPreset(btn.dataset.preset));
    });
    document.getElementById('btnSavePreset').addEventListener('click', saveCurrentAsPreset);
    document.getElementById('customPresets').addEventListener('click', (e) => {
        const run = e.target.closest('[data-run-preset]');
        const del = e.target.closest('[data-del-preset]');
        if (del) {
            customPresets = customPresets.filter(p => p.id !== del.dataset.delPreset);
            renderCustomPresets();
            persistState();
            showToast('Preset eliminado');
            return;
        }
        if (run) runPreset(run.dataset.runPreset);
    });

    document.getElementById('btnSaveRegexFav').addEventListener('click', saveRegexFavorite);
    document.getElementById('regexFavorites').addEventListener('click', (e) => {
        const run = e.target.closest('[data-run-fav]');
        const del = e.target.closest('[data-del-fav]');
        if (del) {
            favoriteRegexes = favoriteRegexes.filter(f => f.id !== del.dataset.delFav);
            renderRegexFavorites();
            persistState();
            showToast('Favorito eliminado');
            return;
        }
        if (run) loadRegexFavorite(run.dataset.runFav);
    });

    document.getElementById('btnBatchAdd').addEventListener('click', () => document.getElementById('batchFileInput').click());
    document.getElementById('batchFileInput').addEventListener('change', async (e) => {
        await addBatchFiles(e.target.files);
        e.target.value = '';
    });
    document.getElementById('btnBatchRun').addEventListener('click', runBatch);
    document.getElementById('btnBatchDownload').addEventListener('click', downloadBatch);
    document.getElementById('btnBatchClear').addEventListener('click', () => {
        batchFiles = [];
        renderBatchList();
        document.getElementById('batchStatus').textContent = 'Lote vacío.';
    });
    document.getElementById('batchList').addEventListener('click', (e) => {
        const loadBtn = e.target.closest('[data-batch-load]');
        const remBtn = e.target.closest('[data-batch-remove]');
        if (loadBtn) {
            const f = batchFiles[Number(loadBtn.dataset.batchLoad)];
            if (f) {
                if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
                inputArea.value = f.result ?? f.content;
                originalText = f.content;
                loadedFileName = f.name;
                lastManualSnapshot = inputArea.value;
                historyStack = [];
                redoStack = [];
                operationLog = [];
                redoOperations = [];
                renderOperationLog();
                updateUndoRedoButtons();
                renderChangeReport(null);
                updateRegexPreviewIfVisible();
                updateFileInfo();
                updateStats();
                persistState();
                setStatus('Cargado del lote');
                showToast(`Cargado del lote: ${f.name}`);
            }
        }
        if (remBtn) {
            batchFiles.splice(Number(remBtn.dataset.batchRemove), 1);
            renderBatchList();
            document.getElementById('batchStatus').textContent = batchFiles.length
                ? `${batchFiles.length} archivo(s) en lote.`
                : 'Lote vacío.';
        }
    });

    const fileInput = document.getElementById('fileInput');
    const dropzone = document.getElementById('dropzone');
    const dropOverlay = document.getElementById('dropOverlay');
    document.getElementById('btnOpenFile').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
        loadFile(fileInput.files[0]);
        fileInput.value = '';
    });
    ['dragenter', 'dragover'].forEach(evt => {
        dropzone.addEventListener(evt, (e) => {
            e.preventDefault();
            dropOverlay.classList.remove('hidden');
        });
    });
    ['dragleave', 'drop'].forEach(evt => {
        dropzone.addEventListener(evt, (e) => {
            e.preventDefault();
            if (evt === 'dragleave' && dropzone.contains(e.relatedTarget)) return;
            dropOverlay.classList.add('hidden');
        });
    });
    dropzone.addEventListener('drop', (e) => {
        const file = e.dataTransfer?.files?.[0];
        if (file) loadFile(file);
    });

    document.getElementById('btnCopy').addEventListener('click', copyToClipboard);
    document.getElementById('btnDownload').addEventListener('click', downloadText);
    document.getElementById('downloadFormat').addEventListener('change', updateDownloadLabel);
    document.getElementById('btnRestore').addEventListener('click', restoreOriginal);
    document.getElementById('btnClear').addEventListener('click', clearAll);
    document.getElementById('btnQuickClear').addEventListener('click', () => {
        if (!inputArea.value) { showToast('No hay texto para limpiar', 'warn'); return; }
        setEditorValue('', { label: 'Texto limpiado' });
    });
    document.querySelectorAll('[data-replace-example]').forEach(btn => {
        btn.addEventListener('click', () => loadReplaceExample(btn.dataset.replaceExample));
    });
    document.getElementById('btnUndo').addEventListener('click', undo);
    document.getElementById('btnRedo').addEventListener('click', redo);

    document.addEventListener('change', (e) => {
        if (e.target.matches('[data-clean-id], #replaceCaseSensitive, #customCaseSensitive, #customMatchBlock, [data-flag]')) {
            if (e.target.matches('#customCaseSensitive, #customMatchBlock')) updateCustomCount();
            if (e.target.matches('[data-flag]')) updateRegexStatus();
            persistState();
        }
    });
    document.getElementById('findInput').addEventListener('input', persistState);
    document.getElementById('replaceInput').addEventListener('input', persistState);
}

function init() {
    buildCleanOptions();
    loadState();
    applyTheme(theme);
    lastManualSnapshot = inputArea.value;
    updateStats();
    updateDownloadLabel();
    updateCustomCount();
    updateRegexStatus();
    updateUndoRedoButtons();
    renderOperationLog();
    renderCustomPresets();
    renderRegexFavorites();
    renderBatchList();
    renderChangeReport(null);
    bindEvents();
    if (inputArea.value) {
        setStatus('Texto cargado');
    }
}

init();
