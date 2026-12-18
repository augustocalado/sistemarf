import { useEffect, useState } from 'react'

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

interface PwaInstallSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null
  isInstalled: boolean
  isIos: boolean
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: minimal-ui)').matches ||
      nav.standalone === true,
  )
}

function detectIos(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent || ''
  const isTouchMac = window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1
  return /iphone|ipad|ipod/i.test(ua) || isTouchMac
}

const snapshot: PwaInstallSnapshot = {
  deferredPrompt: null,
  isInstalled: detectStandalone(),
  isIos: detectIos(),
}

const listeners = new Set<() => void>()

function emitChange() {
  listeners.forEach((listener) => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    snapshot.deferredPrompt = event as BeforeInstallPromptEvent
    emitChange()
  })

  window.addEventListener('appinstalled', () => {
    snapshot.deferredPrompt = null
    snapshot.isInstalled = true
    emitChange()
  })

  const mq = window.matchMedia?.('(display-mode: standalone)')
  mq?.addEventListener?.('change', (e) => {
    if (e.matches) {
      snapshot.isInstalled = true
      snapshot.deferredPrompt = null
      emitChange()
    }
  })
}

export function usePwaInstall() {
  const [, setTick] = useState(0)

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1)
    listeners.add(onChange)
    return () => {
      listeners.delete(onChange)
    }
  }, [])

  const triggerInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = snapshot.deferredPrompt
    if (!promptEvent) return 'unavailable'
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    snapshot.deferredPrompt = null
    if (choice.outcome === 'accepted') {
      snapshot.isInstalled = true
    }
    emitChange()
    return choice.outcome
  }

  return {
    isInstalled: snapshot.isInstalled,
    canPromptNative: Boolean(snapshot.deferredPrompt),
    isIos: snapshot.isIos,
    triggerInstall,
  }
}
