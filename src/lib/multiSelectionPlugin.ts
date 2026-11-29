import { Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { Extension } from '@tiptap/core';

export const multiSelectionKey = new PluginKey('multiSelection');

interface RangePair {
  from: number;
  to: number;
}

function normalizePair(s: Selection): RangePair {
  return { from: Math.min(s.from, s.to), to: Math.max(s.from, s.to) };
}

function dedupeSelections(selections: Selection[]): Selection[] {
  const seen = new Set<string>();
  const result: Selection[] = [];
  for (const s of selections) {
    if (s.empty) continue;
    const { from, to } = normalizePair(s);
    const key = `${from}:${to}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(s);
    }
  }
  return result;
}

function findWordRangeAtPos(view: any, pos: number): RangePair | null {
  const { doc } = view.state;
  const $pos = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));
  const parent = $pos.parent;
  if (!parent.isTextblock) return null;

  const text = parent.textContent;
  const blockStart = $pos.start();
  const localOffset = pos - blockStart;

  const isWordChar = (ch: string) => /[\p{L}\p{N}\u0301'’ʼ_-]/u.test(ch);

  let start = localOffset;
  let end = localOffset;

  if (start > 0 && !isWordChar(text[start] || '') && isWordChar(text[start - 1] || '')) {
    start--;
    end--;
  }

  while (start > 0 && isWordChar(text[start - 1])) {
    start--;
  }
  while (end < text.length && isWordChar(text[end])) {
    end++;
  }

  if (start === end) return null;
  return {
    from: blockStart + start,
    to: blockStart + end,
  };
}

export function getMultiSelectionCount(state: any): number {
  const pluginState = multiSelectionKey.getState(state);
  return pluginState?.selections?.length || 0;
}

export function clearMultiSelections(editor: any) {
  if (!editor?.view) return;
  const pluginState = multiSelectionKey.getState(editor.state);
  if (pluginState?.selections?.length > 0) {
    editor.view.dispatch(editor.state.tr.setMeta(multiSelectionKey, 'clear'));
  }
}

export const MultiSelectionExtension = Extension.create({
  name: 'multiSelection',

  addProseMirrorPlugins() {
    let ctrlDragAnchor: number | null = null;
    let toggledOffOnMouseDown = false;

    return [
      new Plugin({
        key: multiSelectionKey,
        state: {
          init() {
            return {
              selections: [] as Selection[],
            };
          },
          apply(tr, value) {
            const meta = tr.getMeta(multiSelectionKey);

            if (meta === 'clear') {
              return { selections: [] };
            }

            if (meta?.setAll) {
              return {
                selections: dedupeSelections(meta.setAll),
              };
            }

            if (meta?.add) {
              const incoming = Array.isArray(meta.add) ? meta.add : [meta.add];
              return {
                selections: dedupeSelections([...value.selections, ...incoming]),
              };
            }

            if (meta?.removeRange) {
              const { from, to } = meta.removeRange as RangePair;
              return {
                selections: value.selections.filter((s: Selection) => {
                  const p = normalizePair(s);
                  return !(p.from === from && p.to === to);
                }),
              };
            }

            if (value.selections.length > 0) {
              return {
                selections: dedupeSelections(
                  value.selections
                    .map((s: Selection) => s.map(tr.doc, tr.mapping))
                    .filter((s: Selection) => !s.empty)
                ),
              };
            }

            return value;
          },
        },
        props: {
          decorations(state): any {
            const pluginState = multiSelectionKey.getState(state);
            const selections: Selection[] = pluginState?.selections || [];
            if (selections.length === 0) return null;

            const decos = selections.map(s => {
              const { from, to } = normalizePair(s);
              return Decoration.inline(from, to, { class: 'multi-selection-highlight' });
            });
            return DecorationSet.create(state.doc as any, decos);
          },
          handleDOMEvents: {
            mousedown(view, event) {
              if (event.button !== 0) return false;
              toggledOffOnMouseDown = false;

              if (event.ctrlKey || event.metaKey) {
                event.preventDefault();
                if (!view.hasFocus()) {
                  view.focus();
                }

                const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
                const pluginState = multiSelectionKey.getState(view.state);
                const stored: Selection[] = pluginState?.selections || [];

                // Toggle-deselect if Ctrl+Clicking inside an already stored range
                if (coords) {
                  const hit = stored.find(s => {
                    const p = normalizePair(s);
                    return coords.pos >= p.from && coords.pos <= p.to;
                  });
                  if (hit) {
                    const p = normalizePair(hit);
                    toggledOffOnMouseDown = true;
                    ctrlDragAnchor = null;
                    let tr = view.state.tr.setMeta(multiSelectionKey, { removeRange: p });
                    try {
                      tr = tr.setSelection(TextSelection.create(tr.doc, coords.pos, coords.pos));
                    } catch {
                      // Ignore invalid text pos
                    }
                    view.dispatch(tr);
                    return true;
                  }
                }

                const currentSelection = view.state.selection;
                let tr = view.state.tr;

                if (!currentSelection.empty) {
                  tr = tr.setMeta(multiSelectionKey, { add: currentSelection });
                }

                if (coords) {
                  ctrlDragAnchor = coords.pos;
                  try {
                    tr = tr.setSelection(TextSelection.create(tr.doc, coords.pos, coords.pos));
                  } catch {
                    // Fallback if position is not a valid text position
                  }
                } else {
                  ctrlDragAnchor = null;
                }

                view.dispatch(tr);
                return true;
              }

              ctrlDragAnchor = null;
              const pluginState = multiSelectionKey.getState(view.state);
              if (pluginState?.selections?.length > 0) {
                view.dispatch(view.state.tr.setMeta(multiSelectionKey, 'clear'));
              }
              return false;
            },

            mousemove(view, event) {
              if (ctrlDragAnchor !== null) {
                if ((event.buttons & 1) === 0) {
                  ctrlDragAnchor = null;
                  return false;
                }

                const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
                if (coords) {
                  try {
                    const nextSel = TextSelection.create(view.state.doc, ctrlDragAnchor, coords.pos);
                    if (
                      nextSel.from !== view.state.selection.from ||
                      nextSel.to !== view.state.selection.to
                    ) {
                      view.dispatch(view.state.tr.setSelection(nextSel));
                    }
                  } catch {
                    // Ignore invalid intermediate positions
                  }
                }
                return true;
              }
              return false;
            },

            mouseup(view) {
              if (toggledOffOnMouseDown) {
                toggledOffOnMouseDown = false;
                ctrlDragAnchor = null;
                return true;
              }
              if (ctrlDragAnchor !== null) {
                ctrlDragAnchor = null;
                const { selection } = view.state;
                if (!selection.empty) {
                  view.dispatch(view.state.tr.setMeta(multiSelectionKey, { add: selection }));
                  return true;
                }
              }
              return false;
            },

            dblclick(view, event) {
              if (event.ctrlKey || event.metaKey) {
                event.preventDefault();
                ctrlDragAnchor = null;

                const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
                if (!coords) return true;

                const wordRange = findWordRangeAtPos(view, coords.pos);
                if (wordRange && wordRange.to > wordRange.from) {
                  const pluginState = multiSelectionKey.getState(view.state);
                  const stored: Selection[] = pluginState?.selections || [];
                  const alreadySelected = stored.some(s => {
                    const p = normalizePair(s);
                    return p.from === wordRange.from && p.to === wordRange.to;
                  });

                  if (alreadySelected) {
                    view.dispatch(
                      view.state.tr.setMeta(multiSelectionKey, { removeRange: wordRange })
                    );
                  } else {
                    const wordSel = TextSelection.create(view.state.doc, wordRange.from, wordRange.to);
                    const tr = view.state.tr
                      .setSelection(wordSel)
                      .setMeta(multiSelectionKey, { add: wordSel });
                    view.dispatch(tr);
                  }
                }
                return true;
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});

// Helper to apply a formatting command to all active selections in reverse document order
// so structural/block edits do not shift earlier ranges.
export const applyToAllSelections = (editor: any, callback: (chain: any) => any) => {
  const state = editor.state;
  const pluginState = multiSelectionKey.getState(state);
  const storedSelections: Selection[] = pluginState?.selections || [];
  const primarySelection: Selection = state.selection;

  const allSelections = dedupeSelections([
    ...storedSelections,
    ...(!primarySelection.empty ? [primarySelection] : []),
  ]);

  if (allSelections.length <= 1) {
    const target = allSelections[0] || primarySelection;
    const savedFrom = target.from;
    const savedTo = target.to;

    let chain = editor.chain().focus();
    if (!target.empty) {
      chain = chain.setTextSelection({ from: savedFrom, to: savedTo });
    }
    chain = callback(chain);
    chain.run();

    if (!target.empty) {
      const maxPos = editor.state.doc.content.size;
      const safeFrom = Math.max(0, Math.min(savedFrom, maxPos));
      const safeTo = Math.max(0, Math.min(savedTo, maxPos));
      if (safeTo > safeFrom) {
        try {
          const restored = TextSelection.create(editor.state.doc, safeFrom, safeTo);
          let tr = editor.state.tr.setSelection(restored);
          if (storedSelections.length > 0) {
            tr = tr.setMeta(multiSelectionKey, { setAll: [restored] });
          }
          editor.view.dispatch(tr);
        } catch {
          // Ignore invalid range
        }
      }
    }
    return;
  }

  // Apply from bottom to top of document so earlier offsets remain untouched
  const sortedDesc: RangePair[] = allSelections
    .map(normalizePair)
    .sort((a, b) => b.from - a.from);

  let chain = editor.chain().focus();
  for (const r of sortedDesc) {
    chain = chain.setTextSelection({ from: r.from, to: r.to });
    chain = callback(chain);
  }
  chain.run();

  // Map or restore selections cleanly onto the updated document
  const updatedState = editor.state;
  const mappedSelections: Selection[] = multiSelectionKey.getState(updatedState)?.selections || [];
  if (mappedSelections.length > 0) {
    const last = mappedSelections[mappedSelections.length - 1];
    try {
      editor.view.dispatch(
        updatedState.tr.setSelection(
          TextSelection.create(updatedState.doc, last.from, last.to)
        )
      );
    } catch {
      // Ignore
    }
  }
};
