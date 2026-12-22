import React, { useEffect } from 'react';
import { MonacoUtils } from '@deephaven/console';
import { DownloadServiceWorkerUtils } from '@deephaven/iris-grid';
// Vite turns a `?worker` import into a worker constructor, so Monaco stays lazy.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import MonacoWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import MonacoJsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import AppRouter from './main/AppRouter';

// load addional css for playwright docker tests
if (import.meta.env.VITE_PLAYWRIGHT_CSS === '1') {
  await import('./Playwright.css');
}

export function AppRoot(): JSX.Element {
  useEffect(function init() {
    DownloadServiceWorkerUtils.register(
      new URL(
        `${import.meta.env.BASE_URL ?? ''}download/serviceWorker.js`,
        window.location.href
      )
    );

    MonacoUtils.init({
      getWorker: (id: string, label: string) => {
        if (label === 'json') {
          return new MonacoJsonWorker();
        }
        return new MonacoWorker();
      },
    });
  }, []);

  return <AppRouter />;
}

export default AppRoot;
