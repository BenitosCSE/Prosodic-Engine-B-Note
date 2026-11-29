# BENITO Design System — Повна специфікація стилю

> **Еталонний стандарт візуальної мови та UX-архітектури для екосистеми PWA-додатків BENITO** (створено на базі еталонної реалізації **B-NoTe**).  
> Призначений для прямого підключення до ТЗ та системних промптів, щоб кожен новий додаток виглядав і відчувався як частина єдиної лінійки продуктів.

---

## 1. Філософія та візуальний архетип

**Архетип:** *Obsidian & Anodized Metal + Molten Warm Orange* (Студійний моноліт, тактильний преміум dark-mode).

Додаток у стилі **BENITO** візуально нагадує дороге студійне обладнання або преміальний промисловий прилад із чорного анодованого алюмінію, димчастого скла та теплих бурштиново-оранжевих індикаторів:

- **Тільки темна тема за замовчуванням** — глибокий матовий обсидіан (`#070708`–`#141417`), без сліпучих білих поверхонь.
- **Один домінантний акцент** — розплавлений оранжевий (`#ff6b00` → `#ff9e00` → `#ffd080`). Усе другорядне — нейтральний графіт і холодно-сірий текст.
- **Світло зверху (Top Specular Rim-Light)** — кожна картка й панель має тонкий внутрішній відблиск по верхньому краю (`inset 0 1px 0 rgba(255,255,255,0.1)`), що створює відчуття фізичної товщини металу та скла.
- **Візуальна дисципліна** — висока інформаційна щільність там, де це потрібно (бейджі, індикатори, метрики), але без «візуального шуму» та кислотних кольорів.
- **Mobile-first PWA-ергономіка** — миттєвий тактильний відгук, безпечні відступи під вирізи екранів (`safe-area`), нативна поведінка на телефоні й зібраний «студійний моноліт» на десктопі.

---

## 2. Палітра кольорів і дизайн-токени

### 2.1. Базові поверхні (Obsidian & Graphite)

| Токен / Призначення | Значення | Використання |
|---|---|---|
| `--color-matte-black` | `#080809` | Глибока підкладка, фон скролбару, оверлей завантаження |
| Canvas Base | `#070708` → `#101013` | Вертикальний градієнт `body` |
| `--color-matte-gray` | `#141417` | Панелі налаштувань, вторинні поверхні |
| Card Surface (mobile) | `linear-gradient(165deg, rgba(28,28,34,0.94), rgba(15,15,19,0.97))` | Картки `.matte-card` без важкого блюру на мобільних |
| Card Surface (desktop) | `linear-gradient(165deg, rgba(28,28,33,0.78), rgba(15,15,18,0.88))` + `blur(16px)` | Картки `.matte-card` на десктопі |
| Dock Glass Surface | `linear-gradient(180deg, rgba(28,28,34,0.88), rgba(12,12,15,0.94))` + `blur(24px)` | Плаваючий нижній док `.luxury-dock` |
| Elevated Popover | `rgba(17, 19, 25, 0.98)` (`#111319/98`) | Випадаючі меню, автокомпліти, контекстні панелі |
| Input / Recessed Well | `rgba(0, 0, 0, 0.40)` – `rgba(0, 0, 0, 0.60)` | Інпути, вкладені контейнери сегментованих кнопок |

### 2.2. Фірмовий акцент (Molten Orange)

| Токен / Призначення | Значення | Використання |
|---|---|---|
| `--color-orange-accent` | `#ff6b00` | Основний акцент, активні стани, фокус, `theme-color` |
| `--color-orange-glow` | `#ff9e00` | Тепле світіння, вторинна точка градієнтів |
| `--orange-gradient` | `linear-gradient(90deg, #ff6b00 0%, #ffb340 100%)` | Бордери, прогрес-бари, акценти |
| Text Gradient | `linear-gradient(95deg, #ff6b00 0%, #ffae33 65%, #ffd280 100%)` | Заголовки модалок і ключових секцій (`.orange-text-gradient`) |
| Metallic Title Gradient | `linear-gradient(180deg, #ffd080 0%, #ff8c00 45%, #ff5500 100%)` | Головний бренд-титул (`.premium-title-effect`) |
| 3D Primary Button | `bg-gradient-to-br from-[#ffa233] via-[#ff6b00] to-[#e05500]` | Головна CTA / FAB-кнопка з чорною іконкою (`text-black`) |
| Soft Active Fill | `rgba(255, 107, 0, 0.15)` – `0.20` + border `0.40` – `0.60` | Активні фільтри, теги, кнопки тулбару |

### 2.3. Текст і рамки (Hierarchy & Hairlines)

- **Основний текст:** `#e5e7eb` (`text-gray-200`) / заголовки `#f3f4f6` (`text-gray-100`)
- **Вторинний текст / описи:** `#9ca3af` (`text-gray-400`)
- **Мікро-лейбли / службова мета:** `#6b7280` (`text-gray-500`)
- **Плейсхолдери / порожні стани:** `#4b5563` (`text-gray-600`)
- **Контраст на оранжевій заливці:** **завжди** `#000000` (`text-black`, `font-bold`) — ніколи білий текст на `#ff6b00` у дрібних елементах.
- **Сходинка прозорості рамок:**
  - `rgba(255, 255, 255, 0.05)` — делікатні розділювачі панелей
  - `rgba(255, 255, 255, 0.075)` — стандартний бордер `.matte-card`
  - `rgba(255, 255, 255, 0.10)` — інпути, другорядні кнопки, внутрішній верхній блік
  - `rgba(255, 255, 255, 0.20)` — hover-стан нейтральних кнопок
  - `rgba(255, 107, 0, 0.30–0.60)` — активний/фокусний акцентний бордер

### 2.4. Семантичні статуси (приглушені, у темному ключі)

Усі статуси будуються за формулою: **напівпрозора підкладка `10–20%` + рамка `25–40%` + світлий відтінок тексту `300–400`**:

| Семантика | Підкладка | Рамка | Текст / Іконка | Приклад |
|---|---|---|---|---|
| **Успіх / Готово / Збережено** | `bg-emerald-500/15` | `border-emerald-500/30` | `text-emerald-400` / `emerald-300` | Saved, Copied, норма |
| **Увага / Попередження** | `bg-amber-500/15` | `border-amber-400/40` | `text-amber-300` | Граничне значення, увага |
| **Помилка / Видалення / Критично** | `bg-red-500/15`–`20` | `border-red-500/30`–`40` | `text-red-400` / `red-500` | Delete, збій, перевантаження |
| **Інфо / Технічний параметр** | `bg-cyan-500/15` / `sky-500/10` | `border-cyan-400/30` | `text-cyan-300` / `sky-300` | Технічна дельта, підказка |

---

## 3. Матеріали, освітлення та атмосфера

1. **Ambient Background Lighting (`body`):**
   - Верхнє тепле розсіяне світло по центру: `radial-gradient(circle at 50% -10%, rgba(255, 107, 0, 0.11) 0%, transparent 55%)`
   - Легкий контр-відблиск у правому нижньому куті: `radial-gradient(circle at 85% 90%, rgba(255, 140, 0, 0.04) 0%, transparent 45%)`
   - Основна глибина: `linear-gradient(180deg, #101013 0%, #070708 100%)`
2. **Мікро-зерно студійної поверхні (`body::before`):**
   - Фіксована сітка точок `0.5px` кроком `12px × 12px`, `opacity: 0.025`, `pointer-events: none` — знімає «пластикову» гладкість цифрового градієнта.
3. **Top Specular Rim-Light:**
   - На картках `.matte-card`: `inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.65)`.
   - На док-панелі `.luxury-dock`: `inset 0 1px 0 0 rgba(255, 255, 255, 0.14), 0 20px 45px -10px rgba(0, 0, 0, 0.85), 0 0 25px -5px rgba(255, 107, 0, 0.12)`.
4. **Адаптивний Glassmorphism (продуктивність 60 FPS):**
   - На тач-пристроях `.matte-card` використовує щільний напівпрозорий градієнт **без** `backdrop-filter`, щоб не гальмувати скрол списків.
   - `backdrop-filter: blur(16px)` вмикається на картках лише при `@media (hover: hover) and (pointer: fine)`.
   - На фіксованих одиночних елементах (`.luxury-dock`, модалки) `backdrop-filter: blur(24px)` / `blur-sm` працює завжди.
5. **Кастомний скролбар:**
   - Глобальний: ширина `4px`, трек `#080809`, повзунок `linear-gradient(180deg, #ff6b00, #ff9e00)`, `border-radius: 10px`.
   - Внутрішні скрол-області (`.custom-scrollbar`): прозорий трек, повзунок `rgba(255,255,255,0.1)`, при hover `rgba(255,107,0,0.3)`.
6. **Фоновий водяний знак (опціональний фірмовий підпис):**
   - Текст `BENITO` / `BENITO EUGENIO` (або назва лінійки), `font-weight: 900`, `uppercase`, `opacity: 0.022`, `font-size: clamp(2rem, 12vw, 12rem)`, повільний вертикальний дрейф `80s linear infinite` (вимикається при `prefers-reduced-motion`).

---

## 4. Типографіка та ієрархія

- **Основний шрифт інтерфейсу:** `'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` (`-webkit-font-smoothing: antialiased`).
- **Моноширинний шрифт (числа, лічильники, коди, метрики):** `ui-monospace, monospace` (`font-mono`).

| Рівень | Класи / Стиль | Де застосовується |
|---|---|---|
| **Головний бренд-титул** | `text-3xl sm:text-5xl premium-title-effect` (`font-weight: 900`, `letter-spacing: 0.28em`, металічний вертикальний градієнт + glow) | Шапка додатку |
| **Надзаголовок (Eyebrow)** | `text-[8px] sm:text-[9px] uppercase tracking-[0.4em] sm:tracking-[0.45em] text-orange-accent/60 font-black` | Підпис-категорія над головним титулом |
| **Секційні мікро-лейбли** | `text-[9px] uppercase tracking-[0.25em] text-gray-500 font-black` | Назви блоків, підписи контролів («КАТАЛОГ», «BPM», «ФІЛЬТРИ») |
| **Заголовки модалок** | `text-xl font-bold orange-text-gradient` | Модальні вікна створення/налаштувань |
| **Заголовок картки** | `text-base sm:text-lg font-bold text-gray-100 group-hover:text-orange-accent` | Картки об’єктів у каталозі |
| **Робочий текст / редактор** | `text-sm` (`14px`) для UI; `1.0625rem`–`1.125rem` (`17–18px`, `line-height: 1.75`) для текстових редакторів | Поля вводу, списки, контент |
| **Кнопки тулбару / теги** | `text-[10px] font-bold uppercase tracking-wider` | Панелі інструментів, перемикачі режимів |
| **Числові бейджі** | `text-[9px]–[10px] font-mono font-bold` | Лічильники, розміри, дати, KPI |

---

## 5. Композиція, сітка та PWA-ергономіка

### 5.1. Структура вікна (App Shell)
- **Viewport lock:** `height: 100dvh`, `overflow: hidden` на `body`, `overscroll-behavior-y: none` — відчуття нативного мобільного додатку без «гумового» відскоку сторінки.
- **Центрований студійний моноліт (`.app-container`):**
  - `max-width: 1160px`, `margin: 0 auto`, `flex-direction: column`, фон `linear-gradient(180deg, rgba(16,16,20,0.65), rgba(7,7,9,0.85))`.
  - На екранах `>= 1024px`: делікатні бічні грані `border-x border-white/[0.06]`, глибока зовнішня тінь `0 25px 70px -12px rgba(0,0,0,0.85)` і легкий `backdrop-filter: blur(10px)`.
- **Внутрішній скрол:** `<main className="flex-grow overflow-hidden">` із внутрішнім `overflow-y-auto custom-scrollbar` і нижнім відступом `pb-32`, щоб контент ніколи не перекривався плаваючим доком.

### 5.2. Адаптивність і Safe-Areas
- **Відступи сторінки:** `px-4 sm:px-6 lg:px-8`.
- **Сітка карток:** `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5`.
- **Горизонтальні смуги фільтрів/тулбарів:** `overflow-x-auto no-scrollbar` на мобільному, перехід у `sm:flex-wrap` / `sm:justify-center` на ширших екранах.
- **Safe-area утиліти:**
  - `.pt-safe` → `padding-top: max(0.5rem, env(safe-area-inset-top))`
  - `.pb-safe` → `padding-bottom: max(0.5rem, env(safe-area-inset-bottom))`
  - `.bottom-safe-dock` → `bottom: max(1.25rem, calc(env(safe-area-inset-bottom) + 0.5rem))`
- **Тач vs Десктоп (`.touch-visible-hover`):**
  - Вторинні кнопки дій (видалення, редагування) **видимі завжди** на тач-екранах (`opacity: 1`), але на десктопі (`hover: hover` + `pointer: fine`) приховані (`opacity: 0`) і проявляються лише при `.group:hover` або `:focus-within`.
- **Без затримки тапу:** `button, input, [role="button"] { touch-action: manipulation; }` + `-webkit-tap-highlight-color: transparent`.

---

## 6. Каталог фірмових UI-компонентів BENITO

### 6.1. Фірмова шапка (Brand Header)
- Центрований блок: мікро-ейброу (`uppercase tracking-[0.45em] text-orange-accent/60`) → металічний титул (`.premium-title-effect`) → тонкий градієнтний розділювач `w-28 sm:w-36 h-px bg-gradient-to-r from-transparent via-orange-accent/60 to-transparent`.

### 6.2. Плаваючий скляний док (Floating Luxury Glass Dock)
- Фіксований по центру знизу (`fixed bottom-safe-dock left-1/2 -translate-x-1/2 z-40`).
- Контейнер: `.luxury-dock px-4 sm:px-6 py-2 sm:py-2.5 rounded-3xl flex items-center gap-4 sm:gap-6`.
- Кнопки-іконки: `p-2.5 rounded-xl`, неактивні `text-gray-400 hover:text-orange-accent hover:bg-white/5`, активна `text-orange-accent bg-orange-accent/15 shadow-[0_0_15px_rgba(255,107,0,0.2)] scale-105`.

### 6.3. Головна кнопка дії (3D Molten FAB + Radial Fan)
- Розмір `w-14 h-14 rounded-2xl`, градієнт `bg-gradient-to-br from-[#ffa233] via-[#ff6b00] to-[#e05500]`, іконка `text-black` (`strokeWidth={2.5}`).
- Світіння й верхній блік: `shadow-[0_0_28px_rgba(255,107,0,0.45),inset_0_1px_0_rgba(255,255,255,0.45)]`.
- При наявності кількох типів створення — розкриває віяло з квадратних `.matte-card` тайлів (`w-20 h-20 rounded-2xl`) над кнопкою з пружинною анімацією, а центральна іконка обертається на `135°`.

### 6.4. Картка об’єкта (`.matte-card`)
- Радіус `0.85rem` (~`14px`), `p-4`, `overflow-hidden relative`.
- **Фірмова деталь:** ліва вертикальна акцентна смужка `w-1 h-full bg-gradient-to-b from-[#ffa233] to-[#ff5500] opacity-0 group-hover:opacity-100`, яка спалахує при наведенні.
- Hover-реакція: `hover:border-orange-accent/40 hover:-translate-y-0.5 transition-all`.
- Внутрішня структура: заголовок + компактні моноширинні бейджі (`px-2 py-0.5 rounded-md`) → однорядковий прев’ю-текст → нижній мета-рядок (`text-[9px] uppercase tracking-widest text-gray-500`) із точками-розділювачами `•` (`opacity-30`).

### 6.5. Фільтри-чіпи та сегментовані перемикачі
- **Чіпи категорій:** `px-3.5 py-2 rounded-xl border text-xs font-bold` + моноширинний лічильник (`text-[10px] opacity-50 font-mono`). Активний чіп: `bg-orange-accent/20 border-orange-accent/60 text-orange-accent shadow-[0_0_20px_rgba(255,107,0,0.15)]`.
- **Сегментований перемикач:** контейнер `p-0.5 rounded-xl bg-white/5 border border-white/10` (або `bg-black/40`); активний сегмент `bg-orange-accent text-black shadow-[0_0_12px_rgba(255,107,0,0.3)]`.

### 6.6. Тулбар і кнопки дій
- Нейтральна кнопка: `px-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[10px] font-bold uppercase tracking-wider text-gray-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] active:scale-95`. Іконка всередині підфарбована `text-orange-accent`.
- Акцентна кнопка: `bg-orange-accent/10–20 border-orange-accent/25–50 text-orange-accent`.
- Розділювач у тулбарі: `w-px h-4 bg-white/10`.
- Підтвердження дії (Save / Copy): плавне коротке перемикання на смарагдовий статус (`emerald-500/20`) на `1.4–1.6 с` із заміною іконки на `<Check />`.

### 6.7. Апаратні міні-контроли (Toggles, LEDs, Inputs)
- **Компактний тумблер:** трек `w-6 h-3 rounded-full` (`bg-orange-accent` / `bg-zinc-800`), бігунок `w-2 h-2 rounded-full bg-white`.
- **LED-індикатори стану/ритму:** точки `w-2 h-2 rounded-full`; неактивна `bg-white/10`, активна `bg-orange-accent shadow-[0_0_10px_rgba(255,107,0,0.9)] scale-125`.
- **Поля вводу:** `bg-black/40 border border-white/10 rounded-lg` (або `.matte-card rounded-xl` для пошуку), фокус `focus:outline-none focus:border-orange-accent/50`.

### 6.8. Інтерактивні рядки зі Spotlight-фокусом (`.studio-row`)
- При фокусі всередині рядка (`:focus-within`) вмикається м’яке горизонтальне тепле підсвічування зліва направо (`rgba(255,107,0,0.06)` → `rgba(20,20,24,0.75)`) + теплий верхній відблиск `inset 0 1px 0 rgba(255,160,64,0.14)`.

### 6.9. Модальні вікна, Popover і Toast-повідомлення
- **Модалка:** бекдроп `fixed inset-0 bg-black/80 backdrop-blur-sm`, всередині `.matte-card max-w-sm` або `max-w-md`, чіткі дві кнопки внизу (`Cancel` у `bg-white/5` + основна в `bg-orange-accent text-black` або `bg-red-500 text-white` для видалення).
- **Випадаюча панель / Popover:** `rounded-xl bg-[#111319]/98 border border-orange-accent/45 shadow-[0_14px_38px_rgba(0,0,0,0.85),0_0_20px_rgba(255,107,0,0.14)]`.
- **Toast / статус-бейдж:** `fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-matte-black/95 border border-orange-accent/50 text-orange-accent text-xs font-bold shadow-[0_10px_30px_rgba(0,0,0,0.8)]`.

### 6.10. Іконографія та іконка PWA
- Бібліотека: **`lucide-react`** (єдиний тонкий лінійний стиль, розміри `10–12px` для мета-рядків, `15–18px` для кнопок і чіпів, `21–24px` для доку та FAB).
- **Геометрія логотипу/іконки PWA:** темний заокруглений квадрат `#0A0A0A` (`rx="128"` при `512×512`) із концентричними геометричними рамками в градієнті `#FF6B00 → #FF9E00`.

---

## 7. Фізика анімацій та мікроінтеракції

- **Бібліотека анімацій:** `motion/react` (Framer Motion).
- **Стандартна пружина (BENITO Spring):**
  - Поява карток і панелей: `type: 'spring', stiffness: 380, damping: 28`
  - Тактильне розкриття меню/FAB: `type: 'spring', stiffness: 420, damping: 24`
  - Обертання іконок: `type: 'spring', stiffness: 360, damping: 22`
- **Каскадна поява списків:** `initial={{ opacity: 0, y: 12 }}`, `animate={{ opacity: 1, y: 0 }}`, затримка `delay: Math.min(idx * 0.03, 0.25)` (ліміт `0.25с`, щоб довгі списки не гальмували).
- **Клік-відгук:** `active:scale-95` або `whileHover={{ scale: 1.07 }}` / `whileTap={{ scale: 0.93 }}` на головній FAB.
- **CSS-крива для рядків:** `cubic-bezier(0.22, 1, 0.36, 1)` тривалістю `0.2s`.
- **Доступність:** обов’язковий блок `@media (prefers-reduced-motion: reduce)` для вимкнення фонових анімацій та переходів.

---

## 8. Суворі правила «Роби / Не роби» (Do & Don't)

### РОБИ (Обов’язково в стилі BENITO)
- Тримай інтерфейс у палітрі **обсидіан + графіт + один теплий оранжевий акцент `#ff6b00`**.
- Додавай верхній `inset 0 1px 0` rim-light і м’які глибокі тіні до кожної картки та плаваючої панелі.
- Використовуй `font-mono` для всіх числових значень, лічильників, кодів і таймінгів.
- Став `text-black font-bold` на будь-яку суцільну оранжеву кнопку чи активний сегмент.
- Обмежуй робочу ширину на десктопі (`max-width: 1160px`, центрований моноліт) і тримай головну навігацію в нижньому плаваючому скляному доці.
- Використовуй тонкі `4px` скролбари, safe-area відступи і `.touch-visible-hover` для мобільної адаптації.

### НЕ РОБИ (Заборонено в стилі BENITO)
- **Не використовуй** світлу тему, чисто-білі картки або стандартні сіро-сині Tailwind `slate-800` / `indigo-600` шаблони.
- **Не змішуй** сторонні яскраві бренд-акценти (фіолетовий, рожевий, кислотно-синій) — кольори поза оранжевим дозволені **тільки** як приглушені семантичні статуси (`emerald / amber / red / cyan`).
- **Не вішай** `backdrop-filter: blur()` на великі списки карток на мобільних екранах (використовуй медіа-запит `(hover: hover) and (pointer: fine)`).
- **Не розтягуй** контент на весь ультраширокий екран без обмеження `max-width`.
- **Не використовуй** системні `window.alert` / `window.confirm` — тільки фірмові `.matte-card` модалки та верхні toast-бейджі.
- **Не ліпи** важкі товсті бордери (`border-2` всюди) — стиль тримається на тонких `1px` гранях низької прозорості та грі світла.

---

## 9. Стартовий CSS-фундамент (`src/index.css`, Tailwind CSS v4)

Цей блок можна копіювати прямо в початок кожного нового проєкту:

```css
@import "tailwindcss";

@theme {
  --color-matte-black: #080809;
  --color-matte-gray: #141417;
  --color-orange-accent: #ff6b00;
  --color-orange-glow: #ff9e00;

  --background-matte: radial-gradient(circle at 50% 0%, rgba(255, 107, 0, 0.07) 0%, rgba(18, 18, 22, 0.95) 45%, #070708 100%);
  --orange-gradient: linear-gradient(90deg, #ff6b00 0%, #ffb340 100%);
}

body {
  background-color: #070708;
  background-image:
    radial-gradient(circle at 50% -10%, rgba(255, 107, 0, 0.11) 0%, transparent 55%),
    radial-gradient(circle at 85% 90%, rgba(255, 140, 0, 0.04) 0%, transparent 45%),
    linear-gradient(180deg, #101013 0%, #070708 100%);
  color: #e5e7eb;
  font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  overflow: hidden;
  height: 100dvh;
  width: 100vw;
  margin: 0;
  overscroll-behavior-y: none;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}

body::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 1;
  opacity: 0.025;
  background-image: radial-gradient(rgba(255, 255, 255, 0.6) 0.5px, transparent 0.5px);
  background-size: 12px 12px;
}

button, input, [role="button"] { touch-action: manipulation; }

.pt-safe { padding-top: max(0.5rem, env(safe-area-inset-top)); }
.pb-safe { padding-bottom: max(0.5rem, env(safe-area-inset-bottom)); }
.bottom-safe-dock { bottom: max(1.25rem, calc(env(safe-area-inset-bottom) + 0.5rem)); }

.no-scrollbar::-webkit-scrollbar { display: none; }
.no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }

::-webkit-scrollbar { width: 4px; height: 4px; }
::-webkit-scrollbar-track { background: #080809; }
::-webkit-scrollbar-thumb {
  background: linear-gradient(180deg, #ff6b00 0%, #ff9e00 100%);
  border-radius: 10px;
}

.orange-text-gradient {
  background: linear-gradient(95deg, #ff6b00 0%, #ffae33 65%, #ffd280 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.premium-title-effect {
  background: linear-gradient(180deg, #ffd080 0%, #ff8c00 45%, #ff5500 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.9)) drop-shadow(0 0 22px rgba(255, 107, 0, 0.22));
  letter-spacing: 0.28em;
  font-weight: 900;
}

.matte-card {
  background: linear-gradient(165deg, rgba(28, 28, 34, 0.94) 0%, rgba(15, 15, 19, 0.97) 100%);
  border: 1px solid rgba(255, 255, 255, 0.075);
  box-shadow: inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.65);
  border-radius: 0.85rem;
}

@media (hover: hover) and (pointer: fine) {
  .matte-card {
    background: linear-gradient(165deg, rgba(28, 28, 33, 0.78) 0%, rgba(15, 15, 18, 0.88) 100%);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
  }
}

.luxury-dock {
  background: linear-gradient(180deg, rgba(28, 28, 34, 0.88) 0%, rgba(12, 12, 15, 0.94) 100%);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.09);
  box-shadow:
    inset 0 1px 0 0 rgba(255, 255, 255, 0.14),
    0 20px 45px -10px rgba(0, 0, 0, 0.85),
    0 0 25px -5px rgba(255, 107, 0, 0.12);
}

.app-container {
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  height: 100dvh;
  width: 100%;
  max-width: 1160px;
  margin-inline: auto;
  background: linear-gradient(180deg, rgba(16, 16, 20, 0.65) 0%, rgba(7, 7, 9, 0.85) 100%);
}

@media (min-width: 1024px) {
  .app-container {
    border-left: 1px solid rgba(255, 255, 255, 0.06);
    border-right: 1px solid rgba(255, 255, 255, 0.06);
    box-shadow: 0 25px 70px -12px rgba(0, 0, 0, 0.85), inset 0 1px 0 0 rgba(255, 255, 255, 0.04);
    backdrop-filter: blur(10px);
  }
}

.touch-visible-hover { opacity: 1; }
@media (hover: hover) and (pointer: fine) {
  .touch-visible-hover { opacity: 0; }
  .group:hover .touch-visible-hover,
  .group:focus-within .touch-visible-hover { opacity: 1; }
}
```

---

## 10. Копіпаст-блок для вставки в майбутні ТЗ

Нижче — стислий блок, який можна вставляти прямо в початок будь-якого нового промпту або технічного завдання:

```markdown
### Вимоги до дизайну та UI (Фірмовий стиль BENITO)
Виконай весь інтерфейс суворо у фірмовому стилі **BENITO** (Obsidian & Anodized Metal + Molten Warm Orange):
- **Тема і палітра:** тільки глибокий матовий dark-mode (`#070708` / `#080809` / `#141417`) із верхнім теплим радіальним світінням (`rgba(255,107,0,0.11)`), мікро-зерном фону (`opacity: 0.025`) та єдиним фірмовим акцентом `#ff6b00` → `#ff9e00` → `#ffd080`. Семантичні статуси — лише приглушені dark-варіанти `emerald / amber / red / cyan` (підкладка 15%, бордер 30–40%). На суцільній оранжевій заливці текст/іконки завжди `#000000` (`font-bold`).
- **Поверхні та глибина:** картки `.matte-card` (`rounded-[0.85rem]`, градієнт `#1c1c22 → #0f0f13`, `border-white/[0.075]`, top rim-light `inset 0 1px 0 rgba(255,255,255,0.1)`, глибока тінь; `backdrop-filter: blur(16px)` тільки на десктопі). На hover картка піднімається на `-2px`, рамка підсвічується `orange-accent/40`, а зліва з’являється вертикальна градієнтна смужка `w-1`.
- **Композиція та PWA:** `height: 100dvh`, центрований десктоп-моноліт `max-width: 1160px` із бічними гранями `border-white/[0.06]`, адаптивна сітка `1/2/3` колонки, safe-area відступи, тонкі `4px` скролбари, фоновий водяний знак `BENITO` (`opacity: 0.022`).
- **Навігація і ключові елементи:** фірмова шапка (мікро-eyebrow `tracking-[0.45em]` + металічний градієнтний заголовок `tracking-[0.28em] font-black` + тонка градієнтна лінія-розділювач); плаваючий нижній скляний док `.luxury-dock` (`rounded-3xl`, `blur(24px)`) із центральною 3D-градієнтною оранжевою FAB-кнопкою (`rounded-2xl`, чорна іконка, тепле світіння); іконки `lucide-react`; шрифти `Inter` + `ui-monospace` для цифр/лічильників; анімації на `motion/react` (spring `stiffness: 380–420, damping: 22–28`).
- **Заборонено:** світла тема, білі картки, сторонні сині/фіолетові акценти, системні `alert/confirm`, важкий `backdrop-blur` на мобільних скрол-списках.
```
