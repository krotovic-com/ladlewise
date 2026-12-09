"use client";

import { useEffect, useRef } from "react";

/**
 * Bottom sheet built on <dialog>: focus is trapped, Escape and a tap on
 * the scrim close it. On tablets and desktops it is a centered dialog.
 */
export function BottomSheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        // A click on the dialog itself (not its content) is the scrim.
        if (event.target === event.currentTarget) onClose();
      }}
      className="text-ink fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-white p-0 backdrop:bg-[rgba(42,29,6,0.45)] md:inset-0 md:m-auto md:h-fit md:max-h-[85dvh] md:max-w-[520px] md:rounded-[28px]"
    >
      <div className="flex flex-col items-center gap-4 px-5 pt-2.5 pb-[max(36px,env(safe-area-inset-bottom))] md:px-7 md:pt-7 md:pb-7">
        <span
          aria-hidden
          className="bg-line h-[5px] w-10 rounded-[3px] md:hidden"
        />
        {open && children}
      </div>
    </dialog>
  );
}
