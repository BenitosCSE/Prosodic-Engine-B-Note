export type ModernStyleCategory =
  | 'neon'
  | 'gradient'
  | 'metallic'
  | 'minimal'
  | 'retro'
  | 'graphic'
  | 'moody'
  | 'soft';

export interface ModernStyle {
  name: string;
  class: string;
  category: ModernStyleCategory;
  style: string;
}

export const MODERN_STYLE_CATEGORIES: { id: 'all' | ModernStyleCategory; label: string }[] = [
  { id: 'all', label: 'Усі' },
  { id: 'neon', label: 'Неон' },
  { id: 'gradient', label: 'Градієнт' },
  { id: 'metallic', label: 'Метал' },
  { id: 'minimal', label: 'Мінімал' },
  { id: 'retro', label: 'Ретро' },
  { id: 'graphic', label: 'Арт' },
  { id: 'moody', label: 'Темні' },
  { id: 'soft', label: 'М’які' },
];

export const MODERN_STYLES: ModernStyle[] = [
  // NEON & GLOW
  { name: 'Neon Orange', class: 'style-neon-orange', category: 'neon', style: 'color: #ff6b00; text-shadow: 0 0 6px rgba(255,107,0,0.85), 0 0 14px rgba(255,107,0,0.45);' },
  { name: 'Neon Blue', class: 'style-neon-blue', category: 'neon', style: 'color: #00f2ff; text-shadow: 0 0 6px rgba(0,242,255,0.85), 0 0 14px rgba(0,242,255,0.4);' },
  { name: 'Neon Pink', class: 'style-neon-pink', category: 'neon', style: 'color: #ff3df5; text-shadow: 0 0 6px rgba(255,61,245,0.85), 0 0 14px rgba(255,61,245,0.4);' },
  { name: 'Neon Green', class: 'style-neon-green', category: 'neon', style: 'color: #22ff66; text-shadow: 0 0 6px rgba(34,255,102,0.8), 0 0 14px rgba(34,255,102,0.35);' },
  { name: 'Neon Purple', class: 'style-neon-purple', category: 'neon', style: 'color: #c85bff; text-shadow: 0 0 6px rgba(200,91,255,0.85), 0 0 14px rgba(200,91,255,0.4);' },
  { name: 'Electric', class: 'style-electric', category: 'neon', style: 'color: #ffe600; text-shadow: 0 0 8px rgba(255,230,0,0.75);' },
  { name: 'Toxic', class: 'style-toxic', category: 'neon', style: 'color: #b7ff3c; text-shadow: 0 0 8px rgba(132,255,0,0.75);' },
  { name: 'Ultraviolet', class: 'style-ultraviolet', category: 'neon', style: 'color: #b77cff; text-shadow: 0 0 12px rgba(188,19,254,0.85);' },

  // GRADIENTS
  { name: 'Benito Flame', class: 'style-fire', category: 'gradient', style: 'background: linear-gradient(95deg, #ff6b00, #ffb340, #ffd280); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Sunset', class: 'style-sunset', category: 'gradient', style: 'background: linear-gradient(to right, #ff5f3d, #f03888); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Ocean', class: 'style-ocean', category: 'gradient', style: 'background: linear-gradient(to right, #38bdf8, #81e6ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Forest', class: 'style-forest', category: 'gradient', style: 'background: linear-gradient(to right, #20c997, #5ef29d); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Royal', class: 'style-royal', category: 'gradient', style: 'background: linear-gradient(to right, #60a5fa, #a5b4fc); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Lush', class: 'style-lush', category: 'gradient', style: 'background: linear-gradient(to right, #74d14c, #c5f784); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Frost', class: 'style-frost', category: 'gradient', style: 'background: linear-gradient(to right, #38e8ff, #60a5fa); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Mauve', class: 'style-mauve', category: 'gradient', style: 'background: linear-gradient(to right, #c084fc, #f0abfc); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Deep Sea', class: 'style-deep-sea', category: 'gradient', style: 'background: linear-gradient(to right, #5eead4, #38bdf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Peach', class: 'style-peach', category: 'gradient', style: 'background: linear-gradient(to right, #fb7185, #fde68a); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Plasma', class: 'style-plasma', category: 'gradient', style: 'background: linear-gradient(90deg, #ff4dff, #22d3ee); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Cyberpunk', class: 'style-cyberpunk', category: 'gradient', style: 'background: linear-gradient(45deg, #fde047, #f43f5e); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Candy', class: 'style-candy', category: 'gradient', style: 'background: linear-gradient(to right, #ff9a9e, #fecfef); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },

  // LUXURY & METALLIC
  { name: 'Gold', class: 'style-gold', category: 'metallic', style: 'background: linear-gradient(to bottom, #f6d365, #fff3c4, #d4a017, #fceabb); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Silver', class: 'style-silver', category: 'metallic', style: 'background: linear-gradient(to bottom, #f1f5f9, #94a3b8, #e2e8f0); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Bronze', class: 'style-bronze', category: 'metallic', style: 'background: linear-gradient(to bottom, #d97706, #ffbe6b, #b45309); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Platinum', class: 'style-platinum', category: 'metallic', style: 'background: linear-gradient(to bottom, #ffffff, #cbd5e1, #f8fafc); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Rose Gold', class: 'style-rose-gold', category: 'metallic', style: 'background: linear-gradient(to bottom, #f4a5ae, #fde2e4, #d47a86); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },

  // MODERN & MINIMAL
  { name: 'Glass', class: 'style-glass', category: 'minimal', style: 'color: rgba(255, 255, 255, 0.88); text-shadow: 0 0 8px rgba(255, 255, 255, 0.35);' },
  { name: 'Soft Shadow', class: 'style-soft-shadow', category: 'minimal', style: 'color: #f3f4f6; text-shadow: 0 2px 6px rgba(0,0,0,0.85);' },
  { name: 'Deep Shadow', class: 'style-deep-shadow', category: 'minimal', style: 'color: #ffffff; text-shadow: 0 4px 12px rgba(0,0,0,0.95);' },
  { name: 'Outline', class: 'style-outline', category: 'minimal', style: '-webkit-text-stroke: 1px #ff7b1c; color: rgba(255,107,0,0.12);' },
  { name: 'Blurry Glow', class: 'style-blurry', category: 'minimal', style: 'color: rgba(255,176,102,0.85); text-shadow: 0 0 8px rgba(255,107,0,0.75);' },

  // RETRO & VINTAGE
  { name: 'Retro Red', class: 'style-retro-red', category: 'retro', style: 'color: #ff5c5c; text-shadow: 2px 2px 0px #f59e0b;' },
  { name: '80s Synth', class: 'style-80s', category: 'retro', style: 'color: #ff4dff; text-shadow: 2px 2px 0px #00e5ff;' },
  { name: 'Vintage Paper', class: 'style-vintage', category: 'retro', style: 'color: #d6b588; font-family: Georgia, serif;' },
  { name: 'Old Computer', class: 'style-old-pc', category: 'retro', style: 'color: #4ade80; font-family: ui-monospace, monospace; text-shadow: 0 0 6px rgba(74,222,128,0.65);' },
  { name: 'Sepia', class: 'style-sepia', category: 'retro', style: 'color: #d9a066;' },

  // BOLD & GRAPHIC
  { name: 'Zebra', class: 'style-zebra', category: 'graphic', style: 'background: repeating-linear-gradient(45deg, #d1d5db, #d1d5db 6px, #ff8c33 6px, #ff8c33 12px); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Checker', class: 'style-checker', category: 'graphic', style: 'background-image: radial-gradient(#ff7b1c 30%, #ffd280 30%); background-size: 8px 8px; -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Holographic', class: 'style-holographic', category: 'graphic', style: 'background: linear-gradient(135deg, #ff7eb3, #ffd166, #4ade80, #38bdf8, #c084fc); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },
  { name: 'Rainbow', class: 'style-rainbow', category: 'graphic', style: 'background: linear-gradient(to right, #f87171, #fb923c, #facc15, #4ade80, #60a5fa, #c084fc); -webkit-background-clip: text; -webkit-text-fill-color: transparent;' },

  // DARK & MOODY (obsidian-calibrated for legibility)
  { name: 'Ghostly', class: 'style-ghostly', category: 'moody', style: 'color: rgba(229, 231, 235, 0.52); text-shadow: 0 0 6px rgba(255,255,255,0.25);' },
  { name: 'Blood', class: 'style-blood', category: 'moody', style: 'color: #ef4444; text-shadow: 0 0 8px rgba(220,38,38,0.75);' },
  { name: 'Obsidian', class: 'style-obsidian', category: 'moody', style: 'color: #9ca3af; text-shadow: 0 1px 0 rgba(255,255,255,0.25), 0 0 10px rgba(255,255,255,0.18);' },
  { name: 'Midnight', class: 'style-midnight', category: 'moody', style: 'color: #7dd3fc; text-shadow: 0 0 10px rgba(56,189,248,0.45);' },
  { name: 'Void', class: 'style-void', category: 'moody', style: 'color: #d1d5db; text-shadow: 0 0 10px rgba(255,107,0,0.35); letter-spacing: 0.06em;' },

  // SOFT & CALM
  { name: 'Cloud', class: 'style-cloud', category: 'soft', style: 'color: #f3f4f6; text-shadow: 0 0 6px rgba(255,255,255,0.35);' },
  { name: 'Lavender', class: 'style-lavender', category: 'soft', style: 'color: #ddd6fe;' },
  { name: 'Mint', class: 'style-mint', category: 'soft', style: 'color: #86efac;' },
  { name: 'Sky', class: 'style-sky', category: 'soft', style: 'color: #7dd3fc;' },
  { name: 'Sand', class: 'style-sand', category: 'soft', style: 'color: #e2c996;' },
];

export const MODERN_STYLE_MAP: Record<string, ModernStyle> = Object.fromEntries(
  MODERN_STYLES.map((s) => [s.class, s])
);

/** Build a single stylesheet string so .ProseMirror spans with data-benito-style compose cleanly with inline fontSize/color */
export const MODERN_STYLES_CSS: string = MODERN_STYLES.map(
  (s) => `.ProseMirror span.${s.class} { ${s.style} }`
).join('\n');
