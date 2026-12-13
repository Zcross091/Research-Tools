import { useEffect } from 'react';

/**
 * Shared modal behaviour:
 * - Escape closes the modal
 * - Body scroll is locked while open
 * - Focus moves into the dialog on open and is restored on close
 * Use together with role="dialog" aria-modal="true" and a backdrop
 * onClick that closes only when the backdrop itself was clicked.
 */
export function useModalA11y(isActive, onClose) {
  useEffect(() => {
    if (!isActive) return undefined;

    const previouslyFocused = document.activeElement;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus the first focusable element inside the dialog, if any.
    // Defensive: an a11y convenience must never crash the app (an invalid
    // selector here previously took the whole UI to the error boundary).
    try {
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      const focusable = dialog?.querySelector(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      focusable?.focus?.();
    } catch (e) {
      console.warn('[useModalA11y] focus management skipped:', e?.message);
    }

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [isActive, onClose]);
}

export function backdropClose(onClose) {
  return (e) => {
    if (e.target === e.currentTarget) onClose();
  };
}
