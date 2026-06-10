import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Keyword } from '../types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function parseKeywords(raw: string): Keyword[] {
  const lines = raw.trim().split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];

  // Single line: comma-separated phrases, no volume data.
  if (lines.length === 1) {
    return lines[0]
      .split(',')
      .map(p => p.trim())
      .filter(Boolean)
      .map(phrase => ({ phrase, volume: 0 }));
  }

  // Multi-line with header row identifying keyword/volume columns (CSV/TSV from Helium10/JungleScout).
  const headers = lines[0].toLowerCase().split(/[,\t]/).map(h => h.trim());
  const keywordIdx = headers.findIndex(h => h.includes('keyword') || h.includes('phrase'));
  const volumeIdx = headers.findIndex(h => h.includes('volume') || h.includes('search'));

  if (keywordIdx !== -1 && volumeIdx !== -1) {
    return lines.slice(1).map(line => {
      const parts = line.split(/[,\t]/);
      const phrase = parts[keywordIdx]?.trim() || '';
      const volumeStr = parts[volumeIdx]?.replace(/[^0-9]/g, '') || '0';
      const volume = parseInt(volumeStr) || 0;
      return phrase ? { phrase, volume } : null;
    }).filter((k): k is Keyword => k !== null);
  }

  // Multi-line, no headers: each line is a phrase, optionally followed by a volume.
  return lines.map(line => {
    const parts = line.split(/[,\t]/);
    const phrase = parts[0]?.trim() || '';
    if (!phrase) return null;
    const volumeStr = parts[1]?.replace(/[^0-9]/g, '') || '';
    const volume = parseInt(volumeStr) || 0;
    return { phrase, volume };
  }).filter((k): k is Keyword => k !== null);
}

export function formatBytes(bytes: number) {
  return `${bytes} Bytes`;
}
