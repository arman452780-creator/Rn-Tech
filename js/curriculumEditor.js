/**
 * RN-TECH Dynamic Curriculum Subject Manager
 * Handles adding, editing, removing, reordering (drag-and-drop + move up/down),
 * numbering, and validating curriculum subjects inside #courseModal.
 */

export function normalizeSubjectKey(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function moveArrayItem(list, fromIndex, toIndex) {
    if (!Array.isArray(list)) return [];
    if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= list.length ||
        toIndex >= list.length ||
        fromIndex === toIndex
    ) {
        return [...list];
    }
    const copy = [...list];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    return copy;
}

export function validateSubjectList(rawList = []) {
    if (!Array.isArray(rawList)) {
        return { valid: false, error: 'Invalid subject list.', subjects: [] };
    }

    const cleaned = [];
    const seen = new Set();

    for (let i = 0; i < rawList.length; i++) {
        const value = String(rawList[i] ?? '').trim();
        if (!value) {
            return {
                valid: false,
                error: `Subject #${String(i + 1).padStart(2, '0')} cannot be empty. Enter a name or remove the row.`,
                invalidIndex: i,
                subjects: []
            };
        }

        const key = normalizeSubjectKey(value);
        if (seen.has(key)) {
            return {
                valid: false,
                error: `Duplicate subject "${value}" is not allowed.`,
                invalidIndex: i,
                subjects: []
            };
        }

        seen.add(key);
        cleaned.push(value);
    }

    return { valid: true, error: null, invalidIndex: -1, subjects: cleaned };
}

export function createCurriculumEditor({
    listEl,
    countEl,
    addBtnEl,
    onNotify
}) {
    let subjects = [];
    let draggedIndex = null;

    function updateCountBadge() {
        if (!countEl) return;
        const n = subjects.length;
        countEl.textContent = `${n} ${n === 1 ? 'Subject' : 'Subjects'}`;
    }

    function escapeAttr(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function render(focusIndex = null) {
        if (!listEl) return;
        updateCountBadge();

        if (subjects.length === 0) {
            listEl.innerHTML = `
                <div class="curriculum-editor-empty">
                    <i class="fas fa-book-open" style="font-size: 1.35rem; opacity: 0.5;"></i>
                    <span>No curriculum subjects added yet.</span>
                    <button type="button" class="btn-add-subject-inline" data-editor-empty-add>
                        <i class="fas fa-plus"></i> Add Subject
                    </button>
                </div>
            `;
            return;
        }

        listEl.innerHTML = subjects
            .map((subj, idx) => {
                const num = String(idx + 1).padStart(2, '0');
                const isFirst = idx === 0;
                const isLast = idx === subjects.length - 1;
                return `
                    <div class="curriculum-editor-row" data-index="${idx}">
                        <button type="button" class="subject-drag-handle" title="Drag to reorder" aria-label="Drag subject ${num} to reorder">
                            <i class="fas fa-grip-vertical"></i>
                        </button>
                        <span class="subject-seq-num">${num}</span>
                        <input
                            type="text"
                            class="form-input subject-row-input"
                            value="${escapeAttr(subj)}"
                            placeholder="Enter subject name (e.g. Microsoft Office)"
                            aria-label="Subject ${num} name"
                            data-subject-input
                        >
                        <div class="subject-row-actions">
                            <button type="button" class="subject-move-btn" data-subject-action="up" ${isFirst ? 'disabled' : ''} title="Move Up" aria-label="Move subject ${num} up">
                                <i class="fas fa-chevron-up"></i>
                            </button>
                            <button type="button" class="subject-move-btn" data-subject-action="down" ${isLast ? 'disabled' : ''} title="Move Down" aria-label="Move subject ${num} down">
                                <i class="fas fa-chevron-down"></i>
                            </button>
                            <button type="button" class="subject-delete-btn" data-subject-action="remove" title="Remove Subject" aria-label="Remove subject ${num}">
                                <i class="fas fa-trash-alt"></i>
                            </button>
                        </div>
                    </div>
                `;
            })
            .join('');

        if (focusIndex !== null && focusIndex >= 0 && focusIndex < subjects.length) {
            const targetInput = listEl.querySelectorAll('[data-subject-input]')[focusIndex];
            if (targetInput) {
                targetInput.focus();
                const len = targetInput.value.length;
                targetInput.setSelectionRange(len, len);
            }
        }
    }

    function addSubject(initialValue = '') {
        subjects.push(String(initialValue));
        const newIdx = subjects.length - 1;
        render(newIdx);
        if (listEl) {
            listEl.scrollTop = listEl.scrollHeight;
        }
    }

    function removeSubject(index) {
        if (index < 0 || index >= subjects.length) return;
        const rows = listEl?.querySelectorAll('.curriculum-editor-row');
        const targetRow = rows?.[index];
        if (targetRow) {
            targetRow.classList.add('is-removing');
        }
        subjects.splice(index, 1);
        render();
    }

    function reorderSubject(fromIndex, toIndex) {
        if (fromIndex === toIndex) return;
        subjects = moveArrayItem(subjects, fromIndex, toIndex);
        render(toIndex);
    }

    function setSubjects(nextSubjects = []) {
        subjects = Array.isArray(nextSubjects) ? nextSubjects.map(s => String(s ?? '')) : [];
        render();
    }

    function getValidatedSubjects() {
        const result = validateSubjectList(subjects);
        if (!result.valid && result.invalidIndex >= 0 && listEl) {
            const input = listEl.querySelectorAll('[data-subject-input]')[result.invalidIndex];
            if (input) {
                input.classList.add('input-error-ring');
                input.focus();
                setTimeout(() => input.classList.remove('input-error-ring'), 1600);
            }
        }
        return result;
    }

    // Bind events once
    if (addBtnEl) {
        addBtnEl.addEventListener('click', () => addSubject(''));
    }

    if (listEl) {
        listEl.addEventListener('input', (e) => {
            const input = e.target.closest('[data-subject-input]');
            if (!input) return;
            const row = input.closest('.curriculum-editor-row');
            const idx = row ? Number(row.dataset.index) : -1;
            if (idx >= 0 && idx < subjects.length) {
                subjects[idx] = input.value;
            }
        });

        listEl.addEventListener('keydown', (e) => {
            const input = e.target.closest('[data-subject-input]');
            if (!input) return;
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                addSubject('');
            }
        });

        listEl.addEventListener('click', (e) => {
            if (e.target.closest('[data-editor-empty-add]')) {
                addSubject('');
                return;
            }

            const btn = e.target.closest('[data-subject-action]');
            if (!btn) return;
            const row = btn.closest('.curriculum-editor-row');
            const idx = row ? Number(row.dataset.index) : -1;
            if (idx < 0) return;

            const action = btn.dataset.subjectAction;
            if (action === 'remove') {
                removeSubject(idx);
            } else if (action === 'up' && idx > 0) {
                reorderSubject(idx, idx - 1);
            } else if (action === 'down' && idx < subjects.length - 1) {
                reorderSubject(idx, idx + 1);
            }
        });

        // Enable drag only when initiated from drag handle so text selection in inputs stays smooth
        listEl.addEventListener('pointerdown', (e) => {
            const handle = e.target.closest('.subject-drag-handle');
            if (!handle) return;
            const row = handle.closest('.curriculum-editor-row');
            if (row) row.draggable = true;
        });

        listEl.addEventListener('pointerup', () => {
            listEl.querySelectorAll('.curriculum-editor-row[draggable="true"]').forEach(r => {
                r.draggable = false;
            });
        });

        listEl.addEventListener('dragstart', (e) => {
            const row = e.target.closest('.curriculum-editor-row');
            if (!row) return;
            draggedIndex = Number(row.dataset.index);
            row.classList.add('is-dragging');
            if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(draggedIndex));
            }
        });

        listEl.addEventListener('dragover', (e) => {
            if (draggedIndex === null) return;
            e.preventDefault();
            const overRow = e.target.closest('.curriculum-editor-row');
            listEl.querySelectorAll('.curriculum-editor-row.drag-over-target').forEach(r => {
                if (r !== overRow) r.classList.remove('drag-over-target');
            });
            if (overRow && Number(overRow.dataset.index) !== draggedIndex) {
                overRow.classList.add('drag-over-target');
            }
        });

        listEl.addEventListener('drop', (e) => {
            if (draggedIndex === null) return;
            e.preventDefault();
            const targetRow = e.target.closest('.curriculum-editor-row');
            const targetIdx = targetRow ? Number(targetRow.dataset.index) : -1;
            const fromIdx = draggedIndex;
            draggedIndex = null;
            listEl.querySelectorAll('.curriculum-editor-row').forEach(r => {
                r.classList.remove('is-dragging', 'drag-over-target');
                r.draggable = false;
            });
            if (targetIdx >= 0 && targetIdx !== fromIdx) {
                subjects = moveArrayItem(subjects, fromIdx, targetIdx);
                render();
                if (typeof onNotify === 'function') onNotify('reordered');
            }
        });

        listEl.addEventListener('dragend', () => {
            draggedIndex = null;
            listEl.querySelectorAll('.curriculum-editor-row').forEach(r => {
                r.classList.remove('is-dragging', 'drag-over-target');
                r.draggable = false;
            });
        });
    }

    return {
        setSubjects,
        getSubjects: () => [...subjects],
        getValidatedSubjects,
        addSubject,
        removeSubject,
        reorderSubject
    };
}
