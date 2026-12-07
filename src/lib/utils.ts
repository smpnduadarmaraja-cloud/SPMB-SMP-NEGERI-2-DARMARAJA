import type { Timestamp } from 'firebase/firestore';
import { FIELD_LIMITS, type Registration, type ScoringWeights } from '../types/ppdb';

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return { r: 30, g: 58, b: 138 };
  }
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function darkenHex(hex: string, amount = 0.2): string {
  const { r, g, b } = hexToRgb(hex);
  const f = (n: number) => Math.max(0, Math.round(n * (1 - amount))).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

export function lightenHexToSoft(hex: string, mixWhite = 0.92): string {
  const { r, g, b } = hexToRgb(hex);
  const f = (n: number) => Math.min(255, Math.round(n + (255 - n) * mixWhite)).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

export function applyBrandTheme(primaryColor: string, accentColor: string): void {
  const root = document.documentElement;
  const safePrimary = FIELD_LIMITS.hexColorPattern.test(primaryColor) ? primaryColor : '#1E3A8A';
  const safeAccent = FIELD_LIMITS.hexColorPattern.test(accentColor) ? accentColor : '#B45309';
  root.style.setProperty('--brand-primary', safePrimary);
  root.style.setProperty('--brand-primary-hover', darkenHex(safePrimary, 0.18));
  root.style.setProperty('--brand-primary-soft', lightenHexToSoft(safePrimary, 0.91));
  root.style.setProperty('--brand-accent', safeAccent);
}

export function maskNisn(nisn: string): string {
  const clean = nisn.replace(/\D/g, '');
  if (clean.length < 6) return '***';
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

export function timestampToIso(ts?: Timestamp | string | null): string {
  if (!ts) return '';
  if (typeof ts === 'string') return ts;
  if (typeof ts === 'object' && 'toDate' in ts && typeof ts.toDate === 'function') {
    return ts.toDate().toISOString();
  }
  return '';
}

export function formatDateId(dateInput?: Timestamp | string | null, withTime = false): string {
  if (!dateInput) return '-';
  let d: Date;
  if (typeof dateInput === 'string') {
    // Handle YYYY-MM-DD without timezone drift
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      const [y, m, day] = dateInput.split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else {
      d = new Date(dateInput);
    }
  } else if (typeof dateInput === 'object' && 'toDate' in dateInput) {
    d = dateInput.toDate();
  } else {
    return '-';
  }
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function formatShortDateId(dateInput?: Timestamp | string | null): string {
  if (!dateInput) return '-';
  let d: Date;
  if (typeof dateInput === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      const [y, m, day] = dateInput.split('-').map(Number);
      d = new Date(y, m - 1, day);
    } else {
      d = new Date(dateInput);
    }
  } else if (typeof dateInput === 'object' && 'toDate' in dateInput) {
    d = dateInput.toDate();
  } else {
    return '-';
  }
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeDataUri(uri: string, allowPdf = true): boolean {
  if (!uri) return true;
  const prefix = uri.split(',')[0];
  const allowed = allowPdf
    ? [
        'data:image/jpeg;base64',
        'data:image/png;base64',
        'data:image/webp;base64',
        'data:application/pdf;base64',
      ]
    : ['data:image/jpeg;base64', 'data:image/png;base64', 'data:image/webp;base64'];
  return allowed.includes(prefix);
}

/**
 * Neutralize spreadsheet formula injection when exporting to Excel/CSV.
 */
export function sanitizeSpreadsheetText(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function calculateSelectionScore(
  reg: Pick<Registration, 'pathwayId' | 'reportAvgScore' | 'distanceKm' | 'achievementScore'>,
  weights: ScoringWeights
): number {
  const report = Math.max(0, Math.min(100, Number(reg.reportAvgScore) || 0));
  const distKm = Math.max(0, Number(reg.distanceKm) || 0);
  const maxDist = Math.max(1, Number(weights.maxDistanceKm) || 15);
  const distanceScore = Math.max(0, Math.min(100, ((maxDist - Math.min(distKm, maxDist)) / maxDist) * 100));
  const achievement = Math.max(0, Math.min(100, Number(reg.achievementScore) || 0));

  let raw = 0;
  if (reg.pathwayId === 'zonasi') {
    raw = distanceScore * 0.7 + report * 0.3;
  } else if (reg.pathwayId === 'prestasi') {
    raw = report * 0.65 + achievement * 0.35;
  } else if (reg.pathwayId === 'afirmasi') {
    raw = distanceScore * 0.5 + report * 0.5;
  } else {
    const totalW = weights.reportWeight + weights.distanceWeight + weights.achievementWeight || 1;
    raw =
      (report * weights.reportWeight +
        distanceScore * weights.distanceWeight +
        achievement * weights.achievementWeight) /
      totalW;
  }
  return Math.round(raw * 100) / 100;
}

/**
 * Compress an uploaded image to a compact JPEG/PNG base64 data URI within Firestore subcollection limits.
 */
export async function compressImageFile(
  file: File,
  maxWidth: number,
  maxChars: number,
  preferPng = false
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxWidth / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak mendukung kompresi gambar.');

    if (!preferPng) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    if (preferPng) {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= maxChars) {
        return { dataUrl: pngUrl, mimeType: 'image/png', sizeBytes: Math.round((pngUrl.length * 3) / 4) };
      }
    }

    let quality = 0.8;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > maxChars && quality > 0.25) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > maxChars) {
      // Scale down further if still large
      const canvas2 = document.createElement('canvas');
      canvas2.width = Math.round(width * 0.65);
      canvas2.height = Math.round(height * 0.65);
      const ctx2 = canvas2.getContext('2d');
      if (ctx2) {
        ctx2.fillStyle = '#FFFFFF';
        ctx2.fillRect(0, 0, canvas2.width, canvas2.height);
        ctx2.drawImage(img, 0, 0, canvas2.width, canvas2.height);
        dataUrl = canvas2.toDataURL('image/jpeg', 0.6);
      }
    }

    if (dataUrl.length > maxChars) {
      throw new Error('Ukuran gambar terlalu besar setelah dikompresi. Gunakan foto beresolusi lebih kecil.');
    }

    return {
      dataUrl,
      mimeType: 'image/jpeg',
      sizeBytes: Math.round((dataUrl.length * 3) / 4),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareDocumentFile(
  file: File
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number; fileName: string }> {
  const safeName = file.name.slice(0, 175);
  if (file.type.startsWith('image/')) {
    const compressed = await compressImageFile(file, 960, FIELD_LIMITS.maxDocDataChars, false);
    return { ...compressed, fileName: safeName };
  }

  if (file.type === 'application/pdf') {
    if (file.size > 195 * 1024) {
      throw new Error(
        'Ukuran file PDF maksimal 195 KB agar tersimpan cepat di cloud. Kompres PDF terlebih dahulu, unggah sebagai foto/JPG, atau tempel tautan Google Drive.'
      );
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca berkas PDF.'));
      reader.readAsDataURL(file);
    });
    if (dataUrl.length > FIELD_LIMITS.maxDocDataChars) {
      throw new Error('Ukuran file PDF melebihi batas penyimpanan dokumen. Gunakan foto/JPG atau tautan Google Drive.');
    }
    return { dataUrl, mimeType: 'application/pdf', sizeBytes: file.size, fileName: safeName };
  }

  throw new Error('Format berkas tidak didukung. Unggah gambar (JPG/PNG/WebP) atau PDF.');
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function generateSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function toWhatsappHref(phone: string, text?: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '#';
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${normalized}${query}`;
}
