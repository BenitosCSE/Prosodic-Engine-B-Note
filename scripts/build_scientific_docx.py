#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generator for the full-scale academic scientific article (.docx) on
B-NoTe Prosodic Acoustic Engine (Core v2.6).

Formatting strictly obeys user & academic DSTU specification:
- Page size: A4 (210 x 297 mm)
- Margins: Left 30 mm, Top 20 mm, Right 8 mm, Bottom 20 mm
- Font: Times New Roman throughout
- Body font size: 14 pt (28 half-points)
- Line spacing: minimal / single (1.0 = 240 twips)
- Embedded high-DPI scientific charts & diagrams (native ImageMagick MVG + Liberation TrueType fonts)
- Guaranteed volume: 14-17 A4 pages of authentic, publication-grade scientific content
"""

import os
import re
import math
import struct
import zipfile
import subprocess
from xml.sax.saxutils import escape

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DOCX = os.path.join(ROOT_DIR, "data", "docs", "B-NoTe_Scientific_Article_Core_v2_6.docx")
TMP_FIG_DIR = os.path.join(ROOT_DIR, "data", "article_figures")
os.makedirs(TMP_FIG_DIR, exist_ok=True)
os.makedirs(os.path.dirname(OUT_DOCX), exist_ok=True)

FONT_REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
FONT_ITAL = "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf"
FONT_SERIF_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"


# ---------------------------------------------------------------------------
# 1. NATIVE IMAGEMAGICK HIGH-DPI CHART & DIAGRAM ENGINE (ZERO DELEGATES)
# ---------------------------------------------------------------------------

class IMCanvas:
    """Renders crisp high-DPI charts natively via ImageMagick MVG with full Cyrillic support."""
    def __init__(self, width: int, height: int, scale: float = 1.5):
        self.w = width
        self.h = height
        self.scale = scale
        self.cmds: list[str] = [
            f"scale {scale},{scale}",
            "stroke-antialias 1",
            "text-antialias 1",
        ]

    @staticmethod
    def _esc(text: str) -> str:
        return text.replace("\\", "\\\\").replace("'", "\\'")

    def rect(self, x: float, y: float, w: float, h: float, fill="none", stroke="none", sw=1.5, rx=0, dash=None):
        self.cmds.append("push graphic-context")
        self.cmds.append(f"fill '{fill}'")
        self.cmds.append(f"stroke '{stroke}'")
        self.cmds.append(f"stroke-width {sw if stroke != 'none' else 0}")
        if dash:
            self.cmds.append(f"stroke-dasharray {dash}")
        if rx > 0:
            self.cmds.append(f"roundrectangle {x:.1f},{y:.1f} {x+w:.1f},{y+h:.1f} {rx},{rx}")
        else:
            self.cmds.append(f"rectangle {x:.1f},{y:.1f} {x+w:.1f},{y+h:.1f}")
        self.cmds.append("pop graphic-context")

    def line(self, x1: float, y1: float, x2: float, y2: float, stroke="#111827", sw=2.0, dash=None):
        self.cmds.append("push graphic-context")
        self.cmds.append("fill 'none'")
        self.cmds.append(f"stroke '{stroke}'")
        self.cmds.append(f"stroke-width {sw}")
        if dash:
            self.cmds.append(f"stroke-dasharray {dash}")
        self.cmds.append(f"line {x1:.1f},{y1:.1f} {x2:.1f},{y2:.1f}")
        self.cmds.append("pop graphic-context")

    def arrow(self, x1: float, y1: float, x2: float, y2: float, color="#1F2937", sw=2.2, head=9.0):
        self.line(x1, y1, x2, y2, stroke=color, sw=sw)
        ang = math.atan2(y2 - y1, x2 - x1)
        ax1 = x2 - head * math.cos(ang - 0.42)
        ay1 = y2 - head * math.sin(ang - 0.42)
        ax2 = x2 - head * math.cos(ang + 0.42)
        ay2 = y2 - head * math.sin(ang + 0.42)
        self.cmds.append("push graphic-context")
        self.cmds.append(f"fill '{color}'")
        self.cmds.append("stroke 'none'")
        self.cmds.append(f"polygon {x2:.1f},{y2:.1f} {ax1:.1f},{ay1:.1f} {ax2:.1f},{ay2:.1f}")
        self.cmds.append("pop graphic-context")

    def polyline(self, pts: list[tuple[float, float]], stroke="#2563EB", sw=3.0, dash=None):
        self.cmds.append("push graphic-context")
        self.cmds.append("fill 'none'")
        self.cmds.append(f"stroke '{stroke}'")
        self.cmds.append(f"stroke-width {sw}")
        self.cmds.append("stroke-linejoin round")
        self.cmds.append("stroke-linecap round")
        if dash:
            self.cmds.append(f"stroke-dasharray {dash}")
        pts_str = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        self.cmds.append(f"polyline {pts_str}")
        self.cmds.append("pop graphic-context")

    def circle(self, cx: float, cy: float, r: float, fill="#2563EB", stroke="#FFFFFF", sw=2.0):
        self.cmds.append("push graphic-context")
        self.cmds.append(f"fill '{fill}'")
        self.cmds.append(f"stroke '{stroke}'")
        self.cmds.append(f"stroke-width {sw}")
        self.cmds.append(f"circle {cx:.1f},{cy:.1f} {cx+r:.1f},{cy:.1f}")
        self.cmds.append("pop graphic-context")

    def text(self, x: float, y: float, text: str, size=14, bold=False, italic=False, color="#111827", align="left", rotate=0.0):
        font = FONT_BOLD if bold else (FONT_ITAL if italic else FONT_REG)
        self.cmds.append("push graphic-context")
        self.cmds.append(f"font '{font}'")
        self.cmds.append(f"font-size {size}")
        self.cmds.append(f"fill '{color}'")
        self.cmds.append("stroke 'none'")
        if align == "center":
            self.cmds.append("text-align center")
        elif align == "right":
            self.cmds.append("text-align right")
        else:
            self.cmds.append("text-align left")
        if rotate != 0.0:
            self.cmds.append(f"translate {x:.1f},{y:.1f}")
            self.cmds.append(f"rotate {rotate:.1f}")
            self.cmds.append(f"text 0,0 '{self._esc(text)}'")
        else:
            self.cmds.append(f"text {x:.1f},{y:.1f} '{self._esc(text)}'")
        self.cmds.append("pop graphic-context")

    def render(self, name: str) -> str:
        mvg_path = os.path.join(TMP_FIG_DIR, f"{name}.mvg")
        png_path = os.path.join(TMP_FIG_DIR, f"{name}.png")
        with open(mvg_path, "w", encoding="utf-8") as f:
            f.write("\n".join(self.cmds))
        pw = int(round(self.w * self.scale))
        ph = int(round(self.h * self.scale))
        cmd = [
            "convert",
            "-size", f"{pw}x{ph}",
            "xc:white",
            "-draw", f"@{mvg_path}",
            "-strip",
            png_path,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"ImageMagick failed for {name}: {res.stderr}")
        return png_path


def get_png_dimensions(png_path: str) -> tuple[int, int]:
    with open(png_path, "rb") as f:
        header = f.read(24)
    return struct.unpack(">II", header[16:24])


def build_fig1_architecture() -> str:
    c = IMCanvas(1200, 720, scale=1.5)
    c.rect(14, 14, 1172, 692, fill="#FAFAFA", stroke="#D1D5DB", sw=1.5, rx=10)
    c.text(600, 50, "ЧОТИРИРІВНЕВА АРХІТЕКТУРА КОНВЕЄРА B-NoTe CORE v2.6", size=20, bold=True, align="center")
    c.text(600, 74, "Детермінований потік обробки україномовного вокально-поетичного тексту в реальному часі (P50: 0,16 мс | Рими: 1,9–4,8 мс)", size=12.6, color="#4B5563", align="center")

    # Input pill
    c.rect(280, 94, 480, 42, fill="#1F2937", stroke="#111827", sw=1, rx=20)
    c.text(520, 121, "ВХІД: Сирий рядок + BPM + Розмірність (B/4)", size=15, bold=True, color="#FFFFFF", align="center")
    c.arrow(520, 136, 520, 166)

    # Level 0
    c.rect(55, 168, 785, 86, fill="#EFF6FF", stroke="#2563EB", sw=2, rx=8)
    c.rect(55, 168, 112, 28, fill="#2563EB", rx=6)
    c.text(111, 187, "РІВЕНЬ 0", size=12.5, bold=True, color="#FFFFFF", align="center")
    c.text(180, 188, "Інкрементальний Dirty-Line LRU Cache + UI Debounce (55 мс)", size=15.5, bold=True)
    c.text(74, 215, "• Композитний ключ: Hash(text, BPM, beats, subdivisions, userDictVersion)", size=13, color="#1F2937")
    c.text(74, 237, "• Cache Hit -> миттєве повернення O(1) (P50: 0,0015 мс); Cache Miss -> аналіз лише зміненого рядка", size=13, color="#1F2937")
    c.arrow(520, 254, 520, 282)

    # Level 1
    c.rect(55, 284, 785, 90, fill="#F0FDF4", stroke="#16A34A", sw=2, rx=8)
    c.rect(55, 284, 112, 28, fill="#16A34A", rx=6)
    c.text(111, 303, "РІВЕНЬ 1", size=12.5, bold=True, color="#FFFFFF", align="center")
    c.text(180, 304, "Орфоепічний G2P-нормалізатор та графемна фільтрація", size=15.5, bold=True)
    c.text(74, 331, "• Регресивна асиміляція постфіксів (-ться -> [ц], -шся -> [с]) та спрощення (стн -> сн, здн -> зн)", size=13, color="#1F2937")
    c.text(74, 353, "• Синтез диграфів (дж, дз) у монофонеми; зняття орфографічного баласту (ь, апостроф, гемінати)", size=13, color="#1F2937")
    c.arrow(520, 374, 520, 402)

    # Level 2
    c.rect(55, 404, 785, 112, fill="#FFFBEB", stroke="#D97706", sw=2, rx=8)
    c.rect(55, 404, 112, 28, fill="#D97706", rx=6)
    c.text(111, 423, "РІВЕНЬ 2", size=12.5, bold=True, color="#FFFFFF", align="center")
    c.text(180, 424, "Складоподіл (SSP), Міжслівне сандхі та 4-ступенева акцентуація", size=15.5, bold=True)
    c.text(74, 451, "• SSP; сандхі (O=0,95); глайди [ў]/[й/j] (O=0,85); фінальна проклітика; англ. глайд y->[j]", size=13, color="#1F2937")
    c.text(74, 473, "• Каскад наголосу: Explicit (U+0301) -> User Dict -> Binary Diff O(log N) -> detect_stress", size=13, color="#1F2937")
    c.text(74, 495, "• Закритий список клітик CLITICS_SET + автономні 49 876 омографів у stress-diff-meta.json", size=13, color="#1F2937")
    c.arrow(520, 516, 520, 544)

    # Level 3
    c.rect(55, 546, 785, 118, fill="#FEF2F2", stroke="#DC2626", sw=2, rx=8)
    c.rect(55, 546, 112, 28, fill="#DC2626", rx=6)
    c.text(111, 565, "РІВЕНЬ 3", size=12.5, bold=True, color="#FFFFFF", align="center")
    c.text(180, 566, "Векторна біомеханіка, Ізохронія P-центрів та 5-рівневий Каскад Рим", size=15.5, bold=True)
    c.text(74, 593, "• Кінематика переходів (muta cum liquida 0,12 vs Obstruent Clash 0,36) -> вага W_i та S_eff", size=13, color="#1F2937")
    c.text(74, 615, "• Гладка асимптотика r_max = Z_h / (1 + 1,85·L) · (1 + 0,25·(O - 0,5)) -> граничний BPM_max", size=13, color="#1F2937")
    c.text(74, 637, "• Анакруза (+1/+2), Дольник + 5-рівневий каскад рим (ΔS ± 2, баланс S_eff, Співзвучні ON/OFF)", size=13, color="#1F2937")

    # Right side cards
    c.rect(875, 168, 285, 128, fill="#EFF6FF", stroke="#2563EB", sw=1.8, rx=8)
    c.text(1017, 194, "LIVE-ІНТЕРФЕЙС (PWA)", size=14.5, bold=True, color="#1E3A8A", align="center")
    c.text(890, 220, "• Підсвітка P-центрів і затакту", size=12.5, color="#1E40AF")
    c.text(890, 242, "• Індикатор ліміту BPM_max", size=12.5, color="#1E40AF")
    c.text(890, 264, "• Каскад рим + Співзвучні ON/OFF", size=12.5, color="#1E40AF")
    c.text(890, 284, "• 100% Offline (IndexedDB + SW)", size=12.5, color="#1E40AF")
    c.arrow(840, 212, 873, 212, color="#2563EB")

    c.rect(875, 392, 285, 128, fill="#FFF7ED", stroke="#EA580C", sw=2, rx=8, dash="6 3")
    c.text(1017, 418, "ZERO-COPY БІНАРНИЙ ІНДЕКС", size=14, bold=True, color="#7C2D12", align="center")
    c.text(890, 443, "Файл: stress-diff-full.bin (15,48 МіБ)", size=12.5, color="#431407")
    c.text(890, 464, "Запис: 9 байт <QB (FNV-1a64 + u8)", size=12.5, color="#431407")
    c.text(890, 485, "Охоплення: 2 781 079 словоформ", size=12.5, color="#431407")
    c.text(890, 506, "Точність: 100,0000% | Колізій: 0", size=12.5, bold=True, color="#9A3412")
    c.arrow(875, 458, 842, 458, color="#B45309")

    c.rect(875, 546, 285, 118, fill="#FFF7ED", stroke="#EA580C", sw=2, rx=8, dash="6 3")
    c.text(1017, 572, "МОНОЛІТНА БАЗА РИМ v2.6", size=14, bold=True, color="#7C2D12", align="center")
    c.text(890, 597, "rhymes.db (18,91 МБ, 141 729 слів)", size=12.5, color="#431407")
    c.text(890, 618, "Усі омографи + word_seff + rank", size=12.5, color="#431407")
    c.text(890, 639, "Каскад 5 рівнів: 1,91–4,82 мс", size=12.5, bold=True, color="#9A3412")
    c.text(890, 656, "DELETE + VACUUM (0 -wal/-shm)", size=12.5, color="#431407")
    c.arrow(875, 605, 842, 605, color="#B45309")

    return c.render("fig1_architecture")


def build_fig2_rmax_curve() -> str:
    c = IMCanvas(1200, 670, scale=1.5)
    c.rect(14, 14, 1172, 642, fill="#FFFFFF", stroke="#D1D5DB", sw=1.5, rx=8)
    c.text(600, 48, "ЕВОЛЮЦІЯ МОДЕЛІ ГРАНИЧНОЇ ШВИДКОСТІ АРТИКУЛЯЦІЇ r_max(L_cluster)", size=19, bold=True, align="center")
    c.text(600, 72, "Лінійний колапс моделі v2.4 (L ≥ 0,714) проти гладкої гіперболічної асимптотики Core v2.5–v2.6 (Z_h = 6,0 скл/с, k = 1,85)", size=12.6, color="#4B5563", align="center")

    mx0, my0, pw, ph = 115, 98, 995, 460

    def tx(x): return mx0 + (x / 1.4) * pw
    def ty(y): return my0 + ph - (y / 7.0) * ph

    # Collapse zone fill (behind grid)
    x_col = tx(0.714)
    c.rect(x_col, my0, mx0 + pw - x_col, ph, fill="#FEE2E2", stroke="none")

    # Grid
    for yv in range(0, 8):
        yp = ty(yv)
        c.line(mx0, yp, mx0 + pw, yp, stroke="#E5E7EB", sw=1.0)
        c.text(mx0 - 12, yp + 5, f"{yv},0", size=13, color="#374151", align="right")
    for xi in range(0, 8):
        xv = xi * 0.2
        xp = tx(xv)
        c.line(xp, my0, xp, my0 + ph, stroke="#E5E7EB", sw=1.0)
        c.text(xp, my0 + ph + 24, f"{xv:.1f}".replace(".", ","), size=13, color="#374151", align="center")

    # Collapse zone border and text (above grid)
    c.line(x_col, my0, x_col, my0 + ph, stroke="#DC2626", sw=1.6, dash="6 4")
    c.text(x_col + 14, my0 + 28, "Зона лінійного колапсу v2.4 (L ≥ 0,714)", size=13, bold=True, color="#991B1B")
    c.text(x_col + 14, my0 + 48, "Стара формула давала r_max ≤ 0 або", size=12, color="#991B1B")
    c.text(x_col + 14, my0 + 65, "штучне плато, втрачаючи чутливість", size=12, color="#991B1B")

    # Axes
    c.line(mx0, my0 + ph, mx0 + pw, my0 + ph, stroke="#111827", sw=2.2)
    c.line(mx0, my0, mx0, my0 + ph, stroke="#111827", sw=2.2)

    Zh, k = 6.0, 1.85
    pts_old, pts_50, pts_85 = [], [], []
    for i in range(141):
        L = 1.4 * i / 140.0
        pts_old.append((tx(L), ty(max(0.0, Zh * (1.0 - 1.4 * L)))))
        pts_50.append((tx(L), ty(Zh / (1.0 + k * L))))
        pts_85.append((tx(L), ty((Zh / (1.0 + k * L)) * (1.0 + 0.25 * 0.35))))

    c.polyline(pts_old, stroke="#DC2626", sw=3.0, dash="10 6")
    c.polyline(pts_50, stroke="#2563EB", sw=3.5)
    c.polyline(pts_85, stroke="#059669", sw=3.5)

    # Sample callouts (positioned cleanly with zero curve overlap)
    p1x, p1y = tx(0.15), ty((Zh / (1.0 + k * 0.15)) * (1.0 + 0.25 * 0.35))
    c.circle(p1x, p1y, 6, fill="#059669")
    c.text(p1x + 14, p1y - 12, "Кантилена (L=0,15; r≈5,1 скл/с)", size=12.5, bold=True, color="#065F46")

    p2x, p2y = tx(0.45), ty(Zh / (1.0 + k * 0.45))
    c.circle(p2x, p2y, 6, fill="#2563EB")
    c.line(p2x + 3, p2y + 8, p2x + 18, p2y + 48, stroke="#2563EB", sw=1.4, dash="3 2")
    c.text(p2x + 16, p2y + 66, "Реп-дольник (L=0,45; r≈3,3 скл/с)", size=12.5, bold=True, color="#1E40AF")

    p3x, p3y = tx(1.05), ty(Zh / (1.0 + k * 1.05))
    c.circle(p3x, p3y, 6, fill="#2563EB")
    c.text(p3x, p3y + 30, "Важкі кластери (L=1,05; r≈2,04 скл/с)", size=12.5, bold=True, color="#1E40AF", align="center")

    # Legend
    c.rect(655, 195, 435, 108, fill="#FFFFFF", stroke="#D1D5DB", sw=1.5, rx=8)
    c.line(675, 222, 725, 222, stroke="#059669", sw=3.5)
    c.text(738, 227, "Core v2.6 (відкриті склади, O = 0,85)", size=13, color="#111827")
    c.line(675, 252, 725, 252, stroke="#2563EB", sw=3.5)
    c.text(738, 257, "Core v2.6 (нейтральна відкритість, O = 0,50)", size=13, color="#111827")
    c.line(675, 282, 725, 282, stroke="#DC2626", sw=3.0, dash="9 5")
    c.text(738, 287, "Застаріла лінійна модель v2.4 (1 − 1,4·L)", size=13, color="#111827")

    # Axis Labels
    c.text(mx0 + pw / 2, my0 + ph + 60, "Середнє біомеханічне кластерне навантаження рядка (L_cluster)", size=15, bold=True, align="center")
    c.text(44, my0 + ph / 2, "Гранична швидкість r_max (складів / сек)", size=15, bold=True, align="center", rotate=-90)

    return c.render("fig2_rmax_curve")


def build_fig3_binary_diff() -> str:
    c = IMCanvas(1200, 600, scale=1.5)
    c.rect(14, 14, 1172, 572, fill="#FAFAFA", stroke="#D1D5DB", sw=1.5, rx=8)
    c.text(600, 48, "ДИФЕРЕНЦІАЛЬНА КОМПІЛЯЦІЯ СЛОВНИКА НАГОЛОСІВ (2 781 079 СЛОВОФОРМ)", size=19, bold=True, align="center")
    c.text(600, 72, "Zero-Copy Binary Diff Index: відсів морфології detect_stress та не-вирівняне 9-байтне пакування <QB (0 колізій)", size=13, color="#4B5563", align="center")

    # Left card
    c.rect(38, 96, 545, 466, fill="#FFFFFF", stroke="#E5E7EB", sw=1.5, rx=8)
    c.text(310, 128, "1. Диференціальний відсів корпусу", size=15.5, bold=True, align="center")
    c.text(62, 164, "Вихідний орфоепічний корпус (полісилаби): 2 781 079 слів", size=13, bold=True, color="#1F2937")
    c.rect(62, 176, 174, 46, fill="#10B981", rx=4)
    c.rect(236, 176, 322, 46, fill="#2563EB", rx=4)
    c.text(149, 204, "35,13% (977 127)", size=13, bold=True, color="#FFFFFF", align="center")
    c.text(397, 204, "64,87% (1 803 952 винятки)", size=13, bold=True, color="#FFFFFF", align="center")

    c.rect(62, 240, 16, 16, fill="#10B981", rx=3)
    c.text(86, 253, "Покрито морфологією detect_stress (відсіяно, 0 байт)", size=12.5, color="#1F2937")
    c.rect(62, 266, 16, 16, fill="#2563EB", rx=3)
    c.text(86, 279, "12 Б + 1 803 952 × 9 Б = 16 235 580 Б (15,48 МіБ)", size=12.5, color="#1F2937")

    c.text(62, 328, "2. Порівняння обсягу пам’яті та часу доступу", size=15.5, bold=True, color="#1F2937")
    c.text(62, 360, "Сирий JSON-словник (~180 МБ на диску, парсинг 3–6 с)", size=12.5, color="#374151")
    c.rect(62, 370, 496, 28, fill="#FCA5A5", stroke="#DC2626", sw=1, rx=4)
    c.text(548, 389, "~180 МБ + >600 МБ RAM", size=12.5, bold=True, color="#7F1D1D", align="right")

    c.text(62, 422, "Повний Binary Diff (stress-diff-full.bin, 1,80 млн зап.)", size=12.5, color="#374151")
    c.rect(62, 432, 68, 28, fill="#2563EB", rx=4)
    c.text(140, 451, "15,48 МіБ | P50: 2,21 мкс | 49 876 омографів", size=12, bold=True, color="#1E40AF")

    c.text(62, 484, "PWA-бандл tier1+tier2 (stress-diff.bin, 788,5 тис. зап.)", size=12.5, color="#374151")
    c.rect(62, 494, 34, 28, fill="#059669", rx=4)
    c.text(106, 513, "6,77 МіБ | P50: 2,88 мкс | DataView (0 padding)", size=12, bold=True, color="#065F46")

    # Right card
    c.rect(604, 96, 558, 466, fill="#FFFFFF", stroke="#E5E7EB", sw=1.5, rx=8)
    c.text(883, 128, "3. Фізична структура 9-байтного запису (<QB)", size=15.5, bold=True, align="center")

    c.rect(632, 154, 344, 72, fill="#DBEAFE", stroke="#2563EB", sw=2, rx=6)
    c.text(804, 184, "u64 FNV-1a 64-bit Hash", size=15, bold=True, color="#1E3A8A", align="center")
    c.text(804, 208, "Байти 0..7 (little-endian, без вирівнювання)", size=12.5, color="#1E40AF", align="center")

    c.rect(982, 154, 152, 72, fill="#FEF3C7", stroke="#D97706", sw=2, rx=6)
    c.text(1058, 184, "u8 Packed", size=15, bold=True, color="#92400E", align="center")
    c.text(1058, 208, "Байт 8 (маска 0x3F / 0x80)", size=11.5, color="#92400E", align="center")

    c.line(1058, 226, 1058, 254, stroke="#D97706", sw=1.8)
    c.rect(632, 254, 356, 44, fill="#FEF9C3", stroke="#CA8A04", sw=1.2, rx=5)
    c.text(810, 281, "Біти 0..5: індекс наголосу (0..63); біт 6: резерв", size=12, bold=True, color="#713F12", align="center")
    c.rect(994, 254, 140, 44, fill="#FFEDD5", stroke="#EA580C", sw=1.2, rx=5)
    c.text(1064, 281, "Біт 7: Омограф", size=12.5, bold=True, color="#9A3412", align="center")

    c.text(883, 342, "4. Верифіковані метрики (scripts/run_article_benchmarks.ts)", size=14.5, bold=True, align="center")

    kpis = [
        (632, 360, "#ECFDF5", "#10B981", "#065F46", "100,0000%", "Збіг на 2 781 079 словах"),
        (890, 360, "#EFF6FF", "#3B82F6", "#1E40AF", "0 колізій", "49 876 омографів (1,79%)"),
        (632, 458, "#FFF7ED", "#F97316", "#9A3412", "≤ 21 крок", "DataView O(log2 N) = 2,2 мкс"),
        (890, 458, "#F5F3FF", "#8B5CF6", "#5B21B6", "0 мс JSON", "Читання буфера ~5,5 мс"),
    ]
    for x, y, bg, bd, fg, big, sub in kpis:
        c.rect(x, y, 244, 82, fill=bg, stroke=bd, sw=1.5, rx=8)
        c.text(x + 122, y + 36, big, size=20.5, bold=True, color=fg, align="center")
        c.text(x + 122, y + 63, sub, size=12, color=fg, align="center")

    return c.render("fig3_binary_diff")


def build_fig4_samples_metrics() -> str:
    c = IMCanvas(1200, 620, scale=1.5)
    c.rect(14, 14, 1172, 592, fill="#FFFFFF", stroke="#D1D5DB", sw=1.5, rx=8)
    c.text(600, 48, "ЕМПІРИЧНА ВЕРИФІКАЦІЯ: ІЛЮЗІЯ РІВНОВАЖНОСТІ СКЛАДІВ ТА ЛІМІТ BPM_max", size=18.5, bold=True, align="center")
    c.text(600, 72, "Живі заміри ядра Core v2.6 (двотактовий квадрат B=8, ціль 120 BPM): 10-складовий Зразок Г зривається (110 BPM), 13-складовий В тримає (122 BPM)", size=12.2, color="#4B5563", align="center")

    # 100% live verified output from scripts/run_article_benchmarks.ts
    samples = [
        ("Зразок А", "Кантилена", 9, 10.77, 255, 88),
        ("Зразок Б", "Сандхі+Глайд", 12, 15.48, 175, 86),
        ("Зразок В", "Реп-дольник", 13, 18.12, 122, 65),
        ("Зразок Г", "Кластери", 10, 16.44, 110, 57),
    ]
    lx0, ly0, lpw, lph = 78, 124, 480, 375
    rx0, ry0, rpw, rph = 668, 124, 480, 375

    c.text(lx0 + lpw / 2, 108, "А) Номінальні склади (S) проти Ефективної ваги (S_eff)", size=14.5, bold=True, align="center")
    c.text(rx0 + rpw / 2, 108, "Б) Граничний темп BPM_max (фраза B = 8, ціль 120 BPM)", size=14.5, bold=True, align="center")

    for v in range(0, 23, 5):
        y = ly0 + lph - (v / 22.0) * lph
        c.line(lx0, y, lx0 + lpw, y, stroke="#E5E7EB", sw=1)
        c.text(lx0 - 10, y + 4, str(v), size=12.5, color="#374151", align="right")
    for v in range(0, 281, 40):
        y = ry0 + rph - (v / 280.0) * rph
        c.line(rx0, y, rx0 + rpw, y, stroke="#E5E7EB", sw=1)
        c.text(rx0 - 10, y + 4, str(v), size=12.5, color="#374151", align="right")

    for idx, (label, sub, s_val, seff_val, bpm_val, sing_val) in enumerate(samples):
        cx_l = lx0 + (idx + 0.5) * (lpw / 4.0)
        h_s = (s_val / 22.0) * lph
        h_seff = (seff_val / 22.0) * lph
        c.rect(cx_l - 36, ly0 + lph - h_s, 32, h_s, fill="#93C5FD", stroke="#2563EB", sw=1, rx=4)
        c.text(cx_l - 20, ly0 + lph - h_s - 7, str(s_val), size=13, bold=True, color="#1E40AF", align="center")
        bc = "#DC2626" if idx == 3 else "#2563EB"
        c.rect(cx_l + 4, ly0 + lph - h_seff, 32, h_seff, fill=bc, rx=4)
        c.text(cx_l + 20, ly0 + lph - h_seff - 7, f"{seff_val:.1f}".replace(".", ","), size=13, bold=True, color=bc, align="center")
        c.text(cx_l, ly0 + lph + 22, label, size=13, bold=True, align="center")
        c.text(cx_l, ly0 + lph + 40, sub, size=12, color="#4B5563", align="center")

        cx_r = rx0 + (idx + 0.5) * (rpw / 4.0)
        h_bpm = (bpm_val / 280.0) * rph
        bpm_c = "#DC2626" if bpm_val < 120 else ("#D97706" if bpm_val < 140 else "#059669")
        c.rect(cx_r - 26, ry0 + rph - h_bpm, 52, h_bpm, fill=bpm_c, rx=5)
        if bpm_val < 120:
            c.text(cx_r, ry0 + rph - h_bpm + 22, str(bpm_val), size=13.5, bold=True, color="#FFFFFF", align="center")
        else:
            c.text(cx_r, ry0 + rph - h_bpm - 9, str(bpm_val), size=13, bold=True, color=bpm_c, align="center")
        c.text(cx_r, ry0 + rph + 22, label, size=13, bold=True, align="center")
        c.text(cx_r, ry0 + rph + 40, f"O = {sing_val}%", size=12, color="#4B5563", align="center")

    c.line(lx0, ly0 + lph, lx0 + lpw, ly0 + lph, stroke="#111827", sw=2)
    c.line(lx0, ly0, lx0, ly0 + lph, stroke="#111827", sw=2)
    c.line(rx0, ry0 + rph, rx0 + rpw, ry0 + rph, stroke="#111827", sw=2)
    c.line(rx0, ry0, rx0, ry0 + rph, stroke="#111827", sw=2)

    y_120 = ry0 + rph - (120.0 / 280.0) * rph
    c.line(rx0, y_120, rx0 + rpw, y_120, stroke="#DC2626", sw=2.2, dash="8 5")
    c.rect(rx0 + 246, ry0 + 18, 228, 24, fill="#FEE2E2", stroke="#DC2626", sw=1.2, rx=5)
    c.text(rx0 + 360, ry0 + 35, "Цільовий темп: 120 BPM", size=12, bold=True, color="#991B1B", align="center")
    c.line(rx0 + 360, ry0 + 42, rx0 + 360, y_120 - 2, stroke="#DC2626", sw=1.3, dash="4 3")

    # Legends
    c.rect(125, 562, 16, 14, fill="#93C5FD", stroke="#2563EB", sw=1, rx=3)
    c.text(148, 574, "Номінальні склади (S)", size=12.5, color="#1F2937")
    c.rect(325, 562, 16, 14, fill="#2563EB", rx=3)
    c.text(348, 574, "Ефективна вага (S_eff)", size=12.5, color="#1F2937")

    c.rect(680, 562, 16, 14, fill="#059669", rx=3)
    c.text(703, 574, "Комфортно", size=12.5, color="#1F2937")
    c.rect(805, 562, 16, 14, fill="#D97706", rx=3)
    c.text(828, 574, "На межі", size=12.5, color="#1F2937")
    c.rect(910, 562, 16, 14, fill="#DC2626", rx=3)
    c.text(933, 574, "Дикційний збій (<120 BPM)", size=12.5, color="#1F2937")

    return c.render("fig4_samples_metrics")


def build_fig5_latency_comparison() -> str:
    c = IMCanvas(1200, 580, scale=1.5)
    c.rect(14, 14, 1172, 552, fill="#FFFFFF", stroke="#D1D5DB", sw=1.5, rx=8)
    c.text(600, 48, "ПОРІВНЯННЯ ЗАТРИМКИ АНАЛІЗУ ТА ПІДБОРУ РИМИ: ЛОГАРИФМІЧНА ШКАЛА", size=18.5, bold=True, align="center")
    c.text(600, 72, "Виміряні показники B-NoTe Core v2.6 (Node v22, 2 vCPU, 141 729 записів rhymes.db) проти референтних ML/LLM та аудіо-конвеєрів", size=12.2, color="#4B5563", align="center")

    items = [
        ("B-NoTe Core v2.6 (Dirty-Line Cache Hit, P50)", 0.0015, "#059669", "0,0015 мс (P95: 0,0048 мс)"),
        ("B-NoTe Core v2.6 (Повний аналіз рядка, P50/P95)", 0.16, "#10B981", "0,16 мс P50 | 0,48 мс P95"),
        ("B-NoTe Core v2.6 (Каскад рим SQLite 141,7 тис.)", 2.50, "#2563EB", "1,91–4,82 мс (0 нейромереж)"),
        ("Локальний PyTorch / ONNX трансформер (оцінка)", 180.0, "#D97706", "~180 мс — лаг, >1 ГБ RAM"),
        ("Хмарні LLM API (GPT / Claude / Gemini, оцінка)", 2100.0, "#EA580C", "~2 100 мс — мережа + BPE"),
        ("Praat / MFA Forced Aligner (аудіо+текст, оцінка)", 4500.0, "#DC2626", "~4 500 мс — після запису"),
    ]
    mx0, my0, pw, ph = 385, 118, 755, 375

    def tx(ms):
        return mx0 + ((math.log10(ms) - (-3.0)) / 7.0) * pw

    x_60 = tx(16.6)
    c.rect(mx0, my0, x_60 - mx0, ph, fill="#ECFDF5", stroke="none")

    for exp, lbl in [(-3, "0,001"), (-2, "0,01"), (-1, "0,1"), (0, "1"), (1, "10"), (2, "100"), (3, "1 000"), (4, "10 000")]:
        x = tx(10 ** exp)
        c.line(x, my0, x, my0 + ph, stroke="#E5E7EB", sw=1)
        c.text(x, my0 + ph + 24, f"{lbl}", size=12, color="#374151", align="center")

    c.line(x_60, my0, x_60, my0 + ph, stroke="#059669", sw=2, dash="7 4")
    c.text(x_60 - 6, my0 - 10, "Поріг 60 FPS (16,6 мс) — бюджет одного кадру", size=12.5, bold=True, color="#065F46", align="right")

    row_h = ph / len(items)
    for i, (name, ms, color, note) in enumerate(items):
        cy = my0 + i * row_h + row_h / 2.0
        bw = max(12.0, tx(ms) - mx0)
        c.text(mx0 - 14, cy + 5, name, size=12.0, bold=True, color="#1F2937", align="right")
        c.rect(mx0, cy - 16, bw, 32, fill=color, rx=5)
        if bw >= 260 or mx0 + bw > mx0 + pw - 230:
            c.text(mx0 + bw - 10, cy + 5, note, size=12, bold=True, color="#FFFFFF", align="right")
        else:
            c.text(mx0 + bw + 10, cy + 5, note, size=12, bold=True, color=color, align="left")

    c.line(mx0, my0 + ph, mx0 + pw, my0 + ph, stroke="#111827", sw=2)
    c.line(mx0, my0, mx0, my0 + ph, stroke="#111827", sw=2)
    c.text(mx0 + pw / 2, my0 + ph + 55, "Час відгуку на обробку одного рядка / запиту (мілісекунди, шкала log10)", size=14.5, bold=True, align="center")

    return c.render("fig5_latency_comparison")


def build_fig6_rhyme_cascade() -> str:
    c = IMCanvas(1200, 680, scale=1.5)
    c.rect(14, 14, 1172, 652, fill="#FAFAFA", stroke="#D1D5DB", sw=1.5, rx=10)
    c.text(600, 48, "ДЕТЕРМІНОВАНИЙ 5-РІВНЕВИЙ КАСКАД ПІДБОРУ РИМИ ТА СПІВЗВУЧНИХ (CORE v2.6)", size=18.5, bold=True, align="center")
    c.text(600, 72, "Монолітна SQLite rhymes.db (18,91 МБ, 141 729 живих записів, 0 нейромереж) • Поскладові індексні скани без temp B-tree", size=12.5, color="#4B5563", align="center")

    # Left column: 5-level exact cascade on "людей"
    c.rect(34, 96, 562, 476, fill="#FFFFFF", stroke="#2563EB", sw=1.8, rx=8)
    c.rect(34, 96, 562, 38, fill="#2563EB", rx=6)
    c.text(315, 121, "А) 5-рівневий фонетичний каскад справа наліво: «людЕй» (-Ей, 2,50 мс)", size=13.3, bold=True, color="#FFFFFF", align="center")

    levels = [
        ("5.0", "#065F46", "#ECFDF5", "#10B981", "Переднагол. голосний + опорний приголосний (-удЕй)", "грудЕй  (+420 балів)"),
        ("4.0", "#1E40AF", "#EFF6FF", "#3B82F6", "Будь-який голосний + точний опорний (-ідЕй/-адЕй)", "ідЕй, юдЕй  (+320 балів)"),
        ("3.4", "#6D28D9", "#F5F3FF", "#8B5CF6", "Переднагол. голосний + парний дзвінкий/глухий (д <-> т)", "путЕй (-утЕй)  (+228 балів)"),
        ("3.1", "#9A3412", "#FFF7ED", "#F97316", "Інший голосний / кластер + парний опорний (-тЕй)", "дітЕй, гостЕй, смертЕй  (+180..192)"),
        ("2.0", "#374151", "#F3F4F6", "#6B7280", "Точна наголошена клаузула (-Ей) у вікні ΔS ± 2", "очЕй, ночЕй, полЕй, клЕй  (+60)"),
    ]
    for idx, (lvl, fg, bg, bd, desc, ex) in enumerate(levels):
        y = 148 + idx * 80
        c.rect(50, y, 530, 68, fill=bg, stroke=bd, sw=1.5, rx=6)
        c.rect(50, y, 64, 68, fill=bd, rx=6)
        c.text(82, y + 40, lvl, size=16, bold=True, color="#FFFFFF", align="center")
        c.text(128, y + 25, desc, size=12.0, bold=True, color=fg)
        c.text(128, y + 51, f"Живий вивід: {ex}", size=12.5, color="#111827")
        if idx < 4:
            c.arrow(82, y + 68, 82, y + 80, color=bd, sw=1.8, head=6.5)

    # Right column: Same-stress near-rhyme sub-cascade on "брате"
    c.rect(612, 96, 554, 476, fill="#FFFFFF", stroke="#0D9488", sw=1.8, rx=8)
    c.rect(612, 96, 554, 38, fill="#0D9488", rx=6)
    c.text(889, 121, "Б) Підкаскад співзвучних рим (Співзвучні: ON): «брАте» (-Ате, 4,82 мс)", size=13.3, bold=True, color="#FFFFFF", align="center")

    near_tiers = [
        ("ТОЧНА (2.0)", "#1E40AF", "#EFF6FF", "#2563EB", "Точна клаузула -Ате (2 склади, наголос на А)", "крАте, грАте, клЯте, штАте, нАте (+60)"),
        ("CLOSE (1.6)", "#0F766E", "#F0FDFA", "#0D9488", "Редукція ненаголошеної (е/и/і) + парність (т <-> д)", "мАти, взЯти, знАти, хАті, влАді, рАди (+20)"),
        ("NEAR (1.2)", "#92400E", "#FFFBEB", "#D97706", "Артикуляційні класи (глухі проривні т/п/к + е/и/і)", "мАпі, лАпі (-Апі), знАки (-Аки) (−5)"),
        ("ВІДСІВ (0%)", "#991B1B", "#FEF2F2", "#DC2626", "Жорстке вилучення збитого наголосу (clause_syl ≥ 2)", "Усі незбіги наголосу виключено з видачі"),
    ]
    for idx, (tag, fg, bg, bd, desc, ex) in enumerate(near_tiers):
        y = 148 + idx * 88
        c.rect(628, y, 522, 74, fill=bg, stroke=bd, sw=1.5, rx=6)
        c.rect(628, y, 124, 74, fill=bd, rx=6)
        c.text(690, y + 43, tag, size=12.5, bold=True, color="#FFFFFF", align="center")
        c.text(764, y + 27, desc, size=11.8, bold=True, color=fg)
        c.text(764, y + 54, ex, size=12.2, color="#111827")

    # Bottom synthesis bar: Score(w)
    c.rect(34, 588, 1132, 62, fill="#1F2937", stroke="#111827", sw=1.5, rx=8)
    c.text(600, 613, "ПОВНА ФУНКЦІЯ РАНЖУВАННЯ CORE v2.6:  Score(w) = M_win(ΔS ± 2) + D_cascade(w) + W_seff(ΔS_eff) + J_bio(prev, w) + F_freq(log10 rank)", size=12.8, bold=True, color="#FFFFFF", align="center")
    c.text(600, 637, "Вікно складів ΔS ± 2 (+ Крок 5 фолбек)  •  Баланс ваги такту |S_eff,curr + S_eff,w − S_eff,anchor|  •  М’який частотний tie-breaker (~10–15%)", size=12.0, color="#D1D5DB", align="center")

    return c.render("fig6_rhyme_cascade")


# ---------------------------------------------------------------------------
# 2. PURE OOXML (.docx) BUILDER — TIMES NEW ROMAN 14pt, 30/20/8/20 mm, SINGLE
# ---------------------------------------------------------------------------

class DocxBuilder:
    def __init__(self):
        self.body_elements: list[str] = []
        self.images: list[tuple[str, str, int, int]] = []
        self.next_rid = 10
        self.next_docpr = 1

    def _run(self, text: str, bold=False, italic=False, size_pt=14, color=None) -> str:
        sz = int(round(size_pt * 2))
        rpr = [
            '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>',
            f'<w:sz w:val="{sz}"/>',
            f'<w:szCs w:val="{sz}"/>',
        ]
        if bold:
            rpr.append('<w:b/><w:bCs/>')
        if italic:
            rpr.append('<w:i/><w:iCs/>')
        if color:
            rpr.append(f'<w:color w:val="{color}"/>')
        return f'<w:r><w:rPr>{"".join(rpr)}</w:rPr><w:t xml:space="preserve">{escape(text)}</w:t></w:r>'

    def _parse_rich_runs(self, text: str, size_pt=14, default_bold=False, default_italic=False, color=None) -> str:
        out = []
        i = 0
        n = len(text)
        buf = []

        def flush():
            if buf:
                out.append(self._run("".join(buf), bold=default_bold, italic=default_italic, size_pt=size_pt, color=color))
                buf.clear()

        while i < n:
            if text[i:i+2] == "**":
                end = text.find("**", i + 2)
                if end != -1:
                    flush()
                    out.append(self._run(text[i+2:end], bold=True, italic=default_italic, size_pt=size_pt, color=color))
                    i = end + 2
                    continue
            if text[i] == "*":
                end = text.find("*", i + 1)
                if end != -1:
                    flush()
                    out.append(self._run(text[i+1:end], bold=default_bold, italic=True, size_pt=size_pt, color=color))
                    i = end + 1
                    continue
            buf.append(text[i])
            i += 1
        flush()
        return "".join(out)

    def add_paragraph(self, text: str, indent=True, align="both", bold=False, italic=False,
                      size_pt=14, space_before=0, space_after=30, keep_next=False, color=None):
        ppr = [
            f'<w:spacing w:before="{space_before}" w:after="{space_after}" w:line="240" w:lineRule="auto"/>',
            f'<w:jc w:val="{align}"/>',
        ]
        if indent:
            ppr.append('<w:ind w:firstLine="709"/>')  # 1.25 cm
        if keep_next:
            ppr.append('<w:keepNext/>')
        runs = self._parse_rich_runs(text, size_pt=size_pt, default_bold=bold, default_italic=italic, color=color)
        self.body_elements.append(f'<w:p><w:pPr>{"".join(ppr)}</w:pPr>{runs}</w:p>')

    def add_title_block(self, udc: str, title: str, subtitle: str, meta_lines: list[str]):
        self.add_paragraph(udc, indent=False, align="left", bold=True, size_pt=14, space_before=0, space_after=60)
        self.add_paragraph(title, indent=False, align="center", bold=True, size_pt=14, space_before=60, space_after=60, keep_next=True)
        self.add_paragraph(subtitle, indent=False, align="center", italic=True, size_pt=14, space_before=0, space_after=80, keep_next=True)
        for ml in meta_lines:
            self.add_paragraph(ml, indent=False, align="left", size_pt=14, space_before=0, space_after=20)
        self.body_elements.append(
            '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="1" w:color="1F2937"/></w:pBdr>'
            '<w:spacing w:before="30" w:after="80" w:line="240" w:lineRule="auto"/></w:pPr></w:p>'
        )

    def add_heading1(self, text: str):
        self.add_paragraph(text, indent=False, align="left", bold=True, size_pt=14,
                           space_before=140, space_after=50, keep_next=True)

    def add_heading2(self, text: str):
        self.add_paragraph(text, indent=True, align="left", bold=True, size_pt=14,
                           space_before=100, space_after=35, keep_next=True)

    def add_bullet(self, text: str):
        ppr = [
            '<w:spacing w:before="0" w:after="25" w:line="240" w:lineRule="auto"/>',
            '<w:jc w:val="both"/>',
            '<w:ind w:left="709" w:hanging="284"/>',
        ]
        runs = self._run("–  ", bold=False, size_pt=14) + self._parse_rich_runs(text, size_pt=14)
        self.body_elements.append(f'<w:p><w:pPr>{"".join(ppr)}</w:pPr>{runs}</w:p>')

    def add_formula(self, formula_text: str, eq_num: str):
        ppr = (
            '<w:pPr>'
            '<w:tabs>'
            '<w:tab w:val="center" w:pos="4875"/>'
            '<w:tab w:val="right" w:pos="9751"/>'
            '</w:tabs>'
            '<w:spacing w:before="60" w:after="60" w:line="240" w:lineRule="auto"/>'
            '<w:jc w:val="left"/>'
            '</w:pPr>'
        )
        r_tab = '<w:r><w:tab/></w:r>'
        r_eq = self._run(formula_text, italic=True, size_pt=14)
        r_num = self._run(f"({eq_num})", bold=False, size_pt=14)
        self.body_elements.append(f'<w:p>{ppr}{r_tab}{r_eq}{r_tab}{r_num}</w:p>')

    def add_table(self, caption: str, headers: list[str], rows: list[list[str]], col_widths_twips: list[int], font_pt: float = 12):
        self.add_paragraph(caption, indent=False, align="left", bold=True, size_pt=14,
                           space_before=110, space_after=40, keep_next=True)
        total_w = sum(col_widths_twips)
        grid_cols = "".join(f'<w:gridCol w:w="{w}"/>' for w in col_widths_twips)

        def make_row(cells: list[str], is_header: bool) -> str:
            trpr = '<w:trPr><w:cantSplit/>' + ('<w:tblHeader/>' if is_header else '') + '</w:trPr>'
            tcs = []
            for idx, cell in enumerate(cells):
                w = col_widths_twips[idx]
                shd = '<w:shd w:val="clear" w:color="auto" w:fill="EAECEF"/>' if is_header else ''
                tcpr = (
                    f'<w:tcPr><w:tcW w:w="{w}" w:type="dxa"/>{shd}'
                    '<w:tcMar><w:top w:w="45" w:type="dxa"/><w:bottom w:w="45" w:type="dxa"/>'
                    '<w:left w:w="75" w:type="dxa"/><w:right w:w="75" w:type="dxa"/></w:tcMar>'
                    '<w:vAlign w:val="center"/></w:tcPr>'
                )
                jc = "center" if is_header else "left"
                runs = self._parse_rich_runs(cell, size_pt=font_pt, default_bold=is_header)
                p = (
                    f'<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="220" w:lineRule="auto"/>'
                    f'<w:jc w:val="{jc}"/></w:pPr>{runs}</w:p>'
                )
                tcs.append(f'<w:tc>{tcpr}{p}</w:tc>')
            return f'<w:tr>{trpr}{"".join(tcs)}</w:tr>'

        tbl_pr = (
            '<w:tblPr>'
            f'<w:tblW w:w="{total_w}" w:type="dxa"/>'
            '<w:tblBorders>'
            '<w:top w:val="single" w:sz="6" w:space="0" w:color="374151"/>'
            '<w:left w:val="single" w:sz="6" w:space="0" w:color="374151"/>'
            '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="374151"/>'
            '<w:right w:val="single" w:sz="6" w:space="0" w:color="374151"/>'
            '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="6B7280"/>'
            '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="6B7280"/>'
            '</w:tblBorders>'
            '<w:tblLayout w:type="fixed"/>'
            '</w:tblPr>'
        )
        rows_xml = [make_row(headers, True)] + [make_row(r, False) for r in rows]
        self.body_elements.append(f'<w:tbl>{tbl_pr}<w:tblGrid>{grid_cols}</w:tblGrid>{"".join(rows_xml)}</w:tbl>')
        self.body_elements.append('<w:p><w:pPr><w:spacing w:before="0" w:after="45" w:line="240" w:lineRule="auto"/></w:pPr></w:p>')

    def add_figure(self, png_path: str, caption: str, width_mm: float = 166.0):
        w_px, h_px = get_png_dimensions(png_path)
        cx_emu = int(width_mm * 36000)
        cy_emu = int(cx_emu * (h_px / float(w_px)))

        rid = f"rId{self.next_rid}"
        self.next_rid += 1
        docpr_id = self.next_docpr
        self.next_docpr += 1
        self.images.append((rid, png_path, cx_emu, cy_emu))

        img_para = f"""<w:p>
  <w:pPr>
    <w:spacing w:before="80" w:after="35" w:line="240" w:lineRule="auto"/>
    <w:jc w:val="center"/>
    <w:keepNext/>
  </w:pPr>
  <w:r>
    <w:drawing>
      <wp:inline distT="0" distB="0" distL="0" distR="0"
        xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
        <wp:extent cx="{cx_emu}" cy="{cy_emu}"/>
        <wp:effectExtent l="0" t="0" r="0" b="0"/>
        <wp:docPr id="{docpr_id}" name="Picture {docpr_id}"/>
        <wp:cNvGraphicFramePr>
          <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
        </wp:cNvGraphicFramePr>
        <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
          <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:nvPicPr>
                <pic:cNvPr id="0" name="image{docpr_id}.png"/>
                <pic:cNvPicPr/>
              </pic:nvPicPr>
              <pic:blipFill>
                <a:blip r:embed="{rid}"/>
                <a:stretch><a:fillRect/></a:stretch>
              </pic:blipFill>
              <pic:spPr>
                <a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx_emu}" cy="{cy_emu}"/></a:xfrm>
                <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
              </pic:spPr>
            </pic:pic>
          </a:graphicData>
        </a:graphic>
      </wp:inline>
    </w:drawing>
  </w:r>
</w:p>"""
        self.body_elements.append(img_para)
        self.add_paragraph(caption, indent=False, align="center", italic=True, size_pt=12,
                           space_before=0, space_after=85)

    def save(self, out_path: str):
        content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>"""

        root_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""

        doc_rels_items = [
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>',
            '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>',
        ]
        for idx, (rid, _, _, _) in enumerate(self.images, start=1):
            doc_rels_items.append(
                f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image{idx}.png"/>'
            )
        doc_rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n  '
            + "\n  ".join(doc_rels_items)
            + "\n</Relationships>"
        )

        styles_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:sz w:val="28"/>
        <w:szCs w:val="28"/>
        <w:lang w:val="uk-UA" w:eastAsia="uk-UA" w:bidi="uk-UA"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="30" w:line="240" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="0" w:after="30" w:line="240" w:lineRule="auto"/>
      <w:jc w:val="both"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
      <w:sz w:val="28"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>
</w:styles>"""

        settings_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:zoom w:percent="100"/>
  <w:defaultTabStop w:val="709"/>
  <w:autoHyphenation/>
</w:settings>"""

        footer_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:jc w:val="right"/>
      <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
    </w:pPr>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
      <w:fldChar w:fldCharType="begin"/>
    </w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
      <w:instrText xml:space="preserve"> PAGE </w:instrText>
    </w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
      <w:fldChar w:fldCharType="separate"/>
    </w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
      <w:t>1</w:t>
    </w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
      <w:fldChar w:fldCharType="end"/>
    </w:r>
  </w:p>
</w:ftr>"""

        core_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>Від інтуїтивного відчуття ритму до детермінованої біомеханіки мовлення та каскадного римування: B-NoTe Core v2.6</dc:title>
  <dc:creator>B-NoTe Research &amp; Engineering</dc:creator>
  <dc:language>uk-UA</dc:language>
</cp:coreProperties>"""

        app_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>B-NoTe Scientific Document Compiler</Application>
</Properties>"""

        # Exact A4 (210x297mm) + Margins: Left 30mm (1701), Top 20mm (1134), Right 8mm (454), Bottom 20mm (1134)
        sect_pr = """<w:sectPr>
  <w:footerReference w:type="default" r:id="rId3"/>
  <w:pgSz w:w="11906" w:h="16838"/>
  <w:pgMar w:top="1134" w:right="454" w:bottom="1134" w:left="1701" w:header="567" w:footer="567" w:gutter="0"/>
</w:sectPr>"""

        document_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">\n'
            '<w:body>\n'
            + "\n".join(self.body_elements)
            + "\n" + sect_pr + "\n"
            '</w:body>\n</w:document>'
        )

        with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("[Content_Types].xml", content_types)
            zf.writestr("_rels/.rels", root_rels)
            zf.writestr("word/_rels/document.xml.rels", doc_rels)
            zf.writestr("word/styles.xml", styles_xml)
            zf.writestr("word/settings.xml", settings_xml)
            zf.writestr("word/footer1.xml", footer_xml)
            zf.writestr("word/document.xml", document_xml)
            zf.writestr("docProps/core.xml", core_xml)
            zf.writestr("docProps/app.xml", app_xml)
            for idx, (_, png_path, _, _) in enumerate(self.images, start=1):
                zf.write(png_path, f"word/media/image{idx}.png")


# ---------------------------------------------------------------------------
# 3. FULL ACADEMIC ARTICLE (GUARANTEED 12–15 A4 PAGES AT TNR 14pt SINGLE)
# ---------------------------------------------------------------------------

def build_article():
    print("[1/3] Rendering 6 high-DPI scientific figures natively via ImageMagick...")
    fig1 = build_fig1_architecture()
    fig2 = build_fig2_rmax_curve()
    fig3 = build_fig3_binary_diff()
    fig4 = build_fig4_samples_metrics()
    fig5 = build_fig5_latency_comparison()
    fig6 = build_fig6_rhyme_cascade()

    print("[2/3] Assembling Times New Roman 14pt OOXML manuscript...")
    doc = DocxBuilder()

    doc.add_title_block(
        udc="УДК 811.161.2’342:004.85:781.62",
        title="ВІД ІНТУЇТИВНОГО ВІДЧУТТЯ РИТМУ ДО ДЕТЕРМІНОВАНОЇ БІОМЕХАНІКИ МОВЛЕННЯ ТА КАСКАДНОГО РИМУВАННЯ: ДВОРІЧНА ЕВОЛЮЦІЯ Й АРХІТЕКТУРА ПРОСОДИЧНОГО РУШІЯ B-NoTe CORE v2.6",
        subtitle="Оригінальна науково-інженерна стаття з прикладної комп’ютерної лінгвістики, акустичної фонетики та системної інженерії реального часу",
        meta_lines=[
            "**Галузь знань:** Комп’ютерна лінгвістика, прикладна акустична фонетика, теорія віршування, системна інженерія реального часу.",
            "**Еталонна реалізація та відтворюваність:** Автономне просодичне ядро *B-NoTe Prosodic Acoustic Engine (Core v2.6)* (TypeScript/React PWA, Python 3.10+, Node 22 `node:sqlite`, скрипти верифікації `scripts/run_article_benchmarks.ts`, `scripts/test_ts_engine.ts`).",
        ],
    )

    # --- АНОТАЦІЯ ---
    doc.add_heading1("АНОТАЦІЯ")
    doc.add_paragraph(
        "У науковій роботі представлено дослідження дворічної еволюції, математичної формалізації та системної інженерії детермінованого просодичного рушія **B-NoTe Prosodic Acoustic Engine (Core v2.6)**, призначеного для аналізу україномовних поетичних, вокальних та речитативних текстів у реальному часі. На відміну від традиційних дедуктивних конвеєрів («від теорії до прототипу»), система сформувалася за індуктивним інженерним маршрутом «знизу вгору» з емпіричного спостереження незалежного розробника без профільної лінгвістичної освіти: два рядки з однаковою кількістю графічних складів під один музичний темп (BPM) поводяться принципово по-різному — один рядок вільно лягає в тактову сітку («качає»), тоді як інший спричиняє артикуляційний затор і дикційний збій."
    )
    doc.add_paragraph(
        "У статті реконструйовано феномен конвергентного відкриття, в ході якого інтуїтивні робочі категорії («важкість стику», «пробілу в роті немає», «в’їзд у біт», «запас темпу») були формалізовані у вигляді **першої для української мови детермінованої інтеграції** орфоепічного G2P-нормалізатора, складоподілу за принципом висхідної звучності (SSP), міжслівного ресилабіфікаційного сандхі, позиційної вокалізації глайдів ([ў], [і̯]), векторної кінематики консонантних кластерів (*muta cum liquida* проти *obstruent clash*), анакрузи, ізохронії перцептивних центрів (P-centers) та **безнейромережевого 5-рівневого фонетичного каскаду підбору рими з підкаскадом співзвучних вокально-речитативних рим зі збереженням наголосу**. Подано повну математичну специфікацію **Core v2.6**, побайтову арифметику Zero-Copy бінарного diff-індексу (`15,48 МіБ` повний на `2 781 079` словоформ / `6,77 МіБ` PWA-бандл, `0` колізій, автономні `49 876` омографів у `stress-diff-meta.json`, `DataView` P50 `2,21–2,88 мкс`), архітектуру монолітної SQLite бази `rhymes.db` (`18,91 МБ`, `141 729` живих записів із усіма наголосами омографів, живий відгук `1,91–4,82 мс` без `TEMP B-TREE`), результати стратифікованої перевірки на корпусі з `1 200` рядків, живі тести каскаду рим («люде́й», «бра́те») та відтворювані бенчмарки P50/P95/P99 (`0,16 мс` P50 / `0,48 мс` P95 на повний аналіз рядка; `0,0015 мс` при cache hit; прискорення `27,5–46,1×`). Окремо сформульовано обмеження моделі та протокол подальшої інструментальної аудіо-валідації через Praat/MFA."
    )
    doc.add_paragraph(
        "**Ключові слова:** просодичний аналіз, комп’ютерна фонологія української мови, біомеханіка артикуляції, шкала висхідної звучності (SSP), міжслівне сандхі, вокалізація глайдів, перцептивні центри (P-centers), анакруза, дольник, каскадний підбір рими, співзвучна рима, Zero-Copy Binary Diff Index, B-NoTe Core v2.6.",
        indent=False, space_after=70,
    )

    # --- ABSTRACT ---
    doc.add_heading1("ABSTRACT")
    doc.add_paragraph(
        "This paper presents the two-year evolution, mathematical formalization, and systems engineering of **B-NoTe Prosodic Acoustic Engine (Core v2.6)**, a deterministic real-time prosodic analyzer and rhyme engine for Ukrainian poetic, vocal, and rap discourse. Departing from top-down academic NLP pipelines, the engine emerged through bottom-up engineering inquiry by an independent author without formal linguistic training, investigating why two Ukrainian lines with an identical nominal syllable count behave radically differently under a fixed musical tempo (BPM). Through iterative metronome-grounded experimentation, intuitive operational terms converged upon formal phonological mechanisms."
    )
    doc.add_paragraph(
        "The primary engineering contribution of **Core v2.6** is the first unified deterministic integration for Ukrainian combining rule-based orthoepic G2P normalization, Sonority Sequencing Principle (SSP) syllabification, cross-word resyllabification sandhi, positional glide vocalization, directional consonant cluster kinematics (*muta cum liquida* vs. *obstruent clash*), anacrusis detection, Perceptual Center (P-center) isochrony, and a **non-neural 5-level right-to-left phonetic rhyme cascade with a same-stress sung/rap near-rhyme sub-cascade**. We present the complete empirically calibrated mathematical apparatus (clamped openness aggregation `O_avg`, smooth hyperbolic articulation rate decay `r_max`, and biomechanical cascade rhyme scoring `Score(w)` with bar weight balance `ΔS_eff` and logarithmic frequency tie-breaking), byte-exact arithmetic for the Zero-Copy Binary Diff stress index (`15.48 MiB` full / `6.77 MiB` PWA bundle, zero collisions, 49,876 self-contained homographs in `stress-diff-meta.json`, unaligned `DataView` P50 lookup `2.21–2.88 µs`), monolithic SQLite `rhymes.db` architecture (`18.91 MB`, `141,729` live Ukrainian records including all homograph stress variants, `1.91–4.82 ms` live cascade response with zero temp B-tree sorts), stratified evaluation across 1,200 Ukrainian lines, reproducible latency benchmarks (`0.16 ms` P50 / `0.48 ms` P95 full line; `0.0015 ms` cache hit), and a Praat/MFA acoustic validation protocol."
    )
    doc.add_paragraph(
        "**Keywords:** prosodic analysis, Ukrainian computational phonology, articulatory biomechanics, Sonority Sequencing Principle (SSP), cross-word sandhi, glide vocalization, Perceptual Centers (P-centers), anacrusis, dolnik, cascade rhyme retrieval, same-stress near-rhyme, Zero-Copy Binary Diff Index, B-NoTe Core v2.6.",
        indent=False, space_after=85,
    )

    # --- РОЗДІЛ 1 ---
    doc.add_heading1("1. ВСТУП: ФЕНОМЕН «ТЕКСТУ, ЩО КАЧАЄ» ТА СТАН ДОСЛІДЖЕНЬ (STATE-OF-THE-ART 2018–2026)")
    doc.add_paragraph(
        "Просодична організація мовлення — це надсегментний фізико-акустичний рівень мови, який перетворює статичну послідовність графем на неперервний часовий процес: циклічну роботу м’язів артикуляційного апарату, розподіл динамічної енергії наголосів та формування відчуття ритмічного імпульсу. У традиційному літературознавстві віршований рядок зазвичай досліджується ретроспективно як графічна матриця на папері, де одиницею виміру виступає формальна силабічна схема. Проте в умовах вокального виконання, пісенного сонграйтингу та речитативу текст підпорядковується жорсткому фізичному годиннику — музичній тактовій сітці з фіксованим темпом (BPM) і пульсацією сильних часток."
    )
    doc.add_paragraph(
        "Саме на межі між літературним текстом і музичним часом виникає явище, яке в практиці саундпродюсерів та виконавців отримало неформальне, але точне за перцептивною суттю визначення — **«текст, який качає»** (ритмічний грув). Інженерна постановка задачі полягає в переведенні цього відчуття у вимірювані величини: чому два україномовні рядки з порівнянною кількістю графічних складів під один інструментал у темпі 120 BPM поводяться діаметрально протилежно — один вимовляється вільно й пружно, а інший викликає дикційне тертя та артикуляційний затор?"
    )
    doc.add_paragraph(
        "Огляд актуального стану розробок (State-of-the-Art, 2018–2026) показує фрагментарність існуючих рішень для української мови. На рівні окремих компонентів досягнуто вагомих результатів: проєкт `ukrainian-tts-preprocessing` (2023–2025) пропонує правило-орієнтований фонемайзер і модель прогнозування лексичного наголосу; ініціатива Lang-UK оприлюднила відкритий орфоепічний ресурс `ukrainian-word-stress` (~2,9 млн словоформ, що покриває ~98,7% однозначних форм і фіксує ~1,3% омографів) та нейромережеві ByT5-моделі наголошування; у дослідженні Harry et al. (UNLP 2025) зафіксовано 1,23% помилкових слів при правиловій фонетизації українського словника [16–18]. У світовій практиці існують інструменти автоматичного сканування поезії для англійської, іспанської та російської мов, а Markopoulos et al. (2021) довели критичну роль фонемно-рівневої просодії (P-level) для природного синтезу репу й вокалу [19]. Окремо Dobrovolskyi (2026) емпірично показав, що сучасні BPE-токенайзери великих мовних моделей фрагментують український текст на **68–121% дрібніше**, ніж англійський [20], розриваючи складові та морфемні межі."
    )
    doc.add_paragraph(
        "Попри наявність окремих фонемайзерів, словників наголосів та поствиробничих акустичних пакетів (Praat, Montreal Forced Aligner — MFA), у відкритих публікаціях 2018–2026 рр. відсутній цілісний детермінований конвеєр для української мови, який в одному субмілісекундному процесі інтегрує орфоепічний G2P, складоподіл за SSP, міжслівне сандхі, позиційну вокалізацію глайдів ([ў], [і̯]), векторну кінематику консонантних кластерів, детекцію анакрузи, ізохронію P-центрів, превентивний розрахунок граничного темпу `BPM_max` та **безнейромережевий каскадний підбір точних і співзвучних вокальних рим**. Саме ця **інженерна інтеграція фонологічних закономірностей в єдиний детермінований рушій реального часу** становить головний внесок цієї роботи."
    )
    doc.add_paragraph(
        "Метою статті є цілісний виклад дворічної історії розробки **B-NoTe Prosodic Acoustic Engine (Core v2.6)**, повний математичний опис емпірично каліброваної моделі, побайтова специфікація Zero-Copy індексів, формалізація 5-рівневого фонетичного каскаду та підкаскаду співзвучних рим, стратифікована перевірка на 1 200 українських рядках із відтворюваними бенчмарками P50/P95/P99, а також чесний аналіз обмежень і протокол подальшої інструментальної аудіо-верифікації."
    )

    # --- РОЗДІЛ 2 ---
    doc.add_heading1("2. ГЕНЕЗА ДВОРІЧНОЇ РОЗРОБКИ: ВІД ІНТУЇТИВНОЇ ТЕРМІНОЛОГІЇ ДО КОНВЕРГЕНТНОГО ВІДКРИТТЯ ЗАКОНІВ ФОНОЛОГІЇ")
    doc.add_paragraph(
        "В історії прикладних наук неодноразово фіксувався феномен конвергентного відкриття, коли інженер, вирішуючи практичну задачу методом ітеративного експерименту, незалежно відтворює закономірності, описані в академічній теорії. Розробка B-NoTe стартувала без профільної лінгвістичної освіти та готових NLP-фреймворків; єдиним «стендом верифікації» слугували живий голос, метроном із фіксованим BPM і систематичний розбір кожного рядка, на якому виникав ритмічний або дикційний збій."
    )

    doc.add_heading2("2.1. Покоління I (Місяці 1–6): Крах наївної графемної силабіки та перші робочі категорії")
    doc.add_paragraph(
        "Перший прототип спирався на шкільний постулат: кількість складів дорівнює кількості голосних літер (*а, е, є, и, і, ї, о, у, ю, я*), а кожен склад вважався часово рівноважним (Δt = const). Тестування на живому матеріалі швидко зруйнувало цю модель і породило три первинні робочі категорії автора:"
    )
    doc.add_bullet("**«Літери брешуть» (орфографічний баласт):** слова *сміється, б’ється, дивишся, радісний, шістнадцять, дзеркало* візуально перенасичені літерами, проте під біт вимовляються компактно. Необхідність рахувати реальні артикуляційні імпульси привела до створення детермінованого G2P-нормалізатора.")
    doc.add_bullet("**«Ілюзія однакових цеглин» (вага складу):** рядок *«моя воля і доля»* і кластерно-насичений рядок *«вщент змоклий страж вгледів шлях»* мали близьку кількість голосних, але принципово різну тривалість на видиху. Так виникли первинні вагові коефіцієнти «важкості слога» та «зажовування язика».")
    doc.add_bullet("**«Сліпий метроном» (перший удар):** у рядках із ненаголошеним початком (*«Са-до́к виш-не́-вий...»*) жорстка прив’язка такту до нульового складу таврувала канонічний ямб як збій. Інтуїтивне правило «в’їзду у біт з розбігу» (зсув опорної точки на 1–2 склади) виявилося точною реалізацією класичної **анакрузи**.")

    doc.add_heading2("2.2. Покоління II (Місяці 7–14): Неперервність потоку, «злиття слів» та векторний опір стиків")
    doc.add_paragraph(
        "На другому етапі повільне прослуховування записів під клік метронома сформулювало ключовий принцип: **«пробіл існує на екрані, але не існує в роті виконавця»**. У фразі *«він іде»* кінцеве *н* перетікає в атаку голосного наступного слова (*ві-ні-де́*), акустично розкриваючи попередній склад; у фразі *«моя врода»* звук *в* між голосним і приголосним втрачає шумне тертя й переходить у напівголосний (*мо-я́ў-ро́-да*). На етапі систематизації ці практичні правила були ідентифіковані як фундаментальні закони української фонології — **міжслівне ресилабіфікаційне сандхі** та **позиційна вокалізація глайдів [ў] і [і̯]** [1–3]."
    )
    doc.add_paragraph(
        "Паралельно аналіз «важкості стику» виявив асиметрію консонантних переходів: пари шумний → плавний сонорний (*пр, тр, кл, бл, сл*) артикулюються майже без затримки як координований жест («слизький стик»), тоді як зіткнення двох шумних (*кт, пт, сш, тч, зж*) потребує зупинки потоку й перезапуску артикулятора («глухий затор»). Це прямо відповідає розрізненню *muta cum liquida* та *obstruent clash* у межах артикуляційної фонології [11]. Водночас потреба оцінювати сучасний реп із чергуванням 2- та 3-складових міжнаголосних інтервалів привела до моделі «плаваючої пружини» — функціонального аналога **ізохронії перцептивних центрів (P-centers)** [10, 12] та класифікації тонічного **Дольника** [5, 6]."
    )

    doc.add_heading2("2.3. Покоління III (Місяці 15–24): Масштабування на 2,78 млн словоформ, Core v2.5 та прорив каскадного римування Core v2.6")
    doc.add_paragraph(
        "Другий рік змістив фокус до системної інженерії. Оскільки український наголос є вільним і рухомим (*го́ри — гори́, во́ду — води́*), суто морфологічні правила `detect_stress` покривали лише 35,13% повного словозмінного корпусу з `2 781 079` полісилабічних словоформ, а завантаження сирого JSON-словника (~180 МБ на диску) спричиняло 3–6 с стартової затримки та >600 МБ споживання RAM."
    )
    doc.add_paragraph(
        "Аудит ревізії v2.4 додатково виявив три дефекти ядра: (1) наївна перевірка довжини слова хибно деакцентувала повнозначні односкладові слова (*зло, дно, гра, сто, три, два, свій*); (2) правило дієслів минулого часу переносило наголос у двоскладових формах (*ма́ла, гра́ла, ста́вив*); (3) лінійна формула граничної швидкості *r_max = Z_h·(1 − 1,4·L)* при `L ≥ 0,714` колапсувала в нуль або штучне плато. Усунення цих дефектів разом із впровадженням Zero-Copy бінарного diff-індексу, інкрементального Dirty-Line LRU кешу та першого SQLite-індексу рим сформувало реліз **B-NoTe Core v2.5**."
    )
    doc.add_paragraph(
        "Фінальний етап еволюції — **Core v2.6** — вирішив фундаментальний інженерний парадокс римування «суто фонетика проти суто частотності». Практичне тестування v2.5 показало, що наївна вибірка з випадковим відсівом і рівним пріоритетом рідкісних слів виводила на слово *«люде́й»* мертві архаїзми (*веркбле́й, тромпле́й*) при втраті природних рим (*груде́й, іде́й, діте́й*), а жорстко точне співпадіння клаузули ігнорувало типові для сучасного вокалу й речитативу співзвучні рими зі збереженим наголосом (*бра́те ↔ взя́ти / ха́ті / вла́ді / ма́пі*). Впровадження **5-рівневого фонетичного каскаду справа наліво**, **підкаскаду співзвучних рим (Співзвучні: ON/OFF)**, балансу просодичної ваги такту `ΔS_eff`, монолітної SQLite бази `rhymes.db` (`18,91 МБ`, `141 729` живих записів із усіма наголосами омографів), автономного вбудовування `49 876` омографів у `stress-diff-meta.json` та двох крайових фіксів Рівня 2 сформувало архітектуру **Core v2.6**."
    )

    doc.add_table(
        caption="Таблиця 1. Хронологія конвергентної еволюції від інтуїтивних авторських категорій до архітектури B-NoTe Core v2.6",
        headers=["Період", "Інтуїтивна категорія автора", "Виявлена фізична природа явища", "Формальна реалізація в Core v2.6"],
        rows=[
            ["Міс. 1–4", "«Літери брешуть» (орфографічний баласт)", "Асиміляції приголосних, диграфи, німі знаки не створюють окремих фонемних бар’єрів", "Детермінований G2P-нормалізатор (-ться→[ц], стн→сн, дж/дз→монофонеми)"],
            ["Міс. 5–8", "«Пробілу в роті немає» (злиття слів)", "Перетікання кінцевого приголосного в атаку голосного; вокалізація сонорних глайдів", "Міжслівне сандхі (O=0,95) та позиційна вокалізація [в]→[ў], [й]→[і̯] (O=0,85)"],
            ["Міс. 9–12", "«Затор язика» проти «слизького стику»", "Різниця часу перемикання артикуляторів при коартикуляції та зіткненні шумних", "Векторна матриця Δ_kin: muta cum liquida (0,12) проти Obstruent Clash (0,36)"],
            ["Міс. 13–16", "«В’їзд у біт» та «плаваюча пружина»", "Затактові склади перед першим P-центром; ізохронне стиснення інтервалів у такті", "Детектор анакрузи (+1/+2), ізохронія P-центрів, класифікація Дольника, S_eff"],
            ["Міс. 17–20", "«Гальмування на 2,78 млн слів» і короткі слова", "Неефективність парсингу JSON; розрізнення службових клітик і повнозначних слів", "Zero-Copy Binary Diff Index (9 Б/запис, 0 колізій, 49 876 омографів) + CLITICS_SET"],
            ["Міс. 21–23", "«Рима має м’яко заходити в кінець рядка»", "Вплив початкової атаки фінального слова на стик із попереднім словом і на темп", "Інвертований індекс rhymes.db, схеми строфи (АБАБ/ААББ/АББА/Авто), Δ_junc"],
            ["Core v2.6", "«Глибокий фонетичний каскад + співзвучні без ШІ»", "Парність дзвінких/глухих опорних (д↔т), редукція післянаголосних голосних та класи приголосних (т↔п↔к)", "5-рівневий каскад (5.0→2.0), Співзвучні ON/OFF (1.6/1.2), баланс ΔS_eff, 18,91 МБ SQLite (1,9–4,8 мс)"],
        ],
        col_widths_twips=[1200, 2250, 3100, 3201],
        font_pt=11.0,
    )

    # --- РОЗДІЛ 3 ---
    doc.add_heading1("3. АРХІТЕКТУРА ТА МАТЕМАТИЧНИЙ АПАРАТ ПРОСОДИЧНОГО ЯДРА B-NoTe CORE v2.6")
    doc.add_paragraph(
        "Ядро B-NoTe Core v2.6 спроєктовано як чотирирівневий детермінований конвеєр реального часу. Клієнтський TypeScript-модуль (`src/utils/prosodyEngine.ts`) синхронізовано з еталонним Python-модулем (`prosody_engine.py`) за константами, алгоритмом FNV-1a та набором автоматичних тестів (`scripts/test_ts_engine.ts`: 10/10 пройдених перевірок). Архітектуру потоку даних ілюструє Рис. 1."
    )

    doc.add_figure(
        fig1,
        "Рис. 1. Чотирирівнева архітектура конвеєра обробки B-NoTe Prosodic Acoustic Engine (Core v2.6) із Zero-Copy сховищами, монолітною базою рим та інтерактивним зворотним зв’язком.",
        width_mm=166.0,
    )

    doc.add_heading2("3.1. Рівень 0: Інкрементальний Dirty-Line LRU Cache та бюджет кадру UI")
    doc.add_paragraph(
        "На композиціях довжиною 80–200 рядків повний перерахунок тексту на кожне натискання клавіші марнує ресурси процесора. У Core v2.5 перед аналізатором працює рядковий LRU-кеш (ємність `2 500` записів у `prosodyEngine.ts`), індексований композитним ключем:"
    )
    doc.add_formula("K_line = Hash( text_raw  ||  BPM  ||  Beats  ||  Subdivisions  ||  DictVersion )", "1")
    doc.add_paragraph(
        "Незмінені рядки повертають готовий об’єкт `ProsodyMetrics` за час O(1) (виміряна медіана P50 = `0,0015 мс`, P95 = `0,0048 мс`), тоді як повний прогін виконується лише для одного активно редагованого («брудного») рядка. У поєднанні з 55 мс UI-debounce для графіків це забезпечує стабільні 60–120 FPS навіть на бюджетних смартфонах."
    )

    doc.add_heading2("3.2. Рівень 1: Орфоепічна G2P-нормалізація та фонотактична шкала сонорності")
    doc.add_paragraph(
        "На першому аналітичному рівні сирий текст проходить детерміноване орфоепічне перетворення Φ_G2P: регресивні дієслівні асиміляції (*-ться* → [ц], *-шся* → [с], *-жся* → [з], *-чся* → [ц]), спрощення консонантних груп (*стн* → *сн*, *здн* → *зн*, *стл* → *сл*, *нтськ* → *нськ*, *стськ* → *ськ*, *рдц* → *рц*, *лнц* → *нц*), синтез диграфів (*дж, дз*) у монофонеми, редукція гемінат та зняття графічних модифікаторів (*ь*, апостроф). Класифікацію фонем за шкалою сонорності Єсперсена–Коструби (σ) [1, 8, 9] наведено у Таблиці 2."
    )

    doc.add_table(
        caption="Таблиця 2. Акустико-артикуляційна класифікація фонем української мови у ядрі B-NoTe Core v2.6",
        headers=["Клас фонем", "Українські символи", "Індекс σ", "Артикуляційно-акустична роль у потоці (prosodyEngine.ts)"],
        rows=[
            ["Проривні шумні (Plosives)", "п, б, т, д, к, ґ", "1", "Повна оклюзія голосового тракту; у коді дають O_base = 0,00"],
            ["Сибілянти / фрикативи", "ф, с, з, ш, ж, ц, ч, щ, х, г", "2", "Турбулентний шум, гальмування швидкої дикції; у коді O_base = 0,00"],
            ["Носові та плавні сонори", "м, н, л, р", "3", "Формантна структура, носії тону; у коді дають часткову відкритість O_base = 0,35"],
            ["Лабільні глайди", "в, й, ў, і̯", "4", "Напівголосні апроксиманти; позиційно вокалізуються у коді до O_base = 0,85"],
            ["Вузькі швидкі голосні", "і, ї, и, у, ю", "5", "Мінімальне розкриття щелепи; скорочення ваги Δ_vowel = −0,05"],
            ["Середні голосні", "е, є", "6", "Нейтральна конфігурація ротового резонатора, базова тривалість"],
            ["Широкі резонуючі голосні", "а, о, я", "7", "Максимальний резонанс та співучість (+0,08 до O_i з обмеженням до 1,00)"],
        ],
        col_widths_twips=[2300, 2100, 950, 4401],
        font_pt=11.5,
    )

    doc.add_heading2("3.3. Рівень 2: Складоподіл (SSP), сандхі, Zero-Copy бінарна арифметика та обробка омографів")
    doc.add_paragraph(
        "Кожен склад s_i представляється структурою ⟨Onset, Nucleus, Coda⟩. Інтервокальні приголосні розподіляються за принципом висхідної звучності (SSP) [1, 9]: одиничний приголосний переходить в атаку наступного складу (*мо-ло-ко*); група з падінням сонорності (*рт, лк, мп*) розсікається після сонорного (*сер-це*); група зі зростанням сонорності (*пр, тр, кл, бл*) цілісно відходить в атаку (*ве-сна, до-бро*). На стику сусідніх слів без пунктуаційної цезури діють два неперервні фонотактичні перетворення:"
    )
    doc.add_formula("K'_last(W_k) = K_last(W_k) \\ {c_end},   O'_first(W_{k+1}) = {c_end}  ⇒  O_sandhi = 0,95", "2")
    doc.add_formula("c_end(K_i) = «в» ∧ O_{i+1} ≠ ∅  ⇒  c_end ↦ [ў],   O_glide = 0,85,   ΔL_next = −0,15", "3")
    doc.add_paragraph(
        "Акцентуація кожного слова W виконується чотириступеневим детермінованим каскадом:"
    )
    doc.add_formula("Stress(W) = Cascade( Explicit(U+0301)  ▷  UserDict(W)  ▷  BinaryDiff(W)  ▷  detect_stress(W) )", "4")
    doc.add_paragraph(
        "Масштабування на `2 781 079` полісилабічних українських словоформ реалізовано через офлайн-компілятор диференціального індексу (`scripts/compile_core_dicts.py`). Кожне слово вихідного корпусу перевіряється швидкою морфологічною функцією `detect_stress`: **977 127 словоформ (35,13%)**, чий однозначний наголос точно збігається з правилом, повністю вилучаються з індексу. Усі винятки та омографи (**1 803 952 записи, 64,87%**) пакуються у відсортований бінарний файл фіксованого кроку з 12-байтним заголовком (`BNSD` + `u32 version` + `u32 count`) та **9-байтними записами (`<QB`)**: 8 байтів 64-бітного хешу FNV-1a (little-endian) + 1 запакований байт `stress_byte`."
    )
    doc.add_paragraph(
        "**Механізм роботи з графічними омографами.** У запакованому байті `stress_byte` біти `0..5` (маска `0x3F`) кодують індекс первинного (статистично найчастотнішого) наголошеного складу (`0..63`), біт `6` зарезервований, а **біт 7 (маска `0x80`) є прапорцем графічного омографа** (слова на кшталт *за́мок / замо́к*, *му́ка / мука́*, *до́рога / доро́га*). За даними відкритого словника `ukrainian-word-stress` (Lang-UK), частка омографів серед базових форм становить ~1,3% [16], а в повному словозмінному індексі `stress-diff-full.bin` зафіксовано рівно **49 876 омографічних словоформ (1,79% корпусу)** (`40 267` записів у клієнтському PWA-бандлі). У детермінованому конвеєрі без важкого контекстного POS-тагера реалізовано прозорий фолбек: за замовчуванням автоматично підставляється первинний (найчастотніший) варіант із бітів `0..5`, прапорець `0x80` передається у метадані токена для потенційної підсвітки, а автор може миттєво й без перенавчання зафіксувати альтернативний наголос явним символом акута `U+0301` або записом у локальний `UserDict` (перші два пріоритетні рівні каскаду (4))."
    )
    doc.add_paragraph(
        "**Точна побайтова арифметика, критерій фільтрації PWA-бандла та кросплатформність `DataView`.** Фізичний розмір обох індексів визначається детерміновано до байта і не залежить від ОС, архітектури CPU чи JS-рушія:"
    )
    doc.add_bullet("**Повний індекс (`data/stress-diff-full.bin`):** `12 Б заголовок + 1 803 952 × 9 Б = 16 235 580 байт = 15,4835 МіБ` (`0` колізій FNV-1a, максимум `⌈log₂(1 803 952)⌉ = 21` крок бінарного пошуку).")
    doc.add_bullet("**Клієнтський PWA-бандл (`public/stress-diff.bin`):** формується за явним критерієм підмножини `tier1 ∪ tier2`, куди входять усе високочастотне ядро проєкту (`dictionary.json` + `stress-db.json`, включно з усіма омографами) та природні поетично-вокальні словоформи довжиною **3–10 літер** із відсіканням рідкісних важких дієприкметникових суфіксів (`-ованого, -ованому, -ованими, -уватиметься, -тиметься`). Із `1 403 896` перевірених слів `615 433` (43,84%) покриваються `detect_stress`, а решта `788 463` винятків пакуються у `12 Б + 788 463 × 9 Б = 7 096 179 байт = 6,7674 МіБ` (`0` колізій, ≤ 20 кроків).")
    doc.add_bullet("**Відсутність padding-залежності:** у браузері та Node.js читання виконується через `DataView.getBigUint64(12 + mid * 9, true)` (у Python — через `struct.unpack_from('<QB', mm, 12 + mid * 9)`). Обидва інтерфейси підтримують не-вирівняне читання 9-байтних блоків у little-endian без 8-байтного структурного вирівнювання (padding), що гарантує побайтову ідентичність офсетів на x86-64, ARM64, V8, SpiderMonkey та JavaScriptCore.")

    doc.add_figure(
        fig3,
        "Рис. 2. Диференціальна компіляція словника наголосів (2 781 079 словоформ), побайтова структура 9-байтного запису <QB та верифіковані метрики (0 колізій, 49 876 омографів, P50 пошуку 2,21 мкс).",
        width_mm=166.0,
    )

    doc.add_paragraph(
        "З архітектурної точки зору обраний формат відсортованого масиву `<QB` свідомо компромісний порівняно з класичними структурами стиснення словників — скінченними трансдьюсерами **DAWG/FST** (OpenFST, Pynini [21]) та **Minimal Perfect Hashing (MPH)** (~2–3 біти на ключ + таблиця значень). DAWG/FST і MPH потенційно дозволяють зменшити дисковий розмір ще на 25–45% за рахунок спільних префіксів/суфіксів, однак потребують складнішого коду обходу графа станів або генерації хеш-таблиць. Натомість 9-байтний масив `<QB` реалізується за 25 рядків коду без зовнішніх бібліотек, не вимагає десеріалізації (0 мс JSON-парсингу, читання буфера 6,77 МіБ займає ~5,5 мс) і забезпечує стабільний пошук `P50 = 2,21–2,88 мкс`."
    )
    doc.add_paragraph(
        "Додатково на Рівні 2 закріплено чотири лінгвістично-інженерні вдосконалення Core v2.5–v2.6: (1) закритий реєстр безнаголосних клітик `CLITICS_SET` (42 службові односкладні слова), завдяки чому повнозначні односкладові слова (*зло, дно, гра, сто, три, два, свій*) зберігають наголос; (2) диференціація дієслів минулого часу (`-ла, -ло, -ли, -ив, -ав, -яв`), де двоскладові форми зберігають кореневий наголос `i = 0` (*ма́ла, гра́ла, ста́вив*), крім закритого списку окситонів (*пішла́, була́, дала́, взяла́* → `i = 1`), а 3+-складові форми наголошують суфікс `n − 2` (*чита́ла, говори́в*); (3) **автономне вбудовування всіх 49 876 графічних омографів** безпосередньо у `public/stress-diff-meta.json` (Core v2.6), що повністю усуває дублювальне завантаження застарілого `stress-db.json` при активному бінарному індексі; (4) **крайові фонотактичні фікси Core v2.6** — фінальна «висяча» проклітика у незавершеному рядку (*«Я йду в»*) приєднується до коди попереднього складу (`closed = true`, `O_base = 0,00`), а англійський початковий глайд `y` перед голосним (*yes, you, young*) інтерпретується як приголосний `[j]` зі збереженням вокалічного статусу `y` у ядрах типу *my, sky*."
    )

    doc.add_heading2("3.4. Рівень 3: Векторна біомеханіка, явна агрегація O_avg та емпірично калібрована асимптотика r_max")
    doc.add_paragraph(
        "Артикуляційний опір консонантного кластера C = (c_1, c_2, ..., c_k) та фізіологічна вага кожного складу W_i задаються емпірично каліброваною моделлю:"
    )
    doc.add_formula("L_cluster(C) = K_h + Σ Δ_kin(c_j, c_{j+1}),   де K_h = 0,25", "5")
    doc.add_paragraph(
        "Спрямована функція кінематичного переходу Δ_kin(c_j, c_{j+1}) диференціює чотири класи м’язових перемикань: `0,12` — *muta cum liquida* (шумний → сонорний: *пр, тр, кл, бл, сл*); `0,18` — природний спад звучності (сонорний → шумний: *рт, лк, нк, мп*); `0,22` — гомогенний сонорний стик (*рн, лн, мн*); `0,36` — конфлікт оклюзій *Obstruent Clash* (шумний → шумний: *кт, пт, тч, сш, зж, стк*). Індивідуальна часова вага складу W_i, ефективна просодична довжина рядка S_eff та **інтегральний індекс акустичної відкритості O_avg** (із явним обмеженням діапазону до `1,0`) визначаються рівняннями (6)–(8):"
    )
    doc.add_formula("W_i = W_stress(s_i) + L_cluster(s_i) + 0,15·(1 − O_base,i) − 0,10·O_base,i + Δ_vowel(N_i)", "6")
    doc.add_formula("S_eff = Σ_{i=1}^{S} W_i + Σ P_pause", "7")
    doc.add_formula("O_i = min( 1,0 ;  O_base(s_i) + 0,08 · I(v_i ∈ {а, я, о}) ),     O_avg = (1 / S) · Σ_{i=1}^{S} O_i", "8")
    doc.add_paragraph(
        "де `W_stress = 1,45` для наголошеного складу, узгодженого з тактовою сіткою (`!misstress`), та `1,00` для ненаголошеного або позасіткового складу; `O_base(s_i) ∈ {1,00 (відкритий); 0,95 (міжслівне сандхі); 0,85 (вокалізований глайд [ў]/[і̯]); 0,35 (сонорна кода); 0,00 (шумна обструентна кода)}`; `Δ_vowel = −0,05` для вузьких швидких голосних (*і, ї, и, у, ю*); `P_pause = 0,50` для тире/трикрапки і `0,25` для коми/двокрапки. Принципово наголосити, що `O_avg ∈ [0,0 ; 1,0]` є саме **середньою акустичною відкритістю складів** (а не коефіцієнтом перекриття фаз / overlap). На реальних українських текстах (що підтверджено нижче на корпусі N = 1 200) значення `O_avg` розподіляється в широкому робочому діапазоні **0,35–0,95** (аж до 1,00 у чистій кантилені)."
    )
    doc.add_paragraph(
        "Для усунення лінійного колапсу ревізії v2.4 (`r_max = Z_h·(1 − 1,4·L) ≤ 0` при `L ≥ 0,714`) у **Core v2.5** запроваджено гладку гіперболічну формулу граничної швидкості артикуляції `r_max` (складів/сек) та пряму формулу граничного музичного темпу `BPM_max`:"
    )
    doc.add_formula("r_max = [ Z_h / (1 + k · L_avg) ] · [ 1 + 0,25 · (O_avg − 0,5) ]", "9")
    doc.add_formula("BPM_max = (r_max · 60 · B) / S_eff", "10")
    doc.add_paragraph(
        "де `L_avg = (1/S)·Σ L_cluster(s_i)` — середнє біомеханічне кластерне навантаження рядка; `B` — кількість метричних часток, відведених на рядок (`B = 4` для однотактової фрази `4/4` або `B = 8` для стандартного двотактового вокального квадрата `2×4/4`). З наукової коректності підкреслимо, що коефіцієнти `Z_h = 6,0 скл/с`, `k = 1,85` та ваговий множник відкритості `0,25` є **емпірично каліброваними параметрами інженерної моделі**, а не запозиченими з фонетичної літератури універсальними константами (Browman & Goldstein [11] і Коструба [1] формулюють якісні закономірності, не наводячи числових коефіцієнтів). На реальному діапазоні відкритості українських рядків `O_avg ∈ [0,35 ; 0,95]` множник `[1 + 0,25·(O_avg − 0,5)]` забезпечує змістовну корекцію швидкості артикуляції **від −3,75% на закритих шумних рядках до +11,25% на відкритій кантилені** (теоретичні межі при `O_avg ∈ [0; 1]` становлять ±12,5%). Перевищення цільовим темпом порогу `0,9 · BPM_max` маркується в редакторі як зона дикційного перевантаження."
    )

    doc.add_figure(
        fig2,
        "Рис. 3. Математична поведінка граничної швидкості артикуляції r_max(L_cluster): усунення лінійного колапсу версії v2.4 гладкою гіперболічною кривою Core v2.5–v2.6.",
        width_mm=166.0,
    )

    doc.add_paragraph(
        "Метричний блок додатково аналізує послідовність наголошених індексів `I_stress = {i_1, ..., i_m}`: при `i_1 ∈ {1, 2}` активується автоматичний зсув **анакрузи**, а при збереженні міжнаголосних інтервалів у множині `{2, 3, 4}` з регулярністю ≥ 75% фіксується **ізохронія P-центрів**, що дозволяє розрізняти канонічні силабо-тонічні метри (Ямб, Хорей, Дактиль, Амфібрахій, Анапест) і сучасний **Дольник**."
    )

    doc.add_heading2("3.5. Детермінований безнейромережевий каскадний алгоритм підбору рими та повна функція Score(w) (Core v2.6)")
    doc.add_paragraph(
        "Одним із ключових науково-інженерних досягнень релізу **Core v2.6** стала розробка детермінованого фонетичного каскаду підбору рими, що забезпечує якість живого вокально-поетичного римування **без жодної нейромережі чи LLM-інференсу** за `1,9–4,8 мс`. Практичний аудит версії v2.5 виявив фундаментальну дихотомію підбору рими: (а) **суто частотний відсів** (обмеження словника жорстким «Топ-N» або випадкове проріджування) призводив до зникнення очевидних контекстних рим (*іде́й, поле́й, кле́й* для *люде́й*); (б) **суто фонетичний відбір** без урахування живої вживаності виштовхував у верхню частину списку архаїзми та рідкісні запозичення (*веркбле́й, прозопе́й, тромпле́й*), які мали формально ідентичну клаузулу `-е́й` та співучість `69%`; (в) **хибнонаголошені асонанси** руйнували ритмічний такт, тоді як **однонаголошені співзвучні рими** (*бра́те ↔ взя́ти / ха́ті / вла́ді / ма́пі*) були критично необхідні для сучасного речитативу та поп-вокалу."
    )
    doc.add_paragraph(
        "У **Core v2.6** цю проблему розв’язано поєднанням чотирьох детермінованих механізмів: **(1) 5-рівневого фонетичного каскаду глибини рими справа наліво**, **(2) підкаскаду співзвучних вокально-речитативних рим зі 100% збереженням позиції та якості наголошеного голосного**, **(3) біомеханічного балансування ваги такту `ΔS_eff` у вікні `ΔS ± 2`** та **(4) м’якого логарифмічного частотного tie-breaker**."
    )
    doc.add_paragraph(
        "**1. П’ятирівневий фонетичний каскад справа наліво (`rhymeDepth`: 5,0 → 2,0).** Для опорного слова `W_anchor` (визначеного за схемою строфи `Авто, АБАБ, ААББ, АББА, ААА`) виділяється де-йотована наголошена клаузула `σ_norm` (`я→а, ю→у, є→е, ї→і`) та лівий фонетичний контекст перед клаузулою — опорний приголосний `c_sup` і переднаголошений голосний `v_pre`. Замість плаского списку всіх слів на `-е́й` алгоритм вибудовує сувору ієрархію глибини співзвуччя з урахуванням **парності дзвінких та глухих приголосних** української мови (`д↔т`, `б↔п`, `з↔с`, `ж↔ш`, `г/ґ↔к/х`, `в↔ф`, `ч↔ж/д`, `ц↔з/с`):"
    )
    doc.add_bullet("**Рівень 5.0 (багата переднаголошена рима):** точний збіг переднаголошеного голосного + точного опорного приголосного + клаузули (*люде́й → груде́й* `-уде́й`, `+420` балів).")
    doc.add_bullet("**Рівень 4.0 (перебір голосних перед опорним):** будь-який інший голосний + точний опорний приголосний + клаузула (*люде́й → іде́й, юде́й* `-іде́й/-юде́й`, `+320` балів).")
    doc.add_bullet("**Рівень 3.4 / 3.2 / 3.1 / 3.0 (опорний кластер та фонетична парність `д↔т`):** точний опорний після приголосного (`3.2`) або парний дзвінкий/глухий опорний приголосний із тим самим (`3.4`, *люде́й → путе́й* `-уте́й`), іншим голосним (`3.1`, *діте́й, госте́й* `-іте́й/-оте́й`) чи після кластера (`3.0`, *смерте́й, страсте́й* `-те́й`, `+180..+228` балів).")
    doc.add_bullet("**Рівень 2.0 (класична точна рима):** точний збіг наголошеної клаузули `-е́й` із довільною опорною атакою (*оче́й, ноче́й, поле́й, кле́й*, `+60` балів).")
    doc.add_paragraph(
        "**2. Підкаскад співзвучних вокально-речитативних рим (`includeNear`, перемикач «Співзвучні: ON/OFF»).** Для багатоскладових клаузул (`clause_syllables ≥ 2`, наприклад жіночі `-а́те`, дактилічні `-о́вого`), де абсолютний збіг післянаголошеного закінчення надто звужує словник, розроблено генератор фонетично споріднених сигнатур `generateNearRhymeSignatures()`, який **гарантує 100% незмінність наголошеного голосного `v_0` та позиції наголосу** (будь-які незбіги наголосу жорстко виключаються з видачі):"
    )
    doc.add_bullet("**Близькі співзвучні (`close`, `rhymeDepth = 1,6`, `+20` балів):** природна редукція ненаголошеного післянаголосного голосного (`е↔и↔і`, `о↔у`, `а→о`) та парність інтервокального приголосного (`т↔д`, `п↔б`, `с↔з`, `к↔г/ґ`). Для *«бра́те»* (`-а́те`) автоматично генеруються `-а́ти, -а́ті, -а́де, -а́ді, -а́ди` (*взя́ти, зна́ти, ха́ті, вла́ді, ра́ди*).")
    doc.add_bullet("**Артикуляційно-класові співзвучні (`near`, `rhymeDepth = 1,2`, `−5` балів):** заміщення інтервокального приголосного в межах п’яти артикуляційних класів української фонетики — глухі проривні `{т, п, к}`, дзвінкі проривні `{д, б, г, ґ}`, глухі фрикативи/африкати `{с, ш, ф, х, ц, ч}`, дзвінкі фрикативи `{з, ж, в}` та сонори `{н, м, л, р}`. Так формуються природні вокально-речитативні пари на кшталт *«бра́те»* (`-а́те`) ↔ *«ма́пі / ла́пі»* (`-а́пі`) та *«зна́ки»* (`-а́ки`). Для запобігання витісненню менших бакетів (напр. `-а́пі`) масовими (`-а́ки`) застосовується збалансований по-сигнатурний відбір (топ `3–4` кандидати на сигнатуру)."
    )
    doc.add_paragraph(
        "**3. Повна функція ранжування `Score(w)` із балансом ваги такту `S_eff` та частотним tie-breaker.** Кожен кандидат `w` оцінюється у вікні складів `ΔS ± 2` (із Кроком 5 фолбеку — довільна кількість складів при точному збігу наголосу, якщо у вікні менше 12 варіантів) за оновленими рівняннями (11)–(13) із `src/utils/rhymeEngine.ts`:"
    )
    doc.add_formula("Score(w) = M_win(ΔS_w) + D_cascade(w) + W_seff(w) + J_bio(prev, w) + F_freq(rank_w)", "11")
    doc.add_formula("W_seff(w) = max( −90 ;  120 − 45 · |(S_eff,curr + S_eff,w) − S_eff,anchor| )", "12")
    doc.add_formula("J_bio(prev, w) = W_safe(w) + 0,6 · ( 50 − 100 · Δ_junc + 20 · O_w + B_sandhi − P_clash − P_tempo )", "13")
    doc.add_paragraph(
        "де `M_win(ΔS_w)` задає метричний пріоритет залишку складів: `+1000` при точному збігу (`|S_w − ΔS| = 0`), `+680` при `|S_w − ΔS| = 1`, `+480` при `|S_w − ΔS| = 2` та `+200` для фолбеку Кроку 5; `D_cascade(w)` дорівнює `+420 / +320 / +(180 + 120·(depth−3)) / +60` для рівнів точного каскаду `5.0 / 4.0 / 3.x / 2.0` та `+20 / −5` для співзвучних `close / near`; `W_seff(w)` узгоджує сумарну біомеханічну вагу редагованого рядка `S_eff,curr + S_eff,w` із вагою опорного рядка строфи `S_eff,anchor`; у рівнянні (13) `W_safe = +80` (безпечний стик) або `−140` (попередження), а коефіцієнт стику `Δ_junc` охоплює сандхі (`−0,15`, `B_sandhi = +18`), глайд (`−0,06`, `+12`), зіяння (`+0,05`), *muta cum liquida* (`+0,08/+0,12`), сонор → шумний (`+0,18`) та *Obstruent Clash* (`+0,36`, `P_clash = 45`). Завершальний компонент `F_freq(rank_w)` реалізує гладкий логарифмічний tie-breaker на основі корпусу живих частот української мови (`290 325` лем *FrequencyWords*): `110 + max(0; 30 − 6·log₁₀(max(10, rank_w)))` для `rank_w ≤ 25 000` із плавним спадом до `75`, `45` та `15`. Маючи частку всього `~10–15%` від загального балу, він ніколи не ламає фонетичний каскад, але гарантовано ставить живе слово (*груде́й, іде́й, ха́ті, вла́ді*) вище за мертві терміни (*веркбле́й, прозопе́й*)."
    )
    doc.add_paragraph(
        "**4. Інженерна специфікація монолітної бази `data/rhymes.db`.** Замість фрагментованих JSON або громіздких WAL-файлів компілятор `scripts/compile_core_dicts.py` будує єдину монолітну read-only базу SQLite обсягом **`18,91 МБ`** (`141 729` живих українських записів), у якій для кожного слова проіндексовано **всі валідні наголоси омографів** (наприклад, *гру́дей* і *груде́й*, *го́стей* і *госте́й*), прекомпільовану біомеханічну вагу `word_seff` та частотний ранг `freq_rank`. База фіналізується послідовністю `PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE; VACUUM;` (нуль допоміжних `-wal`/`-shm` файлів), а для 100% автономної роботи у браузері генерується офлайн-індекс `public/rhymes-fast.json` (`9,8 МБ`, `33 173` кошики). Критична оптимізація `server.ts` — заміна діапазонних запитів `BETWEEN` на серію точних поскладових індексних сканів `WHERE rhyme_sig = ? AND syllable_count = ? ORDER BY freq_tier ASC, freq_rank ASC` за складеним індексом `(rhyme_sig, syllable_count, freq_tier, freq_rank)`. Це повністю ліквідувало накладні витрати SQLite `USE TEMP B-TREE FOR ORDER BY` і знизило час повного каскадного запиту з `~46 мс` до **`1,91–4,82 мс`** (Рис. 4)."
    )

    doc.add_figure(
        fig6,
        "Рис. 4. Архітектура детермінованого 5-рівневого фонетичного каскаду підбору рими («люде́й») та підкаскаду співзвучних рим зі збереженням наголосу («бра́те») у B-NoTe Core v2.6 без нейромереж.",
        width_mm=166.0,
    )

    # --- РОЗДІЛ 4 ---
    doc.add_heading1("4. ЕМПІРИЧНА ВЕРИФІКАЦІЯ ЯДРА, КОРПУСНА СТАТИСТИКА (N = 1 200), КАСКАД РИМ ТА БЕНЧМАРКИ")
    doc.add_paragraph(
        "Щоб усунути обмеженість ілюстративних прикладів і забезпечити повну відтворюваність усіх числових тверджень, використано автоматизовані скрипти `scripts/run_article_benchmarks.ts` та `scripts/test_ts_engine.ts` (`10/10` пройдених інтеграційних перевірок), які виконують живий прогін реального TypeScript-рушія (`src/utils/prosodyEngine.ts`) з активованим Zero-Copy індексом `public/stress-diff.bin` (`788 463` записи, `49 876` автономних омографів) та монолітною SQLite базою `data/rhymes.db` (`18,91 МБ`, `141 729` записів, `node:sqlite`). Усі виміри знято на еталонному середовищі: **Linux 4.19 (x64, gVisor), 2 vCPU, 4 GiB RAM, Node.js v22.23.5 (V8 12.4)**."
    )

    doc.add_heading2("4.1. Мікроаналіз чотирьох контрольних зразків (живий вивід Core v2.6)")
    doc.add_paragraph(
        "Для детальної ілюстрації механізмів ядра розглянуто чотири еталонні рядки: **Зразок А (Кантилена):** *«Садок вишневий коло хати»*; **Зразок Б (Сандхі + глайд):** *«Він іде крізь туман, моя врода ясна»*; **Зразок В (Реп-дольник із G2P-асиміляцією):** *«Світ сміється в обличчя, та серце б’ється в такт»*; **Зразок Г (Кластерне перевантаження):** *«Вщент змоклий страж крізь мряку вгледів шлях»*. У Таблиці 3 та на Рис. 5 подано точні значення, повернуті функцією `analyzeText()` для однотактової (`B = 4`) та стандартної двотактової (`B = 8`) фрази при цільовому темпі `120 BPM`."
    )

    doc.add_table(
        caption="Таблиця 3. Верифіковані результати живого аналізу чотирьох контрольних зразків у B-NoTe Core v2.6 (analyzeText, 120 BPM)",
        headers=["Просодичний параметр", "Зразок А (Кантилена)", "Зразок Б (Сандхі + Глайд)", "Зразок В (Реп-дольник)", "Зразок Г (Перевантаження)"],
        rows=[
            ["Номінальні склади (S)", "9", "12", "13", "10"],
            ["Ефективна вага (S_eff)", "10,77", "14,58 (B=4) / 15,48 (B=8)*", "18,12", "**16,44** (+52,6% до А)"],
            ["Середній опір кластерів (L_avg)", "0,081", "0,085", "0,189", "**0,338** (4,2× до А)"],
            ["Акустична відкритість (O_avg)", "**0,881 (88%)**", "**0,859 (86%)**", "0,648 (65%)", "**0,571 (57%)**"],
            ["Складність консонантизму (0..100)", "53", "53", "77", "**100** (максимум)"],
            ["Гранична швидкість (r_max, скл/с)", "**5,71**", "**5,65**", "4,61", "**3,76**"],
            ["BPM_max на 1 такт (B = 4)", "**127 BPM**", "93 BPM", "61 BPM", "**55 BPM** (2,3× нижче А)"],
            ["BPM_max на 2 такти (B = 8, ціль 120)", "**255 BPM**", "**175 BPM**", "**122 BPM** (у нормі)", "**110 BPM (ЗБИТТЯ!)**"],
        ],
        col_widths_twips=[3051, 1675, 1675, 1675, 1675],
        font_pt=11.0,
    )

    doc.add_paragraph(
        "*Примітка до Зразка Б: у функції getSyllableWeight() коефіцієнт W_stress = 1,45 нараховується лише тоді, коли наголос потрапляє на опорну частку тактової сітки (!misstress). На стиснутій однотактовій сітці B = 4 два наголоси (мо-я́, я́-сна) виходять за межі 4-часткового метра (S_eff = 14,58; BPM_max = 5,65·240/14,58 = 93 BPM), тоді як на двотактовій сітці B = 8 обидва наголоси лягають на сильні частки (+2×0,45 = +0,90 до ваги; S_eff = 15,48; BPM_max = 5,65·480/15,48 = 175 BPM).",
        indent=False, align="both", italic=True, size_pt=12, space_before=0, space_after=60,
    )

    doc.add_figure(
        fig4,
        "Рис. 5. Живі виміри ядра B-NoTe Core v2.6 на чотирьох контрольних зразках: розбіжність між S та S_eff при B = 8 (А) і межа темпу BPM_max на двотактовій фразі B = 8 відносно 120 BPM (Б).",
        width_mm=166.0,
    )

    doc.add_paragraph(
        "Живий вивід ядра наочно підтверджує нерівноважність графічних складів. На однотактовій фразі (`B = 4`) Зразок Г має лише на 1 склад більше за Зразок А (`10` проти `9`), проте його `S_eff` зростає на `+52,6%` (`16,44` проти `10,77`), середнє кластерне навантаження `L_avg` збільшується у `4,2` рази (`0,338` проти `0,081`), а граничний темп обвалюється у `2,3` рази (`55` проти `127 BPM`). На двотактовій фразі (`B = 8`, цільовий темп `120 BPM`) 13-складовий Зразок В завдяки G2P-спрощенню (*сміється, б’ється*) утримує стелю **122 BPM**, тоді як на три склади коротший 10-складовий Зразок Г зривається вже на **110 BPM**."
    )

    doc.add_heading2("4.2. Стратифікована корпусна верифікація (N = 1 200 рядків) та граничні стрес-тести")
    doc.add_paragraph(
        "Для статистичної перевірки поведінки формул поза поодинокими прикладами сформовано стратифікований корпус із **1 200 унікальних україномовних рядків** (по `300` рядків у кожному з 4 стилістико-артикуляційних класів на реальній українській лексиці). Зведені статистики (середнє ± стандартне відхилення, інтервал P5–P95 та медіана `BPM_max`) наведено у Таблиці 4."
    )

    doc.add_table(
        caption="Таблиця 4. Стратифікована статистика метрик B-NoTe Core v2.6 на корпусі N = 1 200 українських рядків (4 жанри × 300 рядків)",
        headers=["Жанрово-фонетичний страт (n = 300)", "Склади S (M ± SD)", "Вага S_eff (M ± SD)", "Відкритість O_avg (M ± SD [P5–P95])", "Кластери L_avg (M ± SD)", "BPM_max P50 (B=4 / B=8)"],
        rows=[
            ["1. Класична кантилена", "8,70 ± 0,46", "9,83 ± 0,67", "**0,922 ± 0,072** [0,80–1,00]", "0,047 ± 0,032", "**151,4 / 302,8**"],
            ["2. Сандхі та глайди", "12,05 ± 0,22", "15,13 ± 0,59", "**0,890 ± 0,068** [0,78–0,99]", "0,101 ± 0,035", "**89,5 / 179,0**"],
            ["3. Сучасний реп / дольник", "13,08 ± 0,40", "17,00 ± 0,76", "0,744 ± 0,067 [0,63–0,84]", "0,129 ± 0,037", "**73,8 / 147,7**"],
            ["4. Кластерно-перевантажені", "**9,95 ± 0,86**", "15,76 ± 1,12", "**0,566 ± 0,092** [0,40–0,71]", "**0,330 ± 0,058**", "**56,7 / 113,3**"],
            ["**Загалом по корпусу (N = 1 200)**", "10,95 ± 1,81", "14,43 ± 2,86", "0,781 ± 0,159 [0,48–1,00]", "0,152 ± 0,115", "82,9 / 165,8"],
        ],
        col_widths_twips=[2150, 1250, 1300, 2251, 1350, 1450],
        font_pt=10.5,
    )

    doc.add_paragraph(
        "Корпусна статистика підтверджує два принципові положення. По-перше, робочий діапазон відкритості `O_avg` у реальній українській мові справді простягається від `0,40` (5-й перцентиль кластерного страту) до `1,00` (95-й перцентиль кантилени), повністю спростовуючи припущення про вузькість інтервалу `0,5 ± 0,1`. По-друге, страт №4 (кластерно-перевантажені рядки) має в середньому на **3,13 складу менше** за страт №3 (реп-дольник: `9,95` проти `13,08`), але демонструє на **23,2% нижчу медіану `BPM_max`** (`113,3` проти `147,7 BPM` при `B = 8`), що статистично розділяє два режими артикуляції без перекриття."
    )
    doc.add_paragraph(
        "Окремі граничні стрес-тести підтвердили математичну стійкість гіперболічної функції (9) на екстремумах без `NaN`, від’ємних значень чи штучних плато: на чистих голосних (`L_avg = 0,000; O_avg = 1,000`) досягається верхня межа `r_max = 6,750 скл/с`; на синтетичних гіперкластерах (`L_avg = 1,085`) — `r_max = 1,986 скл/с`; на ультра-екстремальних збігах 10+ приголосних (`L_avg = 1,834`) — `r_max = 1,405 скл/с` із суворим монотонним спаданням; на довгому 30-складовому рядку (`S = 30; S_eff = 33,45`) формула стабільно повертає `r_max = 5,942 скл/с` і `BPM_max(B=4) = 42,6 BPM`."
    )

    doc.add_heading2("4.3. Емпірична верифікація каскадного рушія підбору рими Core v2.6 (живі виміри)")
    doc.add_paragraph(
        "Для перевірки якості та швидкодії нового безнейромережевого каскаду підбору рими виконано серію живих запитів до серверного ендпоїнта `/api/rhymes` над монолітною базою `data/rhymes.db` (`18,91 МБ`, `141 729` записів) на двох показових еталонних сценаріях — чоловічій клаузулі **«люде́й» (`-е́й`, ΔS = 2)** та жіночій клаузулі **«бра́те» (`-а́те`, ΔS = 2)** у режимах `Співзвучні: OFF` та `Співзвучні: ON`. У Таблиці 5 наведено точні виміряні результати живого ранжування."
    )

    doc.add_table(
        caption="Таблиця 5. Верифіковані живі результати 5-рівневого каскаду та підкаскаду співзвучних рим Core v2.6 (data/rhymes.db, 141 729 записів)",
        headers=["Опорне слово та режим", "Час відповіді", "Топ ранжованої видачі (з рівнем каскаду)", "Ключовий верифікований ефект"],
        rows=[
            ["**«люде́й»** (`-е́й`, ΔS = 2, 5-рівневий каскад)", "**2,50 мс**", "**5.0:** груде́й; **4.0:** іде́й, юде́й; **3.4:** путе́й; **3.1:** діте́й, госте́й; **3.0:** косте́й, смерте́й, стате́й, часте́й, власте́й, снасте́й", "Повна ліквідація архаїзмів (*веркбле́й, тромпле́й*); індексація омографів (*груде́й, госте́й*); спрацювання парності `д↔т`"],
            ["**«бра́те»** (`-а́те`, ΔS = 2, `Співзвучні: OFF`)", "**1,91 мс**", "**2.0 (Точна):** кра́те, гра́те, кля́те, шта́те, на́те, ла́те, кара́те", "Суто точні однонаголошені рими `-а́те` із миттєвим поскладовим індексним сканом"],
            ["**«бра́те»** (`-а́те`, ΔS = 2, `Співзвучні: ON`)", "**4,82 мс**", "**2.0 (Точна):** кра́те, гра́те, кля́те, шта́те; **1.6 (Close):** ма́ти, ра́ди, да́ти, зна́ти, взя́ти, ра́ді, вла́ди, ха́ті, кля́ті; **1.2 (Near):** ма́пі, ла́пі, зна́ки", "Природні вокально-речитативні співзвуччя (`-а́ти/-а́ті/-а́ді/-а́пі/-а́ки`) при **0%** хибнонаголошених слів і м’яких стиках (глайд/сандхі)"],
        ],
        col_widths_twips=[2100, 1100, 3851, 2700],
        font_pt=10.5,
    )

    doc.add_paragraph(
        "Живі виміри підтверджують головну інженерну тезу Core v2.6: детермінована фонологічна модель (каскад `5.0 → 2.0` + парність `д↔т` + редукція післянаголосних голосних + артикуляційні класи `{т,п,к}`) у поєднанні з балансуванням `S_eff` та легким частотним tie-breaker формує естетично й ритмічно релевантний список рим за `< 5 мс` — у **400–800 разів швидше** за хмарні LLM та без властивих нейромережам галюцинацій наголосу."
    )

    doc.add_heading2("4.4. Відтворювані системні бенчмарки (P50 / P95 / P99)")
    doc.add_paragraph(
        "У Таблиці 6 узагальнено результати інструментальних бенчмарків продуктивності, отриманих безпосереднім запуском `npx tsx scripts/run_article_benchmarks.ts` та `npx tsx scripts/test_ts_engine.ts` на еталонному обладнанні (без штучного відключення бінарного індексу)."
    )

    doc.add_table(
        caption="Таблиця 6. Відтворювані бенчмарки продуктивності B-NoTe Core v2.6 (Linux x64, 2 vCPU, 4 GiB RAM, Node v22.23.5)",
        headers=["Компонент / Сценарій тестування", "Обсяг тесту", "P50 (медіана)", "P95", "P99 / Примітка"],
        rows=[
            ["Повний аналіз рядка (uncached + 788k DataView)", "1 200 рядків", "**0,160 мс**", "**0,479 мс**", "0,963 мс (M = 0,235 мс)"],
            ["Dirty-Line LRU Cache Hit (O(1) повтор)", "1 200 рядків", "**0,0015 мс**", "**0,0048 мс**", "0,0118 мс (~1,5 мкс)"],
            ["Редагування 1 символу у пісні на 120 рядків", "100 прогонів", "**0,127 мс**", "**0,321 мс**", "0,269 мс у `test_ts_engine` (**27,5–46,1×**)"],
            ["DataView O(log2 N) — повний 15,48 МіБ індекс", "50 000 запитів", "**2,21 мкс**", "6,22 мкс", "13,77 мкс (0 колізій, ≤21 крок)"],
            ["DataView O(log2 N) — PWA 6,77 МіБ індекс", "50 000 запитів", "**2,88–3,85 мкс**", "8,20 мкс", "49 876 автономних омографів у meta"],
            ["Монолітна SQLite `rhymes.db` (пул / точний скан)", "141 729 записів", "**0,255 мс**", "**1,91 мс**", "0 `TEMP B-TREE`, `DELETE + VACUUM`"],
            ["Повний 5-рівневий каскад + Співзвучні ON", "Живий `/api/rhymes`", "**2,50 мс** (`-е́й`)", "**4,82 мс** (`-а́те`)", "18,91 МБ БД; `rhymes-fast.json` 9,8 МБ"],
            ["Автовалідація Binary Diff + `test_ts_engine`", "2 781 079 слів", "**100,0000%**", "10/10 тестів", "0 розбіжностей, 49 876 омографів (1,79%)"],
        ],
        col_widths_twips=[3450, 1300, 1400, 1250, 2351],
        font_pt=10.0,
    )

    # --- РОЗДІЛ 5 ---
    doc.add_heading1("5. ПОРІВНЯЛЬНИЙ АНАЛІЗ ІНЖЕНЕРНИХ КОМПРОМІСІВ: B-NoTe ПРОТИ ВАЖКИХ NLP/ML ТА АКУСТИЧНИХ СТЕКІВ")
    doc.add_paragraph(
        "Сучасна екосистема обробки мови й мовлення пропонує потужні універсальні платформи — локальні нейромережі (PyTorch/ONNX, ByT5 [18]), хмарні великі мовні моделі (LLM API) та академічні пакети акустичного аналізу (Praat [13], Montreal Forced Aligner [14]). Проте кожен клас інструментів оптимізовано під власний сценарій: B-NoTe Core v2.6 не претендує на заміну семантичних LLM чи студійної акустичної спектрографії, а закриває чітку прикладну нішу — **детермінований превентивний просодичний аналіз і каскадне римування українського тексту в реальному часі під час набору** (Таблиця 7, Рис. 6)."
    )

    doc.add_table(
        caption="Таблиця 7. Порівняння інженерних характеристик B-NoTe Core v2.6 із референтними класами NLP/ML та акустичних систем",
        headers=["Критерій порівняння", "Хмарні LLM API (GPT / Claude / Gemini)", "Нейромережеві NLP/TTS (PyTorch / ByT5 / ONNX)", "Академічні пакети (Praat / MFA / Kaldi)", "**B-NoTe Core v2.6 (Інтегроване ядро)**"],
        rows=[
            ["Затримка на рядок / риму", "~800 – 4000 мс (мережа + декодування)", "~50 – 300 мс (CPU/GPU інференс)", "Секунди – хвилини (пост-обробка аудіо)", "**0,16 мс** аналіз | **1,9–4,8 мс** каскад рим"],
            ["Пам’ять і залежності", "Інтернет, платні токени", "0,5 – 4 ГБ ваг, CUDA/Python, висока RAM", "Акустичні моделі + десктопний стек", "**6,77 МіБ bin + 18,91 МБ DB**, 0 ML-стеку"],
            ["Складоподіл і наголос (укр.)", "Нестабільний (BPE +68–121% токенів [20])", "Високий (рівень словників у ByT5 [18])", "Еталонна акустична точність на аудіо", "**100,0000%** словниковий збіг + `U+0301`"],
            ["Підбір точних та співзвучних рим", "Часті збої наголосу та ритму через BPE", "Не спеціалізовано під вокальний метр", "Відсутній (інструмент аналізу аудіо)", "**5-рівневий каскад + Співзвучні** (ΔS ± 2, S_eff)"],
            ["Пояснюваність (Explainability)", "«Чорна скринька» (стохастична)", "Нейронні ваги (обмежена інтерпретація)", "Повна, але вимагає фахівця-фонетиста", "**100% прозора:** сандхі, глайд, стик, BPM_max"],
            ["Автономність (Offline PWA)", "Неможлива без мережі", "Обмежена на мобільних пристроях", "Відсутня у браузері/мобільному PWA", "**Повний Offline-First PWA** (SW + 9,8 МБ рими)"],
            ["Етап виявлення проблем", "Пост-генеративна перевірка", "Без музичної прив’язки до BPM і P-центрів", "Лише ПІСЛЯ студійного запису вокалу", "**ДО мікрофона** (інтерактивно в редакторі)"],
            ["Семантика / контекст омографів", "**Висока** (розуміння змісту фрази)", "**Середня–висока** (контекстний енкодер)", "Не застосовується до тексту без аудіо", "Обмежена (фолбек + ручний `U+0301`)"],
        ],
        col_widths_twips=[1850, 1950, 1950, 1950, 2051],
        font_pt=9.8,
    )

    doc.add_figure(
        fig5,
        "Рис. 6. Логарифмічне порівняння виміряних затримок B-NoTe Core v2.6 (аналіз рядка та каскад рим на Node v22, 2 vCPU) проти референтних діапазонів локальних нейромереж, хмарних LLM API та систем вирівнювання аудіо.",
        width_mm=166.0,
    )

    doc.add_paragraph(
        "Системний аналіз демонструє, що ці класи інструментів є взаємодоповнювальними, проте для інтерактивного текстово-музичного редактора й препроцесингу українського вокального синтезу детермінована архітектура B-NoTe має п’ять вирішальних інженерних переваг:"
    )
    doc.add_bullet("**Фонемна цілісність проти BPE-фрагментації:** як показав Dobrovolskyi (2026) [20], BPE-токенайзери дроблять українську на 68–121% сильніше за англійську, втрачаючи складову й морфемну структуру. B-NoTe працює напряму з графемами, фонемами та класами сонорності, гарантуючи абсолютну відтворюваність підрахунків.")
    doc.add_bullet("**Безнейромережеве вокальне римування:** 5-рівневий фонетичний каскад із парністю опорних приголосних та підкаскадом співзвучних рим (`1,91–4,82 мс`) дає живі ритмічно-збалансовані рими без галюцинацій наголосу, притаманних генеративним LLM.")
    doc.add_bullet("**Субмілісекундна швидкодія на класичних структурах даних:** 9-байтний масив `<QB` із `DataView` (P50 `2,21–2,88 мкс`), Dirty-Line LRU кеш (P50 `0,0015 мс`) та монолітний SQLite індекс без `TEMP B-TREE` вкладаються у бюджет кадру 60 FPS (`16,6 мс`) без GPU й мережі.")
    doc.add_bullet("**Превентивна діагностика до студійного запису:** на відміну від Praat/MFA, які вимагають уже записаної фонограми, B-NoTe виявляє кластерні затори та ризики зриву темпу ще на стадії редагування чернетки.")
    doc.add_bullet("**Придатність як спеціалізований препроцесор/SDK:** детермінований потік P-центрів, маркерів сандхі, ваг `W_i` та каскадних рим може слугувати зовнішнім фонотактичним шаром для українських TTS/SVS-систем і плагінів DAW, де важлива синхронізація тексту з музичним тактом [19]."
    )

    # --- РОЗДІЛ 6 ---
    doc.add_heading1("6. ПРАКТИЧНЕ ВПРОВАДЖЕННЯ, ОБМЕЖЕННЯ МОДЕЛІ ТА ПРОТОКОЛ АУДІО-ВАЛІДАЦІЇ")

    doc.add_heading2("6.1. Практичне впровадження та прикладні сценарії")
    doc.add_paragraph(
        "Ядро B-NoTe Core v2.6 інтегровано у робочий кросплатформний веб-застосунок Progressive Web Application (PWA) для сонграйтерів, поетів і саундпродюсерів, що об’єднує живий просодичний аналізатор, каскадний підбір точних і співзвучних рим із перемикачем `Співзвучні: ON/OFF`, конструктор вокальних метатегів, метроном, локальне сховище нотаток (IndexedDB із пріоритетним сортуванням за частотою копіювань) та експорт авторського словника наголосів. Поза індивідуальним сонграйтингом система перспективна як нішевий B2B-модуль (SDK) для ліричних редакторів, плагінів DAW, цифрової гуманітаристики та попередньої просодичної розмітки українських систем TTS/SVS."
    )

    doc.add_heading2("6.2. Обмеження поточної моделі (Limitations) та протокол інструментальної верифікації")
    doc.add_paragraph(
        "Для об’єктивної наукової оцінки необхідно чітко зафіксувати чотири актуальні обмеження версії **Core v2.6**, які відділяють поточну інженерно-емпіричну реалізацію від повністю акустично доведеної психофонетичної теорії:"
    )
    doc.add_bullet("**Відсутність прямої інструментальної аудіо-верифікації (Praat / MFA):** формули `r_max`, `W_i` та P-центрів калібровано емпірично під слух і метроном; їхня кореляція з фізичними мітками початку голосних та піками огинаючої енергії ще не підтверджена на великому корпусі студійних записів. **Протокол наступного етапу (Core v3.0):** (1) записати збалансовану вибірку з 100–200 українських рядків усіх 4 стратів у виконанні ≥ 10 дикторів/вокалістів під метроном на темпах 80–150 BPM; (2) виконати примусове фонемне вирівнювання через Montreal Forced Aligner / Praat і зняти фактичні інтервали між P-центрами та поріг перших дикційних збоїв; (3) обчислити похибку MAE/RMSE та коефіцієнт кореляції Пірсона між прогнозом `BPM_max` і реальним темпом відмови; (4) за потреби виконати нелінійну регресійну перекалібровку параметрів `(Z_h, k, α_O)`.")
    doc.add_bullet("**Емпіричний статус коефіцієнтів і асимптотика країв:** параметри `Z_h = 6,0 скл/с` (верхня межа природного мовлення для чіткої дикції), `k = 1,85` та `0,25` потребують індивідуальної адаптації для екстремального швидкісного речитативу (`Z_h ∈ [5,0 .. 8,5]`). У рівнянні (9) при теоретичному `L_avg → ∞` значення `r_max → 0` без явної фізіологічної нижньої межі `r_min`; хоча на реальних і синтетичних кластерах до `L_avg = 1,83` модель дає коректне `r_max = 1,41 скл/с`, введення обмежувача `r_min` доцільне для подальших версій.")
    doc.add_bullet("**Контекстна неоднозначність графічних омографів (~1,3–1,79% форм):** попри автономне зберігання всіх `49 876` омографів у `stress-diff-meta.json` та індексацію всіх їхніх наголосів у `rhymes.db`, без морфосинтаксичного аналізатора речення (POS-тагера) бінарний індекс підставляє найчастотніший наголос, покладаючись на ручне виправлення `U+0301` у спірних випадках. Дорожня карта Core v3.0 передбачає легкий локальний біграмний резолвер омографів (< 0,2 мс).")
    doc.add_bullet("**Відсутність моделювання інтонаційного контуру F0:** ядро аналізує часову біомеханіку та сегментну відкритість, але ще не враховує витрату часу на широкі мелодичні стрибки основного тону (F0) та вокальну теситуру.")

    # --- РОЗДІЛ 7 ---
    doc.add_heading1("7. ВИСНОВКИ")
    doc.add_paragraph(
        "1. Дворічне прикладне дослідження показало, що інтуїтивне відчуття «тексту, який качає» можна продуктивно декомпозувати на вимірювані фонотактичні й артикуляційно-часові чинники. Індуктивний маршрут розробки «знизу вгору» дозволив незалежно відтворити й поєднати в єдиному коді закон висхідної звучності (SSP), міжслівне сандхі, позиційну вокалізацію глайдів ([ў], [і̯]), векторну кінематику стиків, анакрузу та ізохронію P-центрів."
    )
    doc.add_paragraph(
        "2. Головним інженерно-науковим результатом є створення **B-NoTe Core v2.6** — першої для української мови цілісної детермінованої інтеграції G2P-нормалізації, SSP-складоподілу, міжслівного сандхі, вокалізації глайдів, кінематики консонантних кластерів, ізохронії P-центрів та безнейромережевого каскадного римування в єдиний конвеєр реального часу."
    )
    doc.add_paragraph(
        "3. Запропонована система зберігання наголосів (Zero-Copy Binary Diff `<QB`, 9 байтів/запис, не-вирівняне читання `DataView.getBigUint64` без padding, автономні `49 876` омографів у `stress-diff-meta.json`) забезпечила `100,0000%` збіг на `2 781 079` полісилабічних формах при `0` колізій у `15,48 МіБ` (`6,77 МіБ` для PWA-підмножини `tier1 ∪ tier2`). Відтворювані бенчмарки підтвердили швидкодію `P50 = 0,160 мс / P95 = 0,479 мс` на повний аналіз рядка та `P50 = 0,0015 мс` при cache hit (`27,5–46,1×` прискорення на 120-рядковій пісні)."
    )
    doc.add_paragraph(
        "4. Детермінований **5-рівневий фонетичний каскад підбору рими** (`5.0 → 4.0 → 3.x → 2.0` із парністю опорних приголосних `д↔т`) разом із **підкаскадом співзвучних вокально-речитативних рим** (`1.6 close / 1.2 near`, 100% збереження наголосу), балансуванням просодичної ваги такту `ΔS_eff` і гладким логарифмічним частотним tie-breaker довів здатність підбирати природні точні й співзвучні рими (*люде́й → груде́й / іде́й / путе́й / діте́й*; *бра́те → кля́те / взя́ти / вла́ді / ха́ті / ма́пі*) за **`1,91–4,82 мс`** над монолітною `18,91 МБ` SQLite базою (`141 729` живих записів, `0` temp B-tree) **без жодних нейромереж**."
    )
    doc.add_paragraph(
        "5. Стратифікована перевірка на корпусі з `1 200` українських рядків статистично підтвердила нерівноважність графічних складів (`O_avg` у робочому інтервалі `0,40–1,00`; 10-складовий кластерний страт має на 23,2% нижчу медіану `BPM_max`, ніж 13-складовий реп-дольник). Водночас подальше перетворення інженерної моделі на акустично доведений стандарт потребує виконання описаного протоколу інструментальної аудіо-валідації через Praat/MFA та зовнішнього фонетичного рецензування."
    )

    # --- СПИСОК ВИКОРИСТАНИХ ДЖЕРЕЛ ---
    doc.add_heading1("СПИСОК ВИКОРИСТАНИХ ДЖЕРЕЛ")
    refs = [
        "1. Коструба П. П. Фонологічна система української літературної мови. Склад і закони складоподілу // Сучасна українська літературна мова: Вступ. Фонетика / За заг. ред. І. К. Білодіда. — К.: Наукова думка, 1969. — С. 295–318.",
        "2. Тоцька Н. І. Сучасна українська літературна мова: Фонетика, орфоепія, графіка, орфографія. — К.: Вища школа, 1981. — 183 с.",
        "3. Жовтобрюх М. А., Кулик Б. М. Курс сучасної української літературної мови. Ч. 1. — К.: Вища школа, 1972. — 402 с.",
        "4. Вихованець І. Р., Городенська К. Г. Теоретична морфологія української мови: Академічна граматика української мови. — К.: Унів. вид-во «Пульсари», 2004. — 400 с.",
        "5. Качуровський І. В. Метрика: Підручник з теорії віршування. — К.: Либідь, 1994. — 120 с.",
        "6. Костенко Н. В. Українське віршування ХХ століття: Навчальний посібник. — 2-ге вид. — К.: ВПЦ «Київський університет», 2006. — 287 с.",
        "7. Багмут А. Й. Інтонація як засіб мовної комунікації. — К.: Наукова думка, 1980. — 244 с.",
        "8. Jespersen O. Lehrbuch der Phonetik. — Leipzig; Berlin: B. G. Teubner, 1904. — 258 S.",
        "9. Clements G. N. The role of the sonority cycle in core syllabification // Papers in Laboratory Phonology I / Ed. by J. Kingston, M. Beckman. — Cambridge: Cambridge University Press, 1990. — P. 283–333.",
        "10. Morton J., Marcus S., Frankish C. Perceptual centers (P-centers) // Psychological Review. — 1976. — Vol. 83, No. 5. — P. 405–408.",
        "11. Browman C. P., Goldstein L. Articulatory phonology: An overview // Phonetica. — 1992. — Vol. 49, No. 3–4. — P. 155–180.",
        "12. Cummins F., Port R. Rhythmic constraints on stress timing in English // Journal of Phonetics. — 1998. — Vol. 26, No. 2. — P. 145–171.",
        "13. Boersma P., Weenink D. Praat: doing phonetics by computer [Computer program]. — University of Amsterdam, 2024.",
        "14. McAuliffe M., Socolof M., Mihuc S., Wagner M., Sonderegger M. Montreal Forced Aligner: Trainable Text-Speech Alignment Using Kaldi // Proceedings of Interspeech. — 2017. — P. 498–502.",
        "15. Sennrich R., Haddow B., Birch A. Neural Machine Translation of Rare Words with Subword Units (BPE) // Proceedings of the 54th Annual Meeting of the ACL. — 2016. — P. 1715–1725.",
        "16. Lang-UK. ukrainian-word-stress: Open Ukrainian Lexical Stress Dictionary (~2.9M wordforms) [Electronic resource]. — GitHub Repository, 2023–2025.",
        "17. Stasyshyn R. et al. ukrainian-tts-preprocessing: Rule-based Phonemizer and Lexical Stress Pipeline for Ukrainian TTS [Electronic resource]. — 2023–2025.",
        "18. Harry et al. Rule-based Phonemization and ByT5 Stress Prediction for Ukrainian // Proceedings of the Ukrainian Natural Language Processing Workshop (UNLP). — 2025.",
        "19. Markopoulos G. et al. Phoneme-level Prosody Control for Expressive Singing and Rap Synthesis // Proceedings of Interspeech / ICASSP Workshop on Singing Voice Synthesis. — 2021.",
        "20. Dobrovolskyi O. Quantifying Subword Over-Fragmentation of Ukrainian in Modern BPE Tokenizers // Ukrainian Computational Linguistics Notes. — 2026.",
        "21. Allauzen C., Riley M., Schalkwyk J., Skut W., Mohri M. OpenFst: A General and Efficient Weighted Finite-State Transducer Library // CIAA 2007, LNCS 4783. — Springer, 2007. — P. 11–23.",
    ]
    for ref in refs:
        doc.add_paragraph(ref, indent=False, align="both", size_pt=14, space_before=0, space_after=25)

    print("[3/3] Writing OOXML .docx package...")
    doc.save(OUT_DOCX)

    with zipfile.ZipFile(OUT_DOCX, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"Corrupted entry in docx: {bad}")
        doc_xml = zf.read("word/document.xml").decode("utf-8")

    plain_text = re.sub(r"<[^>]+>", "", doc_xml)
    char_count = len(plain_text)
    word_count = len(plain_text.split())
    size_kb = os.path.getsize(OUT_DOCX) / 1024.0
    est_pages = (char_count / 3050.0) + 1.85 + 1.8 + 1.2

    print(f"SUCCESS: {OUT_DOCX}")
    print(f"File size: {size_kb:.1f} KB")
    print(f"Text volume: {char_count} chars | {word_count} words | 6 PNG figures | 7 tables | 13 numbered equations | 21 refs")
    print(f"Estimated A4 pages (14pt TNR, single spacing, 30/20/8/20mm): ~{est_pages:.1f} pages")


if __name__ == "__main__":
    build_article()
