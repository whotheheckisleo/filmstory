import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LetterboxdImportError, importLetterboxdZip } from '../data/import/parseExport';
import { exportDataFromFiles } from '../data/import/files';
import { saveLibrary } from '../data/storage';
import type { Library } from '../data/types';

export default function LibraryImportButton({ library }: { library: Library }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const watchedCount = library.films.filter((film) => film.watched).length;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, busy]);

  function close() {
    if (busy) return;
    setOpen(false);
    setError(null);
    setMessage(null);
    setDragging(false);
  }

  async function handleFiles(fileList: File[]) {
    if (fileList.length === 0) return;
    setBusy(true);
    setError(null);
    setMessage(`Reading ${fileList.length === 1 ? fileList[0].name : `${fileList.length} files`}…`);
    try {
      const data = await exportDataFromFiles(fileList);
      const next = importLetterboxdZip(data);
      const nextWatched = next.films.filter((film) => film.watched).length;
      const previousMetadata = library.tmdbByFilm ?? {};
      const keptMetadata: NonNullable<Library['tmdbByFilm']> = {};
      for (const film of next.films) {
        if (previousMetadata[film.id]) keptMetadata[film.id] = previousMetadata[film.id];
      }
      const previousMisses = library.tmdbMisses ?? {};
      const keptMisses: NonNullable<Library['tmdbMisses']> = {};
      for (const film of next.films) {
        if (previousMisses[film.id]) keptMisses[film.id] = previousMisses[film.id];
      }
      await saveLibrary({ ...next, tmdbByFilm: keptMetadata, tmdbMisses: keptMisses });
      setMessage(`Imported ${nextWatched} watched films. Reloading…`);
      window.setTimeout(() => window.location.reload(), 550);
    } catch (cause) {
      setBusy(false);
      setMessage(null);
      setError(
        cause instanceof LetterboxdImportError
          ? cause.message
          : 'The export could not be read. Check that it is the ZIP or CSV from Letterboxd.',
      );
    }
  }

  return (
    <>
      <button
        type="button"
        className="data-link"
        onClick={() => {
          setMessage(null);
          setError(null);
          setOpen(true);
        }}
      >
        Import
      </button>
      {open
        ? createPortal(
            <div
              className="import-overlay"
              role="presentation"
              onClick={(event) => {
                if (event.target === event.currentTarget) close();
              }}
            >
              <section
                className="import-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="import-title"
              >
                <header className="import-head">
                  <h2 id="import-title">Import Letterboxd export</h2>
                  <button type="button" className="import-close" onClick={close} disabled={busy}>
                    Close
                  </button>
                </header>
                <p className="import-copy">
                  Drop the ZIP from Letterboxd, or the CSV files from inside it. Current library:{' '}
                  {watchedCount} watched films.
                </p>

                <label
                  className={`import-drop${dragging ? ' is-dragging' : ''}${busy ? ' is-busy' : ''}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    void handleFiles(Array.from(event.dataTransfer.files));
                  }}
                >
                  <input
                    ref={inputRef}
                    className="sr-only"
                    type="file"
                    tabIndex={-1}
                    accept=".zip,.csv,application/zip,text/csv"
                    multiple
                    disabled={busy}
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      void handleFiles(files);
                      event.target.value = '';
                    }}
                  />
                  <span className="import-drop-title">
                    {busy ? 'Reading export…' : 'Drop your Letterboxd export here'}
                  </span>
                  <span className="import-drop-sub">
                    ZIP from Letterboxd, or CSV files from inside it
                  </span>
                  <span className="primary-button" aria-hidden="true">
                    Choose files
                  </span>
                </label>

                {error ? (
                  <p className="import-error" role="alert">
                    {error}
                  </p>
                ) : null}
                {message && !error ? (
                  <p className="import-status" role="status">
                    {message}
                  </p>
                ) : null}

                <p className="import-note">
                  The library saved in this browser is replaced. Existing TMDb matches for films still
                  present are kept.
                </p>
              </section>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
