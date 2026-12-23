import { useEffect, useRef } from 'react';
import { enrichWatchlist, missingWatchlistTmdbFilms } from '../data/enrich';
import { buildLegacyData } from '../data/legacy';
import type { Library } from '../data/types';
import { startNocturneApp } from '../legacy/nocturneApp.js';
import LibraryImportButton from './LibraryImportButton';

interface WatchlistJob {
  status: 'running' | 'ready' | 'failed' | 'unavailable';
  done?: number;
  total?: number;
  current?: string;
  message?: string;
}

interface NocturneApi {
  setWatchlistJob: (job: WatchlistJob | null) => void;
  applyWatchlistData: (
    watchlistFilms: unknown,
    watchlistById: unknown,
    job: WatchlistJob | null,
  ) => void;
}

export default function Explorer({
  library,
  onLibraryChange,
}: {
  library: Library;
  onLibraryChange?: (library: Library) => void;
}) {
  const started = useRef(false);
  const onLibraryChangeRef = useRef(onLibraryChange);
  onLibraryChangeRef.current = onLibraryChange;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    document.body.classList.add('theme-filmstory');
    const legacyData = buildLegacyData(library);
    const api = startNocturneApp(legacyData) as NocturneApi | undefined;

    const missingWatchlist = missingWatchlistTmdbFilms(library);
    const controller = new AbortController();
    let active = true;

    if (api && missingWatchlist.length > 0) {
      api.setWatchlistJob({
        status: 'running',
        done: 0,
        total: missingWatchlist.length,
        current: missingWatchlist[0]?.title ?? '',
      });
      void enrichWatchlist(library, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!active) return;
          api.setWatchlistJob({
            status: 'running',
            done: progress.done,
            total: progress.total,
            current: progress.current,
          });
        },
      }).then((outcome) => {
        if (!active) return;
        if (outcome.status === 'unavailable') {
          api.setWatchlistJob({ status: 'unavailable', message: outcome.message });
          return;
        }
        const updatedLegacy = buildLegacyData(outcome.library);
        const failed = outcome.status === 'failed';
        api.applyWatchlistData(
          updatedLegacy.watchlistFilms,
          updatedLegacy.watchlistById,
          failed
            ? {
                status: 'failed',
                message:
                  outcome.message ??
                  'Some watchlist details could not be loaded. Showing the details already saved.',
              }
            : null,
        );
        onLibraryChangeRef.current?.(outcome.library);
      });
    }

    return () => {
      active = false;
      controller.abort();
      document.body.classList.remove('theme-filmstory', 'no-meta', 'is-locked');
    };
    // Boot once; later library updates only sync the import button and metadata refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="legacy-root">
      <div className="scroll-progress" aria-hidden="true" />
      <a className="skip" href="#main">
        Skip to content
      </a>

      <header className="app-header">
        <div className="header-inner">
          <a className="brand" href="#all" data-action="home" aria-label="Filmstory, All time">
            <span className="brand-name">Filmstory</span>
          </a>
          <nav className="main-nav" aria-label="Views">
            <button type="button" className="nav-tab" data-action="mode" data-mode="all">
              All time
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="year">
              By year
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="films">
              Films
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="directors">
              Directors
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="cast">
              Cast
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="calendar">
              Calendar
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="ratings">
              Ratings
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="world">
              World
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="watchlist">
              Watchlist
            </button>
          </nav>
          <div className="header-tools">
            <div className="scope-control" id="scopeControl" />
            <LibraryImportButton library={library} />
          </div>
        </div>
      </header>

      <main className="app-main" id="main" tabIndex={-1} />

      <footer className="app-footer">
        <p>
          Filmstory is an unofficial personal project, not affiliated with Letterboxd. This product
          uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </footer>

      <dialog className="data-dialog" id="dataDialog" aria-labelledby="dataDialogTitle">
        <div className="dialog-inner" id="dataDialogInner" />
      </dialog>
    </div>
  );
}
