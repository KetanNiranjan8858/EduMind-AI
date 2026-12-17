import React, { useLayoutEffect, useRef } from 'react';

// Native modals keep focus inside, make the background inert and restore the opener.
export default function ModalDialog({ label, labelledBy, onClose, className = '', children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector('[data-initial-focus]')?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-label={label} aria-labelledby={labelledBy} className={`app-dialog ${className}`}
      onCancel={event => {
        event.preventDefault();
        onClose?.();
      }}>
      {children}
    </dialog>
  );
}
