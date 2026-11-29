import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const searchHighlightKey = new PluginKey('searchHighlight');

export interface SearchMatchRange {
  from: number;
  to: number;
}

export interface SearchHighlightState {
  query: string;
  activeIndex: number;
  matches: SearchMatchRange[];
}

function findMatchesInDoc(doc: any, query: string): SearchMatchRange[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const lowerQuery = trimmed.toLowerCase();
  const matches: SearchMatchRange[] = [];

  doc.descendants((node: any, pos: number) => {
    if (!node.isText || !node.text) return;
    const textLower = node.text.toLowerCase();
    let idx = textLower.indexOf(lowerQuery);
    while (idx !== -1) {
      matches.push({
        from: pos + idx,
        to: pos + idx + trimmed.length,
      });
      idx = textLower.indexOf(lowerQuery, idx + Math.max(1, trimmed.length));
    }
  });

  return matches;
}

export function setSearchHighlight(editor: any, query: string, activeIndex = 0): SearchHighlightState {
  if (!editor?.view) return { query: '', activeIndex: 0, matches: [] };
  const tr = editor.state.tr.setMeta(searchHighlightKey, { query, activeIndex });
  editor.view.dispatch(tr);
  return searchHighlightKey.getState(editor.state) || { query: '', activeIndex: 0, matches: [] };
}

export const SearchHighlightExtension = Extension.create({
  name: 'searchHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchHighlightState>({
        key: searchHighlightKey,
        state: {
          init() {
            return { query: '', activeIndex: 0, matches: [] };
          },
          apply(tr, value) {
            const meta = tr.getMeta(searchHighlightKey);
            if (meta !== undefined) {
              const query = typeof meta.query === 'string' ? meta.query : value.query;
              const matches = findMatchesInDoc(tr.doc, query);
              const rawIdx = typeof meta.activeIndex === 'number' ? meta.activeIndex : 0;
              const activeIndex = matches.length > 0 ? ((rawIdx % matches.length) + matches.length) % matches.length : 0;
              return { query, activeIndex, matches };
            }
            if (tr.docChanged && value.query.trim()) {
              const matches = findMatchesInDoc(tr.doc, value.query);
              const activeIndex = matches.length > 0 ? Math.min(value.activeIndex, matches.length - 1) : 0;
              return { query: value.query, activeIndex, matches };
            }
            return value;
          },
        },
        props: {
          decorations(state): any {
            const pluginState = searchHighlightKey.getState(state);
            if (!pluginState || pluginState.matches.length === 0) return null;

            const decos = pluginState.matches.map((m, idx) =>
              Decoration.inline(m.from, m.to, {
                class: idx === pluginState.activeIndex ? 'search-match-active' : 'search-match-highlight',
              })
            );
            return DecorationSet.create(state.doc as any, decos);
          },
        },
      }),
    ];
  },
});
