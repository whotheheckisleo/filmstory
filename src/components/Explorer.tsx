import { useEffect, useRef } from 'react';
import { buildLegacyData } from '../data/legacy';
import type { Library } from '../data/types';
import { startNocturneApp } from '../legacy/nocturneApp.js';
import LibraryImportButton from './LibraryImportButton';

export default function Explorer({ library }: { library: Library }) {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    document.body.classList.add('theme-filmstory');
    const legacyData = buildLegacyData(library);
    startNocturneApp(legacyData);

    return () => {
      document.body.classList.remove('theme-filmstory', 'no-meta', 'is-locked');
    };
  }, [library]);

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
            <button type="button" className="nav-tab" data-action="mode" data-mode="calendar">
              Calendar
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="ratings">
              Ratings
            </button>
            <button type="button" className="nav-tab" data-action="mode" data-mode="world">
              World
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
