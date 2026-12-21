import { strToU8, zipSync } from 'fflate';
import { LetterboxdImportError } from './parseExport';

const KNOWN_CSV = ['watched.csv', 'ratings.csv', 'diary.csv', 'reviews.csv', 'watchlist.csv'];
const EMPTY_WATCHED = 'Date,Name,Year,Letterboxd URI\n';
const EMPTY_DIARY = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n';

function baseName(name: string): string {
  return (name.replace(/\\/g, '/').split('/').pop() ?? '').toLowerCase();
}

function inferCsvName(fileName: string, text: string): string | null {
  const base = baseName(fileName);
  if (KNOWN_CSV.includes(base)) return base;
  const header = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '';
  if (/review/i.test(header) && /watched date/i.test(header)) return 'reviews.csv';
  if (/rewatch/i.test(header) && /watched date/i.test(header)) return 'diary.csv';
  if (/rating/i.test(header)) return 'ratings.csv';
  if (/name/i.test(header) && /year/i.test(header)) return 'watched.csv';
  return null;
}

async function csvFilesToZip(files: File[]): Promise<Uint8Array> {
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) {
    const text = await file.text();
    const name = inferCsvName(file.name, text);
    if (name) entries[name] = strToU8(text);
  }
  if (Object.keys(entries).length === 0) {
    throw new LetterboxdImportError(
      'Drop the Letterboxd ZIP, or CSV files from inside it such as watched.csv and diary.csv.',
    );
  }
  if (!entries['watched.csv']) entries['watched.csv'] = strToU8(EMPTY_WATCHED);
  if (!entries['diary.csv']) entries['diary.csv'] = strToU8(EMPTY_DIARY);
  return zipSync(entries);
}

export async function exportDataFromFiles(files: File[]): Promise<Uint8Array> {
  const zipFiles = files.filter((file) => /\.zip$/i.test(file.name) || file.type.includes('zip'));
  const csvFiles = files.filter((file) => /\.csv$/i.test(file.name) || file.type.includes('csv'));
  if (csvFiles.length > 0 && zipFiles.length === 0) return csvFilesToZip(csvFiles);
  if (zipFiles.length > 0) return new Uint8Array(await zipFiles[0].arrayBuffer());
  throw new LetterboxdImportError(
    'Choose the Letterboxd ZIP, or CSV files from inside it such as watched.csv and diary.csv.',
  );
}
