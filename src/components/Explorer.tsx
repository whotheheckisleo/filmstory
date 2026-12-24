import { useEffect, useRef, useState } from 'react';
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

const NAV_ITEMS = [
  ['all', 'All time'],
  ['year', 'By year'],
  ['films', 'Films'],
  ['directors', 'Directors'],
  ['cast', 'Cast'],
  ['calendar', 'Calendar'],
  ['ratings', 'Ratings'],
  ['world', 'World'],
  ['watchlist', 'Watchlist'],
] as const;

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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        menuToggleRef.current?.focus();
      }
    };
    const desktop = window.matchMedia('(min-width: 761px)');
    const onMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onMediaChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onMediaChange);
    };
  }, [menuOpen]);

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
          <a
            className="brand"
            href="#all"
            data-action="home"
            aria-label="Filmstory, All time"
            onClick={() => setMenuOpen(false)}
          >
            <span className="brand-name">Filmstory</span>
          </a>
          <nav className="main-nav" aria-label="Views">
            {NAV_ITEMS.map(([mode, label]) => (
              <button key={mode} type="button" className="nav-tab" data-action="mode" data-mode={mode}>
                {label}
              </button>
            ))}
          </nav>
          <div className="header-tools">
            <div className="scope-control" id="scopeControl" />
            <LibraryImportButton library={library} />
          </div>
          <button
            ref={menuToggleRef}
            type="button"
            className="mobile-menu-toggle"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobileMenu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path
                  d="M4 4l12 12M16 4L4 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path
                  d="M3 5h14M3 10h14M3 15h14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
          <div className={`mobile-menu-layer${menuOpen ? ' is-open' : ''}`}>
            <div
              className="mobile-menu-scrim"
              aria-hidden="true"
              onClick={() => setMenuOpen(false)}
            />
            <nav className="mobile-menu" id="mobileMenu" aria-label="Views">
              <div className="mobile-menu-list">
                {NAV_ITEMS.map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className="nav-tab mobile-nav-tab"
                    data-action="mode"
                    data-mode={mode}
                    onClick={() => setMenuOpen(false)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mobile-menu-foot">
                <LibraryImportButton
                  library={library}
                  className="mobile-menu-import"
                  onOpen={() => setMenuOpen(false)}
                />
              </div>
            </nav>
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
