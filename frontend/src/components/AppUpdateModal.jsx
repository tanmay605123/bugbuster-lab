import { useCallback, useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { apiRequest } from '../utils/api.js';
import { getPlatformName, hapticTap, isNativeApp, openExternalUrl } from '../utils/native.js';

export const APP_WEB_VERSION = '2.0.0';
export const APP_VERSION_CODE = 2;

const AppUpdater = registerPlugin('AppUpdater');

function compareSemver(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

/**
 * Checks GET /api/app/version when running as an installed mobile app (Capacitor)
 * and presents an in-app Update Gate so users update immediately on open.
 */
export default function AppUpdateModal() {
  const [updateInfo, setUpdateInfo] = useState(null);
  const [installedInfo, setInstalledInfo] = useState({ version: APP_WEB_VERSION, build: APP_VERSION_CODE });
  const [dismissed, setDismissed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');

  const checkForUpdate = useCallback(async () => {
    if (!isNativeApp()) return;
    try {
      const [info, remote] = await Promise.all([
        CapApp.getInfo().catch(() => ({ version: APP_WEB_VERSION, build: String(APP_VERSION_CODE) })),
        apiRequest('/api/app/version', { timeoutMs: 8000 }),
      ]);

      const currentBuild = Number(info?.build) || APP_VERSION_CODE;
      const currentVersion = info?.version || APP_WEB_VERSION;
      setInstalledInfo({ version: currentVersion, build: currentBuild });

      const newerCode = Number(remote?.latestVersionCode || 0) > currentBuild;
      const newerSemver = compareSemver(remote?.latestVersion, APP_WEB_VERSION) > 0;
      const mustForce = Boolean(remote?.forceUpdate) && currentBuild < Number(remote?.minVersionCode || 0);

      if (newerCode || newerSemver) {
        setUpdateInfo({ ...remote, mustForce });
        setDismissed(false);
      } else {
        setUpdateInfo(null);
      }
    } catch {
      // Ignore transient offline errors on startup
    }
  }, []);

  useEffect(() => {
    if (!isNativeApp()) return undefined;
    checkForUpdate();

    const stateHandle = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        checkForUpdate();
      }
    });

    const progressHandle =
      Capacitor.isPluginAvailable('AppUpdater')
        ? AppUpdater.addListener('downloadProgress', (ev) => {
            if (typeof ev?.progress === 'number') {
              setProgress(ev.progress);
            }
          })
        : null;

    return () => {
      stateHandle.then((h) => h.remove()).catch(() => {});
      if (progressHandle && typeof progressHandle.then === 'function') {
        progressHandle.then((h) => h.remove()).catch(() => {});
      }
    };
  }, [checkForUpdate]);

  if (!updateInfo || (dismissed && !updateInfo.mustForce)) {
    return null;
  }

  const isAndroid = getPlatformName() === 'android';

  const handleInstallUpdate = async () => {
    hapticTap('medium');
    setStatusMessage('');

    if (isAndroid && Capacitor.isPluginAvailable('AppUpdater')) {
      setDownloading(true);
      setProgress(0);
      try {
        const res = await AppUpdater.downloadAndInstallApk({ url: updateInfo.apkDownloadUrl });
        if (res?.status === 'permission_required') {
          setStatusMessage(
            'Please allow "Install unknown apps" for BugBuster Lab in Android Settings, then tap Update again.'
          );
        } else {
          setStatusMessage('Installer launched! Confirm "Update" on your screen to finish updating.');
        }
      } catch (err) {
        setStatusMessage(err?.message || 'Opening update download in browser…');
        await openExternalUrl(updateInfo.apkDownloadUrl);
      } finally {
        setDownloading(false);
      }
      return;
    }

    await openExternalUrl(isAndroid ? updateInfo.apkDownloadUrl : updateInfo.liveWebUrl);
  };

  const handleLoadLiveApp = async () => {
    hapticTap('light');
    if (Capacitor.isPluginAvailable('AppUpdater')) {
      try {
        await AppUpdater.switchToLiveApp({ url: updateInfo.liveWebUrl });
        return;
      } catch {
        // Fallback below
      }
    }
    await openExternalUrl(updateInfo.liveWebUrl);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
    >
      <div className="glass-card" style={{ maxWidth: 440, width: '100%', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span className="status-badge status-sample">
            <span className="status-dot" aria-hidden="true" />
            Update Available · v{updateInfo.latestVersion}
          </span>
          <span className="pill-tag">Installed: v{installedInfo.version}</span>
        </div>

        <h2 id="app-update-title" style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>
          Update BugBuster Lab to continue
        </h2>
        <p style={{ margin: '0 0 14px', fontSize: '0.92rem', color: 'var(--text-slate)' }}>
          A newer version of BugBuster Lab is ready with Website Tester + GitHub Doctor upgrades. Update now to access the latest app.
        </p>

        {Array.isArray(updateInfo.releaseNotes) && updateInfo.releaseNotes.length > 0 && (
          <ul style={{ margin: '0 0 16px', paddingLeft: 18, fontSize: '0.86rem', color: 'var(--text-slate)' }}>
            {updateInfo.releaseNotes.map((note) => (
              <li key={note} style={{ marginBottom: 4 }}>{note}</li>
            ))}
          </ul>
        )}

        {downloading && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
              <span>Downloading APK update…</span>
              <strong>{progress}%</strong>
            </div>
            <div className="category-bar-track" style={{ height: 8 }}>
              <div
                style={{
                  width: `${progress}%`,
                  height: '100%',
                  background: 'var(--accent)',
                  borderRadius: 9999,
                  transition: 'width 0.2s ease',
                }}
              />
            </div>
          </div>
        )}

        {statusMessage && (
          <p role="status" style={{ fontSize: '0.84rem', padding: '10px 12px', borderRadius: 10, background: 'var(--accent-soft)', margin: '0 0 14px' }}>
            {statusMessage}
          </p>
        )}

        <div style={{ display: 'grid', gap: 10 }}>
          <button type="button" className="btn btn-primary" disabled={downloading} onClick={handleInstallUpdate}>
            {downloading ? `Downloading (${progress}%)…` : `Update Application (v${updateInfo.latestVersion})`}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleLoadLiveApp}>
            Open Live Updated App Now
          </button>
          {!updateInfo.mustForce && (
            <button type="button" className="btn btn-ghost" onClick={() => setDismissed(true)}>
              Remind me later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
