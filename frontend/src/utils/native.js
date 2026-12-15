import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Network } from '@capacitor/network';
import { getHapticsEnabledSync } from './secureStorage.js';

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

export function getPlatformName() {
  return Capacitor.getPlatform(); // 'ios' | 'android' | 'web'
}

export async function hapticTap(style = 'light') {
  if (!getHapticsEnabledSync() || !isNativeApp()) return;
  try {
    await Haptics.impact({
      style: style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light,
    });
  } catch {
    // Ignore haptics unsupported
  }
}

export async function hapticSuccess() {
  if (!getHapticsEnabledSync() || !isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // Ignore
  }
}

export async function hapticError() {
  if (!getHapticsEnabledSync() || !isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Error });
  } catch {
    // Ignore
  }
}

export async function copyTextNative(text) {
  try {
    if (isNativeApp()) {
      await Clipboard.write({ string: String(text ?? '') });
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(String(text ?? ''));
    }
    await hapticTap('light');
    return true;
  } catch {
    return false;
  }
}

export async function shareContentNative({ title, text, url }) {
  try {
    if (isNativeApp()) {
      await Share.share({ title, text, url, dialogTitle: title });
      await hapticTap('light');
      return { shared: true, method: 'native' };
    }
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return { shared: true, method: 'web-share' };
    }
  } catch (err) {
    if (err?.name === 'AbortError') return { shared: false };
  }

  const copied = await copyTextNative(url || text);
  return { shared: copied, method: 'clipboard' };
}

export async function openExternalUrl(url) {
  if (!url) return;
  try {
    if (isNativeApp()) {
      await Browser.open({ url, toolbarColor: '#4F46E5' });
      return;
    }
  } catch {
    // Fallback to browser window
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function syncNativeStatusBar(theme) {
  if (!isNativeApp()) return;
  try {
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
    if (getPlatformName() === 'android') {
      await StatusBar.setBackgroundColor({
        color: theme === 'dark' ? '#0B1120' : '#F8FAFC',
      });
    }
  } catch {
    // Ignore status bar failure
  }
}

export async function hideNativeSplash() {
  if (!isNativeApp()) return;
  try {
    await SplashScreen.hide();
  } catch {
    // Ignore
  }
}

export async function checkNetworkOnline() {
  try {
    if (isNativeApp()) {
      const status = await Network.getStatus();
      return Boolean(status.connected);
    }
  } catch {
    // Fall back to navigator
  }
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function subscribeNetworkChanges(callback) {
  let listenerHandle = null;
  if (isNativeApp()) {
    Network.addListener('networkStatusChange', (status) => {
      callback(Boolean(status.connected));
    })
      .then((h) => {
        listenerHandle = h;
      })
      .catch(() => {});
  }

  const onOnline = () => callback(true);
  const onOffline = () => callback(false);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);

  return () => {
    listenerHandle?.remove?.();
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  };
}
