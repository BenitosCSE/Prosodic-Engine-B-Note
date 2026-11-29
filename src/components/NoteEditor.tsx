import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useEditor, EditorContent, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Color from '@tiptap/extension-color';
import { TextStyle } from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough, Code,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Heading1, Heading2, Heading3,
  List, ListOrdered, CheckSquare, Quote, RemoveFormatting,
  Undo2, Redo2, Search, ChevronUp, ChevronDown,
  ImageIcon, Save, Copy, Trash2, X, Tag, Palette, Type, Download, Check,
  Pin, SpellCheck, FileText, FileCode, Layers
} from 'lucide-react';
import { Note, Group } from '../db';
import {
  MODERN_STYLES,
  MODERN_STYLE_CATEGORIES,
  MODERN_STYLE_MAP,
  MODERN_STYLES_CSS,
  ModernStyleCategory,
} from '../constants/editorStyles';
import {
  MultiSelectionExtension,
  applyToAllSelections,
  getMultiSelectionCount,
  clearMultiSelections,
} from '../lib/multiSelectionPlugin';
import {
  SearchHighlightExtension,
  searchHighlightKey,
  setSearchHighlight,
} from '../lib/searchHighlightPlugin';
import {
  copyTextToClipboard,
  compressImageFile,
  deriveNoteTitle,
  sanitizeFilename,
  downloadTextFile,
  htmlToMarkdown,
  computeReadingStats,
} from '../utils/noteUtils';

const parseStyleString = (styleString: string): React.CSSProperties => {
  const style: Record<string, string> = {};
  if (!styleString) return style;

  styleString.split(';').forEach((rule) => {
    const colonIdx = rule.indexOf(':');
    if (colonIdx === -1) return;
    const prop = rule.slice(0, colonIdx).trim();
    const value = rule.slice(colonIdx + 1).trim();
    if (!prop || !value) return;

    if (prop.startsWith('-webkit-')) {
      const rest = prop.slice(8).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      style[`Webkit${rest.charAt(0).toUpperCase()}${rest.slice(1)}`] = value;
    } else {
      const camelProp = prop.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      style[camelProp] = value;
    }
  });
  return style as React.CSSProperties;
};

const ALLOWED_INLINE_CSS_PROPS = new Set([
  'color',
  'background',
  'background-image',
  'background-position',
  'background-size',
  '-webkit-background-clip',
  'background-clip',
  '-webkit-text-fill-color',
  '-webkit-text-stroke',
  'text-shadow',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'opacity',
  'filter',
]);

const FORBIDDEN_CSS_VALUE_RE = /url\s*\(|expression\s*\(|javascript\s*:|-moz-binding|behavior\s*:/i;

export function sanitizeInlineStyle(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const safeEntries = new Map<string, string>();

  raw.split(';').forEach((decl) => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) return;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!prop || !val) return;
    if (!ALLOWED_INLINE_CSS_PROPS.has(prop)) return;
    if (FORBIDDEN_CSS_VALUE_RE.test(val)) return;
    safeEntries.set(prop, val);
  });

  if (safeEntries.size === 0) return null;
  return Array.from(safeEntries.entries())
    .map(([prop, val]) => `${prop}: ${val}`)
    .join('; ');
}

const CustomTextStyle = TextStyle.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      style: {
        default: null,
        parseHTML: (element) => sanitizeInlineStyle(element.getAttribute('style')),
        renderHTML: () => ({}),
      },
      fontSize: {
        default: null,
        parseHTML: (element) => {
          const fs = element.style.fontSize?.trim();
          if (!fs || FORBIDDEN_CSS_VALUE_RE.test(fs)) return null;
          return fs;
        },
        renderHTML: () => ({}),
      },
      benitoStyle: {
        default: null,
        parseHTML: (element) => {
          const explicit = element.getAttribute('data-benito-style');
          if (explicit) return explicit;
          const cls = Array.from(element.classList).find((c) => c.startsWith('style-'));
          return cls || null;
        },
        renderHTML: (attributes) => {
          if (!attributes.benitoStyle) return {};
          return {
            'data-benito-style': attributes.benitoStyle,
            class: attributes.benitoStyle,
          };
        },
      },
    };
  },
  renderHTML({ mark, HTMLAttributes }) {
    const styleParts: string[] = [];
    if (typeof mark.attrs.style === 'string' && mark.attrs.style) {
      styleParts.push(mark.attrs.style);
    }
    if (typeof HTMLAttributes.style === 'string' && HTMLAttributes.style) {
      styleParts.push(HTMLAttributes.style);
    }
    if (typeof mark.attrs.fontSize === 'string' && mark.attrs.fontSize) {
      styleParts.push(`font-size: ${mark.attrs.fontSize}`);
    }

    const mergedStyle = sanitizeInlineStyle(styleParts.join('; '));
    const nextAttrs: Record<string, any> = { ...HTMLAttributes };
    if (mergedStyle) {
      nextAttrs.style = mergedStyle;
    } else {
      delete nextAttrs.style;
    }

    return ['span', nextAttrs, 0];
  },
});

const COLOR_SWATCHES = [
  '#ff6b00', '#ff9e00', '#ffd080', '#ffffff', '#e5e7eb',
  '#ef4444', '#f43f5e', '#f59e0b', '#facc15', '#4ade80',
  '#10b981', '#22d3ee', '#38bdf8', '#818cf8', '#c084fc',
];

const FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '32px', '44px', '56px'];

interface NoteEditorProps {
  note: Note | null;
  groups: Group[];
  onSave: (note: Partial<Note>) => Promise<number> | void;
  onClose: () => void;
  onDelete?: (id: number) => void;
  onCopyIncrement?: (id: number) => void;
  onTogglePin?: (id: number) => void;
}

type ActivePopover = 'none' | 'color' | 'style' | 'size' | 'group' | 'export';

const NoteEditor: React.FC<NoteEditorProps> = ({
  note,
  groups,
  onSave,
  onClose,
  onDelete,
  onCopyIncrement,
  onTogglePin,
}) => {
  const [titleInput, setTitleInput] = useState<string>(note?.title || '');
  const [selectedGroupId, setSelectedGroupId] = useState<number | undefined>(note?.groupId);
  const [isPinned, setIsPinned] = useState<boolean>(Boolean(note?.pinned));
  const [activePopover, setActivePopover] = useState<ActivePopover>('none');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Autosave & dirty state
  const [isDirty, setIsDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [copied, setCopied] = useState(false);
  const [bubbleCopied, setBubbleCopied] = useState(false);
  const [isCompressingImage, setIsCompressingImage] = useState(false);
  const [pendingCopyCount, setPendingCopyCount] = useState(0);

  // In-note search (Ctrl+F)
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchInfo, setSearchMatchInfo] = useState({ total: 0, active: 0 });
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Style picker filtering
  const [styleCategory, setStyleCategory] = useState<'all' | ModernStyleCategory>('all');
  const [styleFilter, setStyleFilter] = useState('');

  // Spellcheck preference
  const [spellcheckEnabled, setSpellcheckEnabled] = useState<boolean>(() => {
    const savedPref = localStorage.getItem('b-note-spellcheck');
    return savedPref === null ? true : savedPref === 'true';
  });

  // Last used split-button values
  const [lastColor, setLastColor] = useState<string>(
    () => localStorage.getItem('lastColor') || '#ff6b00'
  );
  const [lastStyleClass, setLastStyleClass] = useState<string | null>(() => {
    const raw = localStorage.getItem('lastStyleClass');
    if (raw && MODERN_STYLE_MAP[raw]) return raw;
    return 'style-neon-orange';
  });
  const [lastSize, setLastSize] = useState<string>(
    () => localStorage.getItem('lastSize') || '18px'
  );

  // Floating Bubble Menu position
  const [bubblePos, setBubblePos] = useState<{ top: number; left: number } | null>(null);

  // Refs for stable autosave without duplicate creations
  const noteIdRef = useRef<number | undefined>(note?.id);
  const noteCreatedAtRef = useRef<number | undefined>(note?.createdAt);
  const noteCopyCountRef = useRef<number>(note?.copyCount ?? 0);
  const isDirtyRef = useRef<boolean>(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const isSavingRef = useRef<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (note?.id) noteIdRef.current = note.id;
    if (note?.createdAt) noteCreatedAtRef.current = note.createdAt;
    if (typeof note?.copyCount === 'number') noteCopyCountRef.current = note.copyCount;
    if (typeof note?.pinned === 'boolean') setIsPinned(note.pinned);
  }, [note?.id, note?.createdAt, note?.copyCount, note?.pinned]);

  const insertCompressedImages = useCallback(async (files: File[], targetEditor: any) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0 || !targetEditor) return;

    setIsCompressingImage(true);
    try {
      for (const file of imageFiles) {
        const compressedUrl = await compressImageFile(file);
        targetEditor.chain().focus().setImage({ src: compressedUrl }).run();
      }
    } catch (err) {
      console.error('Image insert failed:', err);
    } finally {
      setIsCompressingImage(false);
    }
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      CustomTextStyle,
      Color,
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.configure({
        allowBase64: true,
        HTMLAttributes: {
          class: 'adaptive-image',
        },
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
        alignments: ['left', 'center', 'right', 'justify'],
      }),
      Placeholder.configure({
        placeholder: 'Записуй ідеї тут...',
      }),
      MultiSelectionExtension,
      SearchHighlightExtension,
    ] as any,
    content: note?.content || '',
    editorProps: {
      attributes: {
        class: 'ProseMirror focus:outline-none',
        spellcheck: spellcheckEnabled ? 'true' : 'false',
      },
      handlePaste(view, event) {
        const items = Array.from(event.clipboardData?.items || []);
        const imageFiles = items
          .filter((item) => item.type.startsWith('image/'))
          .map((item) => item.getAsFile())
          .filter((f): f is File => f !== null);

        if (imageFiles.length > 0) {
          event.preventDefault();
          void insertCompressedImages(imageFiles, {
            chain: () => ({
              focus: () => ({
                setImage: ({ src }: { src: string }) => ({
                  run: () => {
                    const imgNode = view.state.schema.nodes.image?.create({ src });
                    if (imgNode) {
                      view.dispatch(view.state.tr.replaceSelectionWith(imgNode));
                    }
                  },
                }),
              }),
            }),
          });
          return true;
        }
        return false;
      },
      handleDrop(view, event, _slice, moved) {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files || []);
        const imageFiles = files.filter((f) => f.type.startsWith('image/'));
        if (imageFiles.length > 0) {
          event.preventDefault();
          const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
          void (async () => {
            setIsCompressingImage(true);
            try {
              for (const file of imageFiles) {
                const compressedUrl = await compressImageFile(file);
                const imgNode = view.state.schema.nodes.image?.create({ src: compressedUrl });
                if (imgNode) {
                  const pos = coords?.pos ?? view.state.selection.to;
                  view.dispatch(view.state.tr.insert(pos, imgNode));
                }
              }
            } finally {
              setIsCompressingImage(false);
            }
          })();
          return true;
        }
        return false;
      },
    },
    onUpdate: () => {
      isDirtyRef.current = true;
      setIsDirty(true);
      setSaveStatus('idle');
    },
  });

  // Keep spellcheck DOM attribute synced without recreating editor
  useEffect(() => {
    if (!editor?.view?.dom) return;
    editor.view.dom.setAttribute('spellcheck', spellcheckEnabled ? 'true' : 'false');
    localStorage.setItem('b-note-spellcheck', String(spellcheckEnabled));
  }, [editor, spellcheckEnabled]);

  // Reactive editor state subscription (Tiptap v3)
  const editorState = useEditorState({
    editor,
    selector: (ctx) => {
      const ed = ctx.editor;
      if (!ed) {
        return {
          isBold: false,
          isItalic: false,
          isUnderline: false,
          isStrike: false,
          isCode: false,
          isBulletList: false,
          isOrderedList: false,
          isTaskList: false,
          isBlockquote: false,
          headingLevel: 0,
          textAlign: 'left',
          canUndo: false,
          canRedo: false,
          isImageSelected: false,
          hasTextSelection: false,
          multiSelectionCount: 0,
          selectionFrom: 0,
          selectionTo: 0,
          plainText: '',
        };
      }
      const { selection } = ed.state;
      const isImg = ed.isActive('image');
      return {
        isBold: ed.isActive('bold'),
        isItalic: ed.isActive('italic'),
        isUnderline: ed.isActive('underline'),
        isStrike: ed.isActive('strike'),
        isCode: ed.isActive('code'),
        isBulletList: ed.isActive('bulletList'),
        isOrderedList: ed.isActive('orderedList'),
        isTaskList: ed.isActive('taskList'),
        isBlockquote: ed.isActive('blockquote'),
        headingLevel: ed.isActive('heading', { level: 1 })
          ? 1
          : ed.isActive('heading', { level: 2 })
          ? 2
          : ed.isActive('heading', { level: 3 })
          ? 3
          : 0,
        textAlign: ed.isActive({ textAlign: 'center' })
          ? 'center'
          : ed.isActive({ textAlign: 'right' })
          ? 'right'
          : ed.isActive({ textAlign: 'justify' })
          ? 'justify'
          : 'left',
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
        isImageSelected: isImg,
        hasTextSelection: !selection.empty && !isImg,
        multiSelectionCount: getMultiSelectionCount(ed.state),
        selectionFrom: selection.from,
        selectionTo: selection.to,
        plainText: ed.getText(),
      };
    },
  });

  const readingStats = useMemo(
    () => computeReadingStats(editorState?.plainText || ''),
    [editorState?.plainText]
  );

  // Update floating Bubble Menu coordinates on text selection
  useEffect(() => {
    if (!editor || !editorState?.hasTextSelection || activePopover !== 'none') {
      setBubblePos(null);
      return;
    }

    const updateBubble = () => {
      try {
        const { from, to } = editor.state.selection;
        if (from === to) {
          setBubblePos(null);
          return;
        }
        const start = editor.view.coordsAtPos(from);
        const end = editor.view.coordsAtPos(to);
        const centerX = (start.left + end.right) / 2;
        const clampedX = Math.max(150, Math.min(window.innerWidth - 150, centerX));
        const topY = start.top - 52;
        const finalTop = topY < 72 ? end.bottom + 10 : topY;
        setBubblePos({ top: finalTop, left: clampedX });
      } catch {
        setBubblePos(null);
      }
    };

    updateBubble();
    const scrollEl = scrollContainerRef.current;
    scrollEl?.addEventListener('scroll', updateBubble, { passive: true });
    window.addEventListener('resize', updateBubble);
    return () => {
      scrollEl?.removeEventListener('scroll', updateBubble);
      window.removeEventListener('resize', updateBubble);
    };
  }, [
    editor,
    editorState?.hasTextSelection,
    editorState?.selectionFrom,
    editorState?.selectionTo,
    activePopover,
  ]);

  const registerCopyActivity = useCallback(() => {
    const activeId = noteIdRef.current;
    if (activeId && onCopyIncrement) {
      onCopyIncrement(activeId);
    } else {
      setPendingCopyCount((prev) => prev + 1);
    }
  }, [onCopyIncrement]);

  const performSave = useCallback(
    async (silent = false) => {
      if (!editor || isSavingRef.current) return;
      const content = editor.getHTML();
      const plainText = editor.getText();
      const hasImage = content.includes('<img');

      // Do not auto-create an empty blank note
      if (!noteIdRef.current && !titleInput.trim() && !plainText.trim() && !hasImage) {
        return;
      }

      isSavingRef.current = true;
      setSaveStatus('saving');
      try {
        const resolvedTitle = deriveNoteTitle(titleInput, plainText);
        const savedId = await onSave({
          ...(noteIdRef.current ? { id: noteIdRef.current } : {}),
          title: resolvedTitle,
          content,
          plainText,
          groupId: selectedGroupId,
          type: 'note',
          pinned: isPinned,
          createdAt: noteCreatedAtRef.current,
          copyCount: noteCopyCountRef.current + pendingCopyCount,
        });

        if (typeof savedId === 'number') {
          noteIdRef.current = savedId;
        }
        setPendingCopyCount(0);
        isDirtyRef.current = false;
        setIsDirty(false);
        setSaveStatus('saved');

        if (!silent) {
          setTimeout(() => {
            setSaveStatus((prev) => (prev === 'saved' && !isDirtyRef.current ? 'saved' : prev));
          }, 1600);
        }
      } finally {
        isSavingRef.current = false;
      }
    },
    [editor, titleInput, selectedGroupId, isPinned, pendingCopyCount, onSave]
  );

  // Debounced autosave (900ms after last edit)
  useEffect(() => {
    if (!isDirty) return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      void performSave(true);
    }, 900);

    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [isDirty, titleInput, selectedGroupId, editorState?.plainText, performSave]);

  // Flush pending changes on close
  const handleClose = useCallback(async () => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (isDirtyRef.current) {
      await performSave(true);
    }
    onClose();
  }, [performSave, onClose]);

  // In-note search navigation
  const jumpToSearchMatch = useCallback(
    (query: string, targetIndex: number) => {
      if (!editor) return;
      const state = setSearchHighlight(editor, query, targetIndex);
      setSearchMatchInfo({
        total: state.matches.length,
        active: state.matches.length > 0 ? state.activeIndex + 1 : 0,
      });

      const activeRange = state.matches[state.activeIndex];
      if (activeRange) {
        try {
          const domPos = editor.view.domAtPos(activeRange.from);
          const el =
            domPos.node instanceof HTMLElement ? domPos.node : domPos.node.parentElement;
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch {
          // Ignore scroll error
        }
      }
    },
    [editor]
  );

  useEffect(() => {
    if (!editor) return;
    if (!showSearch) {
      setSearchHighlight(editor, '', 0);
      setSearchMatchInfo({ total: 0, active: 0 });
      return;
    }
    jumpToSearchMatch(searchQuery, 0);
  }, [editor, showSearch, searchQuery, jumpToSearchMatch]);

  // Keep search match count synced if doc edited while search is open
  useEffect(() => {
    if (!editor || !showSearch || !searchQuery.trim()) return;
    const st = searchHighlightKey.getState(editor.state);
    if (st) {
      setSearchMatchInfo({
        total: st.matches.length,
        active: st.matches.length > 0 ? st.activeIndex + 1 : 0,
      });
    }
  }, [editor, showSearch, searchQuery, editorState?.plainText]);

  // Global keyboard shortcuts (Ctrl+S, Ctrl+F, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void performSave(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setActivePopover('none');
        setShowSearch(true);
        setTimeout(() => searchInputRef.current?.focus(), 30);
        return;
      }
      if (e.key === 'Escape') {
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else if (activePopover !== 'none') {
          setActivePopover('none');
        } else if (showSearch) {
          setShowSearch(false);
        } else if (editor && getMultiSelectionCount(editor.state) > 0) {
          clearMultiSelections(editor);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [performSave, showDeleteConfirm, activePopover, showSearch, editor]);

  const handleCopyAll = async () => {
    if (!editor) return;
    const ok = await copyTextToClipboard(editor.getText());
    if (!ok) return;
    registerCopyActivity();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleCopySelection = async () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to) return;
    const selectedText = editor.state.doc.textBetween(from, to, '\n');
    const ok = await copyTextToClipboard(selectedText);
    if (!ok) return;
    registerCopyActivity();
    setBubbleCopied(true);
    setTimeout(() => setBubbleCopied(false), 1200);
  };

  const handleExportTxt = () => {
    if (!editor) return;
    const plain = editor.getText();
    const currentTitle = deriveNoteTitle(titleInput, plain);
    downloadTextFile(plain, `${sanitizeFilename(currentTitle)}.txt`, 'text/plain;charset=utf-8');
    setActivePopover('none');
  };

  const handleExportMarkdown = () => {
    if (!editor) return;
    const html = editor.getHTML();
    const plain = editor.getText();
    const currentTitle = deriveNoteTitle(titleInput, plain);
    const md = htmlToMarkdown(html, currentTitle);
    downloadTextFile(md, `${sanitizeFilename(currentTitle)}.md`, 'text/markdown;charset=utf-8');
    setActivePopover('none');
  };

  const handlePickImage = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = (e: Event) => {
      const target = e.target as HTMLInputElement;
      const files = Array.from(target.files || []);
      if (files.length > 0 && editor) {
        void insertCompressedImages(files, editor);
      }
    };
    input.click();
  };

  const handleApplyColor = (color: string) => {
    if (!editor) return;
    applyToAllSelections(editor, (chain) =>
      chain.setMark('textStyle', { benitoStyle: null }).setColor(color)
    );
    setLastColor(color);
    localStorage.setItem('lastColor', color);
  };

  const handleApplyBenitoStyle = (styleClass: string) => {
    if (!editor) return;
    applyToAllSelections(editor, (chain) =>
      chain.unsetColor().setMark('textStyle', { benitoStyle: styleClass })
    );
    setLastStyleClass(styleClass);
    localStorage.setItem('lastStyleClass', styleClass);
  };

  const handleApplyFontSize = (size: string) => {
    if (!editor) return;
    applyToAllSelections(editor, (chain) => chain.setMark('textStyle', { fontSize: size }));
    setLastSize(size);
    localStorage.setItem('lastSize', size);
  };

  const handleClearFormatting = () => {
    if (!editor) return;
    applyToAllSelections(editor, (chain) => chain.unsetAllMarks().clearNodes());
  };

  const handleTogglePinClick = () => {
    const next = !isPinned;
    setIsPinned(next);
    if (noteIdRef.current && onTogglePin) {
      onTogglePin(noteIdRef.current);
    } else {
      isDirtyRef.current = true;
      setIsDirty(true);
    }
  };

  const togglePopover = (target: ActivePopover) => {
    setActivePopover((prev) => (prev === target ? 'none' : target));
  };

  const filteredStyles = useMemo(() => {
    const q = styleFilter.trim().toLowerCase();
    return MODERN_STYLES.filter((s) => {
      if (styleCategory !== 'all' && s.category !== styleCategory) return false;
      if (q && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [styleCategory, styleFilter]);

  const activeGroupName = useMemo(() => {
    if (!selectedGroupId) return null;
    return groups.find((g) => g.id === selectedGroupId)?.name || null;
  }, [groups, selectedGroupId]);

  const lastStylePreview = lastStyleClass ? MODERN_STYLE_MAP[lastStyleClass]?.style : undefined;

  if (!editor) return null;

  const btnCls = (active: boolean) =>
    `shrink-0 p-2 rounded-lg transition-colors cursor-pointer ${
      active
        ? 'bg-orange-accent/20 text-orange-accent border border-orange-accent/40'
        : 'text-gray-300 hover:bg-white/10 hover:text-white border border-transparent'
    }`;

  return (
    <div className="fixed inset-0 h-[100dvh] z-[9999] flex flex-col bg-matte-black animate-in fade-in slide-in-from-bottom-4 duration-200">
      {/* Composable CSS rules for all 50 BENITO text styles */}
      <style>{MODERN_STYLES_CSS}</style>

      {/* Sticky Responsive Header & Toolbar */}
      <div className="relative sticky top-0 border-b border-white/10 bg-matte-gray/95 backdrop-blur-xl z-30 pt-safe">
        <div
          className="flex items-center gap-1 px-2 sm:px-4 py-2 overflow-x-auto no-scrollbar sm:flex-wrap max-w-6xl mx-auto"
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).tagName !== 'INPUT') {
              e.preventDefault();
            }
          }}
        >
          {/* Close */}
          <button
            onClick={() => void handleClose()}
            className="shrink-0 p-2 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white cursor-pointer"
            title="Закрити (з автозбереженням)"
          >
            <X size={19} />
          </button>

          {/* Undo / Redo */}
          <button
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editorState?.canUndo}
            className="shrink-0 p-2 rounded-lg text-gray-300 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Скасувати (Ctrl+Z)"
          >
            <Undo2 size={17} />
          </button>
          <button
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editorState?.canRedo}
            className="shrink-0 p-2 rounded-lg text-gray-300 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Повторити (Ctrl+Y)"
          >
            <Redo2 size={17} />
          </button>

          <div className="shrink-0 h-5 w-px bg-white/10 mx-1" />

          {/* Inline Marks */}
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleBold())}
            className={btnCls(Boolean(editorState?.isBold))}
            title="Жирний (Ctrl+B)"
          >
            <Bold size={17} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleItalic())}
            className={btnCls(Boolean(editorState?.isItalic))}
            title="Курсив (Ctrl+I)"
          >
            <Italic size={17} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleUnderline())}
            className={btnCls(Boolean(editorState?.isUnderline))}
            title="Підкреслений (Ctrl+U)"
          >
            <UnderlineIcon size={17} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleStrike())}
            className={btnCls(Boolean(editorState?.isStrike))}
            title="Закреслений"
          >
            <Strikethrough size={17} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleCode())}
            className={btnCls(Boolean(editorState?.isCode))}
            title="Код"
          >
            <Code size={17} />
          </button>

          <div className="shrink-0 h-5 w-px bg-white/10 mx-1" />

          {/* Headings */}
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleHeading({ level: 1 }))}
            className={btnCls(editorState?.headingLevel === 1)}
            title="Заголовок H1"
          >
            <Heading1 size={17} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleHeading({ level: 2 }))}
            className={btnCls(editorState?.headingLevel === 2)}
            title="Заголовок H2"
          >
            <Heading2 size={17} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleHeading({ level: 3 }))}
            className={btnCls(editorState?.headingLevel === 3)}
            title="Заголовок H3"
          >
            <Heading3 size={17} />
          </button>

          <div className="shrink-0 h-5 w-px bg-white/10 mx-1" />

          {/* Lists, Checklist, Quote */}
          <button
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnCls(Boolean(editorState?.isBulletList))}
            title="Маркований список"
          >
            <List size={17} />
          </button>
          <button
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnCls(Boolean(editorState?.isOrderedList))}
            title="Нумерований список"
          >
            <ListOrdered size={17} />
          </button>
          <button
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={btnCls(Boolean(editorState?.isTaskList))}
            title="Чекліст (завдання)"
          >
            <CheckSquare size={17} />
          </button>
          <button
            onClick={() => (editor.chain().focus() as any).toggleBlockquote().run()}
            className={btnCls(Boolean(editorState?.isBlockquote))}
            title="Цитата"
          >
            <Quote size={17} />
          </button>

          <div className="shrink-0 h-5 w-px bg-white/10 mx-1" />

          {/* Alignment */}
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.setTextAlign('left'))}
            className={btnCls(editorState?.textAlign === 'left')}
            title="По лівому краю"
          >
            <AlignLeft size={16} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.setTextAlign('center'))}
            className={btnCls(editorState?.textAlign === 'center')}
            title="По центру"
          >
            <AlignCenter size={16} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.setTextAlign('right'))}
            className={btnCls(editorState?.textAlign === 'right')}
            title="По правому краю"
          >
            <AlignRight size={16} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.setTextAlign('justify'))}
            className={btnCls(editorState?.textAlign === 'justify')}
            title="По ширині"
          >
            <AlignJustify size={16} />
          </button>

          <div className="shrink-0 h-5 w-px bg-white/10 mx-1" />

          {/* Color Split Button */}
          <div className="shrink-0 flex flex-col items-center">
            <button
              onClick={() => handleApplyColor(lastColor)}
              className="p-1.5 hover:bg-white/10 rounded-t-md text-gray-400 transition-colors cursor-pointer"
              title={`Застосувати колір: ${lastColor}`}
            >
              <Palette size={17} style={{ color: lastColor }} />
            </button>
            <button
              onClick={() => togglePopover('color')}
              className={`w-full flex justify-center py-0.5 rounded-b-md hover:bg-white/10 transition-colors cursor-pointer ${
                activePopover === 'color' ? 'text-orange-accent bg-orange-accent/15' : 'text-gray-500'
              }`}
              title="Вибрати колір"
            >
              <ChevronDown size={10} />
            </button>
          </div>

          {/* Modern Styles Split Button */}
          <div className="shrink-0 flex flex-col items-center">
            <button
              onClick={() => {
                if (lastStyleClass) handleApplyBenitoStyle(lastStyleClass);
                else togglePopover('style');
              }}
              className="p-1.5 hover:bg-white/10 rounded-t-md text-gray-400 transition-colors cursor-pointer"
              title="Застосувати останній стиль тексту"
            >
              <Type size={17} style={lastStylePreview ? parseStyleString(lastStylePreview) : {}} />
            </button>
            <button
              onClick={() => togglePopover('style')}
              className={`w-full flex justify-center py-0.5 rounded-b-md hover:bg-white/10 transition-colors cursor-pointer ${
                activePopover === 'style' ? 'text-orange-accent bg-orange-accent/15' : 'text-gray-500'
              }`}
              title="Каталог стилів тексту"
            >
              <ChevronDown size={10} />
            </button>
          </div>

          {/* Font Size Split Button */}
          <div className="shrink-0 flex flex-col items-center">
            <button
              onClick={() => handleApplyFontSize(lastSize)}
              className="p-1.5 hover:bg-white/10 rounded-t-md text-gray-300 transition-colors cursor-pointer min-w-[26px] text-center"
              title={`Застосувати розмір: ${lastSize}`}
            >
              <span className="text-[10px] font-mono font-bold">{lastSize.replace('px', '')}</span>
            </button>
            <button
              onClick={() => togglePopover('size')}
              className={`w-full flex justify-center py-0.5 rounded-b-md hover:bg-white/10 transition-colors cursor-pointer ${
                activePopover === 'size' ? 'text-orange-accent bg-orange-accent/15' : 'text-gray-500'
              }`}
              title="Розмір шрифту"
            >
              <ChevronDown size={10} />
            </button>
          </div>

          {/* Clear Formatting */}
          <button
            onClick={handleClearFormatting}
            className="shrink-0 p-2 rounded-lg text-gray-400 hover:bg-white/10 hover:text-orange-accent transition-colors cursor-pointer"
            title="Очистити форматування"
          >
            <RemoveFormatting size={17} />
          </button>

          <div className="shrink-0 h-5 w-px bg-white/10 mx-1" />

          {/* Image Upload */}
          <button
            onClick={handlePickImage}
            className="shrink-0 p-2 hover:bg-white/10 rounded-lg text-gray-300 hover:text-orange-accent cursor-pointer"
            title="Додати зображення (або Ctrl+V / перетягніть файл)"
          >
            <ImageIcon size={17} />
          </button>

          {/* In-Note Search (Ctrl+F) */}
          <button
            onClick={() => {
              setActivePopover('none');
              setShowSearch((prev) => {
                const next = !prev;
                if (next) setTimeout(() => searchInputRef.current?.focus(), 30);
                return next;
              });
            }}
            className={btnCls(showSearch)}
            title="Пошук у нотатці (Ctrl+F)"
          >
            <Search size={17} />
          </button>

          {/* Spellcheck Toggle */}
          <button
            onClick={() => setSpellcheckEnabled((prev) => !prev)}
            className={btnCls(spellcheckEnabled)}
            title={spellcheckEnabled ? 'Перевірка орфографії: Увімк.' : 'Перевірка орфографії: Вимк.'}
          >
            <SpellCheck size={17} />
          </button>

          {/* Group Picker Trigger */}
          <button
            onClick={() => togglePopover('group')}
            className={`shrink-0 p-2 rounded-lg flex items-center gap-1.5 cursor-pointer border transition-colors ${
              activeGroupName
                ? 'text-orange-accent bg-orange-accent/10 border-orange-accent/30'
                : 'text-gray-400 hover:bg-white/10 border-transparent'
            }`}
            title="Категорія нотатки"
          >
            <Tag size={16} />
            {activeGroupName && (
              <span className="text-[11px] font-bold uppercase tracking-wider truncate max-w-[85px]">
                {activeGroupName}
              </span>
            )}
          </button>

          {/* Pin Toggle */}
          <button
            onClick={handleTogglePinClick}
            className={btnCls(isPinned)}
            title={isPinned ? 'Відкріпити нотатку' : 'Закріпити зверху списку'}
          >
            <Pin size={16} className={isPinned ? 'fill-orange-accent/35' : ''} />
          </button>

          {/* Multi-Selection Active Counter Badge */}
          {(editorState?.multiSelectionCount ?? 0) > 1 && (
            <button
              onClick={() => clearMultiSelections(editor)}
              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-accent/20 border border-orange-accent/50 text-orange-accent text-[10px] font-mono font-bold uppercase cursor-pointer hover:bg-orange-accent/30"
              title="Очистити мульти-виділення (Esc)"
            >
              <Layers size={12} />
              <span>{editorState?.multiSelectionCount} фрагм.</span>
              <X size={11} />
            </button>
          )}

          <div className="flex-grow min-w-[6px]" />

          {noteIdRef.current && onDelete && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="shrink-0 p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors cursor-pointer"
              title="Видалити нотатку"
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>

        {/* Floating Overlay Popovers (position: absolute — ZERO layout jump!) */}
        {activePopover !== 'none' && (
          <div className="absolute top-full left-0 right-0 z-50 px-3 pt-2 pointer-events-none flex justify-center">
            {activePopover === 'color' && (
              <div className="pointer-events-auto p-4 matte-card w-full max-w-xs border-orange-accent/25 shadow-[0_20px_50px_rgba(0,0,0,0.85)] animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] uppercase tracking-[0.2em] font-black text-gray-400">
                    Колір тексту
                  </span>
                  <button
                    onClick={() => setActivePopover('none')}
                    className="text-gray-500 hover:text-gray-200 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-2.5">
                  {COLOR_SWATCHES.map((color) => (
                    <button
                      key={color}
                      onClick={() => {
                        handleApplyColor(color);
                        setActivePopover('none');
                      }}
                      className={`w-9 h-9 rounded-full border transition-transform hover:scale-110 shadow-inner cursor-pointer ${
                        lastColor === color ? 'border-white ring-2 ring-orange-accent/70' : 'border-white/15'
                      }`}
                      style={{ backgroundColor: color }}
                      title={color}
                    />
                  ))}
                </div>
                <button
                  onClick={() => {
                    applyToAllSelections(editor, (c) => c.unsetColor());
                    setActivePopover('none');
                  }}
                  className="w-full mt-4 text-[10px] uppercase tracking-widest font-black py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors text-gray-300 cursor-pointer"
                >
                  Скинути колір
                </button>
              </div>
            )}

            {activePopover === 'style' && (
              <div className="pointer-events-auto w-full max-w-md matte-card border-orange-accent/25 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="p-3 bg-white/[0.04] border-b border-white/10 flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-[0.2em] font-black text-gray-300">
                    Стилі тексту ({filteredStyles.length})
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        applyToAllSelections(editor, (c) =>
                          c.setMark('textStyle', { benitoStyle: null })
                        );
                        setActivePopover('none');
                      }}
                      className="text-[10px] uppercase tracking-wider font-bold text-orange-accent hover:underline cursor-pointer"
                    >
                      Скинути стиль
                    </button>
                    <button
                      onClick={() => setActivePopover('none')}
                      className="text-gray-500 hover:text-gray-200 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Search + Category Pills */}
                <div className="p-2.5 border-b border-white/5 space-y-2 bg-black/30">
                  <input
                    type="text"
                    value={styleFilter}
                    onChange={(e) => setStyleFilter(e.target.value)}
                    placeholder="Фільтр стилів..."
                    className="w-full bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-orange-accent/50"
                  />
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {MODERN_STYLE_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        onClick={() => setStyleCategory(cat.id)}
                        className={`shrink-0 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          styleCategory === cat.id
                            ? 'bg-orange-accent text-black'
                            : 'bg-white/5 text-gray-400 hover:text-gray-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-[42vh] overflow-y-auto custom-scrollbar divide-y divide-white/5">
                  {filteredStyles.map((style, idx) => (
                    <button
                      key={style.class}
                      onClick={() => {
                        handleApplyBenitoStyle(style.class);
                        setActivePopover('none');
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-white/5 transition-all group flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-[10px] text-gray-500 font-mono mr-3 opacity-50">
                        {(idx + 1).toString().padStart(2, '0')}
                      </span>
                      <span className="flex-grow font-bold text-sm" style={parseStyleString(style.style)}>
                        {style.name}
                      </span>
                      <div
                        className={`w-1.5 h-1.5 rounded-full bg-orange-accent transition-opacity ${
                          lastStyleClass === style.class ? 'opacity-100' : 'opacity-0 group-hover:opacity-80'
                        }`}
                      />
                    </button>
                  ))}
                  {filteredStyles.length === 0 && (
                    <div className="p-6 text-center text-xs text-gray-500">
                      Стилів за запитом не знайдено
                    </div>
                  )}
                </div>
              </div>
            )}

            {activePopover === 'size' && (
              <div className="pointer-events-auto w-full max-w-[200px] matte-card border-orange-accent/25 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="p-2.5 bg-white/[0.04] border-b border-white/10 flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-[0.2em] font-black text-gray-400">
                    Розмір
                  </span>
                  <button
                    onClick={() => {
                      applyToAllSelections(editor, (c) => c.setMark('textStyle', { fontSize: null }));
                      setActivePopover('none');
                    }}
                    className="text-[9px] uppercase font-bold text-orange-accent hover:underline cursor-pointer"
                  >
                    Скинути
                  </button>
                </div>
                <div className="max-h-[260px] overflow-y-auto custom-scrollbar">
                  {FONT_SIZES.map((size) => (
                    <button
                      key={size}
                      onClick={() => {
                        handleApplyFontSize(size);
                        setActivePopover('none');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-white/5 text-sm font-mono flex items-center justify-between cursor-pointer ${
                        lastSize === size ? 'text-orange-accent font-bold' : 'text-gray-300'
                      }`}
                    >
                      <span>{size}</span>
                      {lastSize === size && <Check size={13} />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activePopover === 'group' && (
              <div className="pointer-events-auto w-full max-w-[240px] matte-card border-orange-accent/25 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="p-2.5 bg-white/[0.04] border-b border-white/10 text-[10px] uppercase tracking-[0.2em] font-black text-gray-400">
                  Категорія нотатки
                </div>
                <div className="max-h-[260px] overflow-y-auto custom-scrollbar">
                  <button
                    onClick={() => {
                      setSelectedGroupId(undefined);
                      isDirtyRef.current = true;
                      setIsDirty(true);
                      setActivePopover('none');
                    }}
                    className={`w-full px-3 py-2.5 text-left hover:bg-white/5 text-sm border-b border-white/5 flex items-center justify-between cursor-pointer ${
                      !selectedGroupId ? 'text-orange-accent font-bold' : 'text-gray-300'
                    }`}
                  >
                    <span>Без категорії</span>
                    {!selectedGroupId && <Check size={14} />}
                  </button>
                  {groups.map((group) => (
                    <button
                      key={group.id}
                      onClick={() => {
                        setSelectedGroupId(group.id);
                        isDirtyRef.current = true;
                        setIsDirty(true);
                        setActivePopover('none');
                      }}
                      className={`w-full px-3 py-2.5 text-left hover:bg-white/5 text-sm flex items-center justify-between cursor-pointer ${
                        selectedGroupId === group.id ? 'text-orange-accent font-bold' : 'text-gray-300'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Tag size={13} />
                        <span className="truncate">{group.name}</span>
                      </span>
                      {selectedGroupId === group.id && <Check size={14} />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Floating In-Note Search Bar (Ctrl+F) */}
        {showSearch && (
          <div className="absolute top-full left-0 right-0 z-40 px-3 pt-2 pointer-events-none flex justify-center">
            <div className="pointer-events-auto matte-card px-3 py-2 w-full max-w-md border-orange-accent/35 shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
              <Search size={15} className="text-orange-accent shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchMatchInfo.total > 0) {
                    e.preventDefault();
                    const delta = e.shiftKey ? -1 : 1;
                    const nextIdx = (searchMatchInfo.active - 1 + delta + searchMatchInfo.total) % searchMatchInfo.total;
                    jumpToSearchMatch(searchQuery, nextIdx);
                  }
                  if (e.key === 'Escape') {
                    setShowSearch(false);
                  }
                }}
                placeholder="Знайти в нотатці..."
                className="flex-grow bg-transparent text-sm text-gray-100 placeholder:text-gray-600 focus:outline-none min-w-0"
              />
              <span className="text-[10px] font-mono text-gray-400 shrink-0 px-1">
                {searchQuery.trim()
                  ? `${searchMatchInfo.active}/${searchMatchInfo.total}`
                  : '0/0'}
              </span>
              <button
                onClick={() => {
                  if (searchMatchInfo.total > 0) {
                    const prevIdx = (searchMatchInfo.active - 2 + searchMatchInfo.total) % searchMatchInfo.total;
                    jumpToSearchMatch(searchQuery, prevIdx);
                  }
                }}
                disabled={searchMatchInfo.total === 0}
                className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white disabled:opacity-30 cursor-pointer"
                title="Попередній збіг"
              >
                <ChevronUp size={15} />
              </button>
              <button
                onClick={() => {
                  if (searchMatchInfo.total > 0) {
                    const nextIdx = searchMatchInfo.active % searchMatchInfo.total;
                    jumpToSearchMatch(searchQuery, nextIdx);
                  }
                }}
                disabled={searchMatchInfo.total === 0}
                className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white disabled:opacity-30 cursor-pointer"
                title="Наступний збіг"
              >
                <ChevronDown size={15} />
              </button>
              <button
                onClick={() => setShowSearch(false)}
                className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
                title="Закрити пошук"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Context Bubble Menu on Text Selection */}
      {bubblePos && (
        <div
          style={{ top: bubblePos.top, left: bubblePos.left }}
          onMouseDown={(e) => e.preventDefault()}
          className="fixed -translate-x-1/2 z-[60] luxury-dock px-1.5 py-1 rounded-xl flex items-center gap-0.5 border-orange-accent/35 animate-in fade-in zoom-in-95 duration-100"
        >
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleBold())}
            className={`p-1.5 rounded-lg cursor-pointer ${editorState?.isBold ? 'bg-orange-accent text-black' : 'text-gray-300 hover:bg-white/10'}`}
            title="Жирний"
          >
            <Bold size={14} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleItalic())}
            className={`p-1.5 rounded-lg cursor-pointer ${editorState?.isItalic ? 'bg-orange-accent text-black' : 'text-gray-300 hover:bg-white/10'}`}
            title="Курсив"
          >
            <Italic size={14} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleUnderline())}
            className={`p-1.5 rounded-lg cursor-pointer ${editorState?.isUnderline ? 'bg-orange-accent text-black' : 'text-gray-300 hover:bg-white/10'}`}
            title="Підкреслений"
          >
            <UnderlineIcon size={14} />
          </button>
          <button
            onClick={() => applyToAllSelections(editor, (c) => c.toggleStrike())}
            className={`p-1.5 rounded-lg cursor-pointer ${editorState?.isStrike ? 'bg-orange-accent text-black' : 'text-gray-300 hover:bg-white/10'}`}
            title="Закреслений"
          >
            <Strikethrough size={14} />
          </button>
          <button
            onClick={() => handleApplyColor(lastColor)}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            title={`Колір (${lastColor})`}
          >
            <Palette size={14} style={{ color: lastColor }} />
          </button>
          <div className="w-px h-4 bg-white/10 mx-0.5" />
          <button
            onClick={() => void handleCopySelection()}
            className={`p-1.5 rounded-lg cursor-pointer ${
              bubbleCopied ? 'text-emerald-400 bg-emerald-500/20' : 'text-gray-300 hover:bg-white/10 hover:text-orange-accent'
            }`}
            title="Копіювати виділене"
          >
            {bubbleCopied ? <Check size={14} /> : <Copy size={14} />}
          </button>
          <button
            onClick={handleClearFormatting}
            className="p-1.5 rounded-lg text-gray-400 hover:bg-white/10 hover:text-orange-accent cursor-pointer"
            title="Очистити стиль"
          >
            <RemoveFormatting size={14} />
          </button>
        </div>
      )}

      {/* Selected Image Floating Quick-Remove Bar (essential on touch devices) */}
      {editorState?.isImageSelected && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[55] luxury-dock px-3 py-1.5 rounded-xl border-red-500/40 flex items-center gap-2 animate-in fade-in zoom-in-95 duration-100">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-300">
            Зображення вибрано
          </span>
          <button
            onClick={() => editor.chain().focus().deleteSelection().run()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 border border-red-500/40 text-red-300 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
          >
            <Trash2 size={12} />
            <span>Видалити</span>
          </button>
        </div>
      )}

      {/* Image Compression Indicator */}
      {isCompressingImage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[55] px-3.5 py-1.5 rounded-xl bg-matte-black/95 border border-orange-accent/50 text-orange-accent text-xs font-bold shadow-xl">
          Оптимізація зображення...
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="matte-card p-8 max-w-sm w-full border-red-500/20 shadow-[0_0_50px_rgba(239,68,68,0.1)]">
            <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <Trash2 size={32} className="text-red-500" />
            </div>
            <h3 className="text-xl font-bold text-center mb-2">Видалити нотатку?</h3>
            <p className="text-gray-400 text-center text-sm mb-8">
              Цю дію неможливо скасувати. Ви впевнені?
            </p>
            <div className="flex gap-4">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-3 bg-white/5 hover:bg-white/10 rounded-lg font-bold transition-colors cursor-pointer"
              >
                Скасувати
              </button>
              <button
                onClick={() => {
                  if (noteIdRef.current && onDelete) {
                    onDelete(noteIdRef.current);
                  }
                  setShowDeleteConfirm(false);
                }}
                className="flex-1 py-3 bg-red-500 hover:bg-red-600 text-white rounded-lg font-bold transition-colors shadow-lg shadow-red-500/20 cursor-pointer"
              >
                Видалити
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Editor Scrollable Canvas */}
      <div
        ref={scrollContainerRef}
        className="flex-grow overflow-y-auto bg-matte-black/50 pb-36 custom-scrollbar"
        onClick={() => {
          if (activePopover !== 'none') setActivePopover('none');
        }}
        onCopy={registerCopyActivity}
      >
        <div className="max-w-4xl mx-auto">
          {/* Dedicated Note Title Input */}
          <div className="px-4 md:px-8 pt-5 pb-1">
            <input
              type="text"
              value={titleInput}
              onChange={(e) => {
                setTitleInput(e.target.value);
                isDirtyRef.current = true;
                setIsDirty(true);
                setSaveStatus('idle');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  editor.commands.focus('start');
                }
              }}
              placeholder="Заголовок нотатки..."
              className="w-full bg-transparent text-2xl sm:text-3xl font-black tracking-tight text-gray-100 placeholder:text-gray-700 focus:outline-none"
            />
            <div className="h-px w-full bg-gradient-to-r from-orange-accent/35 via-white/10 to-transparent mt-3" />
          </div>

          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Bottom-Left Subtle Telemetry Status Pill */}
      <div className="fixed bottom-safe-dock left-4 sm:left-8 z-40 hidden sm:flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-matte-black/80 border border-white/10 backdrop-blur-md text-[10px] font-mono text-gray-400 select-none">
        <span>{readingStats.words} сл.</span>
        <span className="opacity-30">•</span>
        <span>{readingStats.chars} симв.</span>
        {readingStats.readMinutes > 0 && (
          <>
            <span className="opacity-30">•</span>
            <span>~{readingStats.readMinutes} хв</span>
          </>
        )}
        <span className="opacity-30">•</span>
        <span
          className={
            saveStatus === 'saving'
              ? 'text-amber-300'
              : isDirty
              ? 'text-orange-accent'
              : 'text-emerald-400'
          }
        >
          {saveStatus === 'saving'
            ? 'Збереження...'
            : isDirty
            ? 'Є зміни'
            : 'Збережено'}
        </span>
      </div>

      {/* Compact Studio Action Dock */}
      <div className="fixed bottom-safe-dock right-4 sm:right-8 z-50">
        {activePopover === 'export' && (
          <div className="absolute bottom-full right-0 mb-2 w-44 matte-card border-orange-accent/35 shadow-[0_14px_38px_rgba(0,0,0,0.85)] overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
            <button
              onClick={handleExportMarkdown}
              className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-gray-200 hover:bg-white/10 hover:text-orange-accent flex items-center gap-2 border-b border-white/5 cursor-pointer"
            >
              <FileCode size={14} className="text-orange-accent" />
              <span>Експорт у .md</span>
            </button>
            <button
              onClick={handleExportTxt}
              className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-gray-200 hover:bg-white/10 hover:text-orange-accent flex items-center gap-2 cursor-pointer"
            >
              <FileText size={14} className="text-orange-accent" />
              <span>Експорт у .txt</span>
            </button>
          </div>
        )}

        <div className="luxury-dock px-3 py-2 rounded-2xl flex items-center gap-2">
          <button
            onClick={() => togglePopover('export')}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              activePopover === 'export'
                ? 'bg-orange-accent/20 border-orange-accent/50 text-orange-accent'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-orange-accent'
            }`}
            title="Експортувати (.md / .txt)"
          >
            <Download size={18} />
          </button>
          <button
            onClick={() => void handleCopyAll()}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              copied
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-orange-accent'
            }`}
            title="Копіювати весь текст"
          >
            {copied ? <Check size={18} /> : <Copy size={18} />}
          </button>
          <button
            onClick={() => void performSave(false)}
            className={`px-4 h-10 sm:h-11 rounded-xl flex items-center justify-center gap-1.5 font-bold text-xs uppercase tracking-wider transition-all active:scale-95 cursor-pointer ${
              saveStatus === 'saved' && !isDirty
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                : 'bg-gradient-to-br from-[#ffa233] via-[#ff6b00] to-[#d94e00] text-black shadow-[0_6px_20px_rgba(255,107,0,0.35)]'
            }`}
            title="Зберегти нотатку (Ctrl+S)"
          >
            {saveStatus === 'saved' && !isDirty ? <Check size={16} /> : <Save size={16} />}
            <span>
              {saveStatus === 'saving'
                ? '...'
                : saveStatus === 'saved' && !isDirty
                ? 'Збережено'
                : 'Зберегти'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default NoteEditor;
