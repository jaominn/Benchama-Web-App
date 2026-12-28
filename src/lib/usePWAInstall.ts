import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let capturedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalledFlag = false;
const promptListeners = new Set<() => void>();

function notifyPromptListeners() {
  promptListeners.forEach((fn) => fn());
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mediaQueries = [
      '(display-mode: standalone)',
      '(display-mode: fullscreen)',
      '(display-mode: minimal-ui)',
      '(display-mode: window-controls-overlay)',
    ];
    const matchedMedia = mediaQueries.some(
      (q) => typeof window.matchMedia === 'function' && window.matchMedia(q).matches
    );
    const iosStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const androidTwa =
      typeof document !== 'undefined' &&
      document.referrer.startsWith('android-app://');
    return matchedMedia || iosStandalone || androidTwa;
  } catch {
    return false;
  }
}

function detectIOSDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isClassicIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return isClassicIOS || isIPadOS;
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    capturedInstalledFlag = true;
    capturedDeferredPrompt = null;
    notifyPromptListeners();
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(
    () => capturedInstalledFlag || detectStandaloneMode()
  );
  const [isIOS] = useState<boolean>(() => detectIOSDevice());

  useEffect(() => {
    const syncState = () => {
      setDeferredPrompt(capturedDeferredPrompt);
      setIsInstalled(capturedInstalledFlag || detectStandaloneMode());
    };

    syncState();
    promptListeners.add(syncState);

    const mql =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const onDisplayModeChange = () => syncState();
    mql?.addEventListener?.('change', onDisplayModeChange);

    return () => {
      promptListeners.delete(syncState);
      mql?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPrompt ?? capturedDeferredPrompt;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        capturedInstalledFlag = true;
        capturedDeferredPrompt = null;
        setDeferredPrompt(null);
        setIsInstalled(true);
        notifyPromptListeners();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}
