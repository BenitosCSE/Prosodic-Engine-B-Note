import { Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view';
import { Extension } from '@tiptap/core';

export const multiSelectionKey = new PluginKey('multiSelection');

interface RangePair {
  from: number;
  to: number;
}

function dedupeSelections(selections: Selection[]): Selection[] {
  const seen = new Set<string>();
  const result: Selection[] = [];
  for (const s of selections) {
    if (s.empty) continue;
    const key = `${Math.min(s.from, s.to)}:${Math.max(s.from, s.to)}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(s);
    }
  }
  return result;
}

function findWordRangeAtPos(view: EditorView, pos: number): RangePair | null {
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

  // If clicked right at the edge of a word, adjust into the word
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

export const MultiSelectionExtension = Extension.create({
  name: 'multiSelection',

  addProseMirrorPlugins() {
    let ctrlDragAnchor: number | null = null;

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

            // Map selections through document transactions so they stay valid after formatting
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
          decorations(state) {
            const pluginState = multiSelectionKey.getState(state);
            const selections: Selection[] = pluginState?.selections || [];
            if (selections.length === 0) return null;

            const decos = selections.map(s =>
              Decoration.inline(s.from, s.to, { class: 'multi-selection-highlight' })
            );
            return DecorationSet.create(state.doc, decos);
          },
          handleDOMEvents: {
            mousedown(view, event) {
              if (event.button !== 0) return false;

              if (event.ctrlKey || event.metaKey) {
                // Prevent Chromium's native Ctrl+Click "select entire sentence to period" behavior
                event.preventDefault();
                if (!view.hasFocus()) {
                  view.focus();
                }

                const currentSelection = view.state.selection;
                let tr = view.state.tr;

                // Preserve any existing active selection before starting a new Ctrl selection
                if (!currentSelection.empty) {
                  tr = tr.setMeta(multiSelectionKey, { add: currentSelection });
                }

                const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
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

              // Normal click without Ctrl clears stored multi-selections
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

            mouseup(view, event) {
              if (ctrlDragAnchor !== null || event.ctrlKey || event.metaKey) {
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
                  const wordSel = TextSelection.create(view.state.doc, wordRange.from, wordRange.to);
                  const tr = view.state.tr
                    .setSelection(wordSel)
                    .setMeta(multiSelectionKey, { add: wordSel });
                  view.dispatch(tr);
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

// Helper to apply a formatting command to all active selections and KEEP the selection active
export const applyToAllSelections = (editor: any, callback: (chain: any) => any) => {
  const state = editor.state;
  const pluginState = multiSelectionKey.getState(state);
  const storedSelections: Selection[] = pluginState?.selections || [];
  const primarySelection: Selection = state.selection;

  // Combine stored multi-selections with current active selection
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
    if (!target.empty) {
      chain = chain.setTextSelection({ from: savedFrom, to: savedTo });
    }
    chain.run();

    // If we had 1 stored selection, keep it in sync with the new state selection
    if (storedSelections.length > 0 && !editor.state.selection.empty) {
      editor.view.dispatch(
        editor.state.tr.setMeta(multiSelectionKey, { setAll: [editor.state.selection] })
      );
    }
    return;
  }

  const ranges: RangePair[] = allSelections.map(s => ({ from: s.from, to: s.to }));
  let chain = editor.chain().focus();

  ranges.forEach(r => {
    chain = chain.setTextSelection({ from: r.from, to: r.to });
    chain = callback(chain);
  });

  // Restore primary selection to the last range
  const lastRange = ranges[ranges.length - 1];
  chain = chain.setTextSelection({ from: lastRange.from, to: lastRange.to });
  chain.run();

  // Re-create and preserve all selections on the updated document so the user can apply additional formatting
  const updatedDoc = editor.state.doc;
  const maxPos = updatedDoc.content.size;
  const restoredSelections: Selection[] = [];

  for (const r of ranges) {
    const safeFrom = Math.max(0, Math.min(r.from, maxPos));
    const safeTo = Math.max(0, Math.min(r.to, maxPos));
    if (safeTo > safeFrom) {
      try {
        restoredSelections.push(TextSelection.create(updatedDoc, safeFrom, safeTo));
      } catch {
        // Ignore invalid range
      }
    }
  }

  if (restoredSelections.length > 0) {
    editor.view.dispatch(
      editor.state.tr.setMeta(multiSelectionKey, { setAll: restoredSelections })
    );
  }
};

