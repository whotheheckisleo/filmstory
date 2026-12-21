import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface LandingProps {
  onFiles: (files: File[]) => void | Promise<void>;
  error: string | null;
}

const EXPORT_URL = 'https://letterboxd.com/settings/data/';

function ExportGuide({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="import-overlay"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="import-modal landing-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-guide-title"
      >
        <header className="import-head">
          <h2 id="export-guide-title">How to export from Letterboxd</h2>
          <button ref={closeRef} type="button" className="import-close" onClick={onClose}>
            Close
          </button>
        </header>

        <ol className="guide-steps">
          <li>
            <span className="guide-num">1</span>
            <div>
              <strong>Open Letterboxd&rsquo;s data settings.</strong>
              <p>Sign in, then go to Settings &rarr; Data.</p>
            </div>
          </li>
          <li>
            <span className="guide-num">2</span>
            <div>
              <strong>Click &ldquo;Export Your Data&rdquo;.</strong>
              <p>Letterboxd builds a ZIP of your films, diary, ratings and reviews.</p>
            </div>
          </li>
          <li>
            <span className="guide-num">3</span>
            <div>
              <strong>Download the ZIP from the email.</strong>
              <p>The email link usually arrives within a few minutes.</p>
            </div>
          </li>
          <li>
            <span className="guide-num">4</span>
            <div>
              <strong>Bring that ZIP back here.</strong>
              <p>
                No need to unzip it — the CSV files inside (<code>watched.csv</code>,{' '}
                <code>diary.csv</code>) work too.
              </p>
            </div>
          </li>
        </ol>

        <div className="guide-actions">
          <a
            className="primary-button guide-link"
            href={EXPORT_URL}
            target="_blank"
            rel="noreferrer noopener"
          >
            Open Letterboxd data settings
          </a>
          <button type="button" className="secondary-button" onClick={onClose}>
            Back to Filmstory
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

export default function Landing({ onFiles, error }: LandingProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <div className="app">
      <header className="site-header">
        <span className="wordmark">Filmstory</span>
      </header>
      <main className="page" id="main">
        <h1>Filmstory: A Letterboxd stats viewer</h1>
        <p className="lede">
          Drop in your Letterboxd export to browse your films, ratings, diary and stats. Nothing
          leaves this browser.
        </p>

        <label
          className={`drop-zone${dragging ? ' is-dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const files = Array.from(event.dataTransfer.files);
            if (files.length > 0) void onFiles(files);
          }}
        >
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            tabIndex={-1}
            accept=".zip,.csv,application/zip,text/csv"
            multiple
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              if (files.length > 0) void onFiles(files);
              event.target.value = '';
            }}
          />
          <span className="drop-title">Drop your Letterboxd export</span>
          <span className="drop-or">ZIP from Letterboxd, or the CSVs inside it</span>
          <span className="primary-button" aria-hidden="true">
            Choose ZIP
          </span>
        </label>

        {error ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : null}

        <div className="how-row">
          <button type="button" className="secondary-button" onClick={() => setGuideOpen(true)}>
            How to get your export
          </button>
        </div>
      </main>

      {guideOpen ? <ExportGuide onClose={() => setGuideOpen(false)} /> : null}
    </div>
  );
}
