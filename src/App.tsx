import { useEffect, useState } from 'react';
import Explorer from './components/Explorer';
import Landing from './components/Landing';
import LoadingScreen from './components/LoadingScreen';
import { enrichLibrary, missingTmdbFilms } from './data/enrich';
import { exportDataFromFiles } from './data/import/files';
import { LetterboxdImportError, importLetterboxdZip } from './data/import/parseExport';
import { loadLibrary, saveLibrary } from './data/storage';
import type { Library } from './data/types';

interface EnrichProgressState {
  done: number;
  total: number;
  current: string;
}

export default function App() {
  const [library, setLibrary] = useState<Library | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [importName, setImportName] = useState<string | null>(null);
  const [skipEnrich, setSkipEnrich] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<EnrichProgressState | null>(null);
  const [enrichError, setEnrichError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadLibrary().then((stored) => {
      if (active) setLibrary(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!library || skipEnrich || enrichError) return;
    const missing = missingTmdbFilms(library);
    if (missing.length === 0) return;

    const controller = new AbortController();
    let active = true;
    setEnrichProgress({ done: 0, total: missing.length, current: '' });

    void enrichLibrary(library, {
      signal: controller.signal,
      onProgress: (progress) => {
        if (!active) return;
        setEnrichProgress({
          done: progress.done,
          total: progress.total,
          current: progress.current,
        });
      },
    }).then((outcome) => {
      if (!active) return;
      if (outcome.status === 'complete') {
        setEnrichProgress(null);
        setLibrary(outcome.library);
        return;
      }
      if (outcome.status === 'unavailable') {
        setEnrichProgress(null);
        setSkipEnrich(true);
        if (outcome.library !== library) setLibrary(outcome.library);
        return;
      }
      setEnrichProgress(null);
      setEnrichError(outcome.message ?? 'The artwork service stopped responding.');
      if (outcome.library !== library) setLibrary(outcome.library);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [library, skipEnrich, enrichError]);

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    setImportName(files.length === 1 ? files[0].name : `${files.length} CSV files`);
    // Let the loading screen paint before reading and parsing the export.
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    try {
      const data = await exportDataFromFiles(files);
      const result = importLetterboxdZip(data);
      await saveLibrary(result);
      setSkipEnrich(false);
      setEnrichError(null);
      setEnrichProgress(null);
      setLibrary(result);
    } catch (cause) {
      setImportName(null);
      setError(
        cause instanceof LetterboxdImportError
          ? cause.message
          : 'The export could not be read. Check that it is the ZIP downloaded from Letterboxd.',
      );
    } finally {
      setImportName(null);
    }
  }

  function openWithoutArtwork() {
    setEnrichProgress(null);
    setEnrichError(null);
    setSkipEnrich(true);
  }

  if (library === undefined && !importName) {
    return <LoadingScreen />;
  }

  if (importName) {
    return <LoadingScreen />;
  }

  const needsEnrichment = Boolean(library && missingTmdbFilms(library).length > 0);

  if (library && needsEnrichment && !skipEnrich) {
    if (enrichError) {
      return (
        <LoadingScreen
          label="Couldn't finish adding artwork"
          detail={enrichError}
          action={
            <button type="button" className="secondary-button" onClick={openWithoutArtwork}>
              Open library anyway
            </button>
          }
        />
      );
    }
    const total = enrichProgress?.total ?? missingTmdbFilms(library).length;
    const done = enrichProgress?.done ?? 0;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    const current = done > 0 ? enrichProgress?.current : '';
    return (
      <LoadingScreen
        progress={percent}
        label={`${done} / ${total} films`}
        detail={current || '\u00a0'}
      />
    );
  }

  if (!library) {
    return <Landing onFiles={handleFiles} error={error} />;
  }

  return <Explorer library={library} onLibraryChange={setLibrary} />;
}
