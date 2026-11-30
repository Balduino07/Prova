import type { QuestionType } from '../types.ts';

export type ParsedVideoMedia =
  | { kind: 'youtube'; embedUrl: string; watchUrl: string; videoId: string }
  | { kind: 'vimeo'; embedUrl: string; watchUrl: string; videoId: string }
  | { kind: 'video_file'; src: string; watchUrl: string }
  | { kind: 'link'; watchUrl: string };

export function parseVideoUrl(rawUrl?: string): ParsedVideoMedia | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:video/') || trimmed.startsWith('blob:')) {
    return {
      kind: 'video_file',
      src: trimmed,
      watchUrl: trimmed,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // YouTube (watch, youtu.be, shorts, embed)
  if (
    host === 'youtu.be' ||
    host.endsWith('.youtu.be') ||
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube-nocookie.com')
  ) {
    let videoId = '';
    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      videoId = path.replace(/^\/+/, '').split('/')[0] || '';
    } else if (path.startsWith('/watch')) {
      videoId = parsed.searchParams.get('v') || '';
    } else if (path.startsWith('/embed/')) {
      videoId = path.split('/')[2] || '';
    } else if (path.startsWith('/shorts/')) {
      videoId = path.split('/')[2] || '';
    } else if (path.startsWith('/live/')) {
      videoId = path.split('/')[2] || '';
    }

    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        kind: 'youtube',
        videoId,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
    const match = path.match(/\/(?:video\/)?(\d+)/);
    if (match?.[1]) {
      return {
        kind: 'vimeo',
        videoId: match[1],
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        watchUrl: `https://vimeo.com/${match[1]}`,
      };
    }
  }

  // Direct video files (.mp4, .webm, .ogg, .mov, .m4v)
  if (/\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(path)) {
    return {
      kind: 'video_file',
      src: trimmed,
      watchUrl: trimmed,
    };
  }

  return {
    kind: 'link',
    watchUrl: trimmed,
  };
}

export function isValidImageInput(rawUrl?: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function readImageFileOptimized(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Seleziona un file immagine valido (PNG, JPG, WebP, GIF o SVG).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error('Impossibile leggere il file immagine selezionato.'));
    };

    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('File immagine vuoto o non leggibile.'));
        return;
      }

      if (file.type === 'image/svg+xml' || file.size <= 320 * 1024) {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxSide = 1000;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.85);
        resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };

    reader.readAsDataURL(file);
  });
}

const MAX_LOCAL_VIDEO_BYTES = 4 * 1024 * 1024;

export function readVideoFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('video/')) {
      reject(new Error('Seleziona un file video valido (MP4, WebM o OGG).'));
      return;
    }
    if (file.size > MAX_LOCAL_VIDEO_BYTES) {
      reject(
        new Error(
          'Il file video supera 4 MB. Per video più lunghi incolla un link YouTube, Vimeo o Google Drive.'
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error('Impossibile leggere il file video selezionato.'));
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('File video non leggibile.'));
      }
    };
    reader.readAsDataURL(file);
  });
}

const MAX_SOURCE_DOC_BYTES = 8 * 1024 * 1024;

export async function readSourceDocumentFile(file: File): Promise<{
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  textContent?: string;
  base64Data?: string;
}> {
  if (file.size > MAX_SOURCE_DOC_BYTES) {
    throw new Error(
      `Il documento "${file.name}" supera il limite di 8 MB. Riduci le dimensioni del file e riprova.`
    );
  }

  const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const lowerName = file.name.toLowerCase();
  const isTextLike =
    file.type.startsWith('text/') ||
    /\.(txt|md|markdown|csv|tsv|json|html|xml)$/i.test(lowerName);

  if (isTextLike) {
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () =>
        reject(new Error(`Impossibile leggere il file di testo "${file.name}".`));
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsText(file, 'UTF-8');
    });
    const trimmed = text.trim();
    if (!trimmed) {
      throw new Error(`Il file di testo "${file.name}" è vuoto.`);
    }
    return {
      id: docId,
      fileName: file.name,
      mimeType: file.type || 'text/plain',
      sizeBytes: file.size,
      textContent: trimmed.slice(0, 80000),
    };
  }

  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isDocx =
    file.type ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerName.endsWith('.docx');
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(lowerName);

  if (!isPdf && !isDocx && !isImage) {
    throw new Error(
      `Formato non supportato per "${file.name}". Carica file PDF, Word (.docx), testo (.txt, .md, .csv) oppure immagini (PNG, JPG, WebP).`
    );
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error(`Impossibile leggere "${file.name}".`));
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(file);
  });

  const commaIdx = dataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
  if (!base64Data) {
    throw new Error(`Contenuto di "${file.name}" non leggibile.`);
  }

  const resolvedMime = isPdf
    ? 'application/pdf'
    : isDocx
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : file.type || 'image/png';

  return {
    id: docId,
    fileName: file.name,
    mimeType: resolvedMime,
    sizeBytes: file.size,
    base64Data,
  };
}

export async function normalizeDataImageForForms(
  rawUrl?: string,
  maxSide = 1200
): Promise<string | undefined> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return undefined;

  // Gli URL http/https o i percorsi già ospitati vengono mantenuti tali e quali
  if (!trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  const isSvg = /^data:image\/svg\+xml/i.test(trimmed);
  const isLargeRaster = trimmed.length > 750_000;
  const isWebp = /^data:image\/webp/i.test(trimmed);

  // Google Moduli / Apps Script accettano PNG, JPEG, GIF (non SVG né sempre WebP)
  if (!isSvg && !isWebp && !isLargeRaster) {
    return trimmed;
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return trimmed;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width || 1000;
        let h = img.naturalHeight || img.height || 750;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        } else if (isSvg && w < 800 && h < 800) {
          const scale = Math.min(1200 / Math.max(w, h), 2);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(trimmed);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const pngUrl = canvas.toDataURL('image/png');
        if (pngUrl.length <= 900_000 || isSvg) {
          resolve(pngUrl);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(trimmed);
      }
    };
    img.onerror = () => resolve(trimmed);
    img.src = trimmed;
  });
}

export async function prepareQuizImagesForForms<
  T extends {
    coverImageUrl?: string;
    questions: Array<{
      type?: QuestionType;
      prompt?: string;
      correctAnswerText?: string;
      imageUrl?: string;
    }>;
  }
>(quiz: T): Promise<T> {
  const normalizedCover = await normalizeDataImageForForms(quiz.coverImageUrl);
  const normalizedQuestions = await Promise.all(
    quiz.questions.map(async (q) => {
      if (q.imageUrl) {
        const normalizedImg = await normalizeDataImageForForms(q.imageUrl);
        if (normalizedImg !== q.imageUrl) {
          return { ...q, imageUrl: normalizedImg };
        }
      }
      return q;
    })
  );

  return {
    ...quiz,
    coverImageUrl: normalizedCover,
    questions: normalizedQuestions,
  };
}

