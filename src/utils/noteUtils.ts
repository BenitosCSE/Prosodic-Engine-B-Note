/**
 * Utilities for the Notes module:
 * - Safe clipboard copy with execCommand fallback
 * - Client-side canvas image compression (WebP/JPEG max 1600px)
 * - Clean HTML-to-Markdown export
 * - Smart title derivation & filename sanitization
 */

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe/HTTP contexts
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function compressImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не вдалося прочитати зображення'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      // Preserve small GIFs/SVGs as-is so animations/vectors are not flattened
      if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
        resolve(dataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const { width, height } = img;
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        // Prefer WebP if supported, otherwise JPEG
        const webpUrl = canvas.toDataURL('image/webp', quality);
        if (webpUrl.startsWith('data:image/webp')) {
          resolve(webpUrl.length < dataUrl.length ? webpUrl : dataUrl);
        } else {
          const jpegUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(jpegUrl.length < dataUrl.length ? jpegUrl : dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function deriveNoteTitle(explicitTitle: string, plainText: string): string {
  const cleanExplicit = explicitTitle.trim();
  if (cleanExplicit) return cleanExplicit.substring(0, 80);

  const firstNonEmpty = plainText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  return firstNonEmpty ? firstNonEmpty.substring(0, 60) : 'Нова нотатка';
}

export function sanitizeFilename(name: string, fallback = 'note'): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .substring(0, 60);
  return cleaned || fallback;
}

export function downloadTextFile(content: string, filename: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function htmlToMarkdown(html: string, title?: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '', 'text/html');

  const serializeNode = (node: Node, listIndent = ''): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const children = (indent = listIndent) =>
      Array.from(el.childNodes)
        .map((c) => serializeNode(c, indent))
        .join('');

    switch (tag) {
      case 'h1':
        return `# ${children().trim()}\n\n`;
      case 'h2':
        return `## ${children().trim()}\n\n`;
      case 'h3':
        return `### ${children().trim()}\n\n`;
      case 'p': {
        const inner = children().trim();
        return inner ? `${inner}\n\n` : '\n';
      }
      case 'br':
        return '  \n';
      case 'strong':
      case 'b':
        return `**${children()}**`;
      case 'em':
      case 'i':
        return `*${children()}*`;
      case 's':
      case 'del':
        return `~~${children()}~~`;
      case 'u':
        return `<u>${children()}</u>`;
      case 'code':
        if (el.parentElement?.tagName.toLowerCase() === 'pre') {
          return el.textContent || '';
        }
        return `\`${el.textContent || ''}\``;
      case 'pre':
        return `\`\`\`\n${(el.textContent || '').trimEnd()}\n\`\`\`\n\n`;
      case 'blockquote': {
        const lines = children()
          .trim()
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n');
        return `${lines}\n\n`;
      }
      case 'hr':
        return `---\n\n`;
      case 'ul': {
        const isTask = el.getAttribute('data-type') === 'taskList';
        const items = Array.from(el.children)
          .map((li) => {
            if (isTask) {
              const checked = li.getAttribute('data-checked') === 'true';
              const text = Array.from(li.childNodes)
                .filter((c) => !(c instanceof HTMLElement && c.tagName.toLowerCase() === 'label'))
                .map((c) => serializeNode(c, `${listIndent}  `))
                .join('')
                .trim();
              return `${listIndent}- [${checked ? 'x' : ' '}] ${text}`;
            }
            return `${listIndent}- ${serializeNode(li, `${listIndent}  `).trim()}`;
          })
          .join('\n');
        return `${items}\n\n`;
      }
      case 'ol': {
        const items = Array.from(el.children)
          .map((li, i) => `${listIndent}${i + 1}. ${serializeNode(li, `${listIndent}   `).trim()}`)
          .join('\n');
        return `${items}\n\n`;
      }
      case 'li':
        return children();
      case 'img': {
        const alt = el.getAttribute('alt') || 'image';
        const src = el.getAttribute('src') || '';
        return src.startsWith('data:') ? `![${alt}](embedded-image)\n\n` : `![${alt}](${src})\n\n`;
      }
      default:
        return children();
    }
  };

  const bodyMd = Array.from(doc.body.childNodes)
    .map((n) => serializeNode(n))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (title && !bodyMd.startsWith(`# ${title}`)) {
    return `# ${title}\n\n${bodyMd}\n`;
  }
  return `${bodyMd}\n`;
}

export function computeReadingStats(plainText: string): {
  words: number;
  chars: number;
  readMinutes: number;
} {
  const trimmed = plainText.trim();
  const chars = trimmed.length;
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const readMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, chars, readMinutes };
}
