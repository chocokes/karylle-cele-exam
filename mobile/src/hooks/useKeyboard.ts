import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/** Desktop keyboard shortcuts (web only). Ignored while typing in inputs. */
export function useKeyboardShortcuts(handlers: Record<string, (e: KeyboardEvent) => void>, enabled = true) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const key = `${e.ctrlKey || e.metaKey ? 'mod+' : ''}${e.key.length === 1 ? e.key.toLowerCase() : e.key}`;
      const h = ref.current[key];
      if (h) {
        e.preventDefault();
        h(e);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
