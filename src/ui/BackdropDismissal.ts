/** A popup opened on pointerup must ignore the click from that same gesture. */
export function dismissOnBackdrop(
  element: HTMLElement,
  onDismiss: () => void,
  isBackdrop: (event: PointerEvent) => boolean,
): void {
  let backdropPointer: number | undefined;
  element.addEventListener('pointerdown', event => {
    backdropPointer = isBackdrop(event) ? event.pointerId : undefined;
  });
  element.addEventListener('pointercancel', () => { backdropPointer = undefined; });
  element.addEventListener('pointerup', event => {
    const shouldDismiss = backdropPointer === event.pointerId && isBackdrop(event);
    backdropPointer = undefined;
    if (shouldDismiss) onDismiss();
  });
  element.addEventListener('close', () => { backdropPointer = undefined; });
}

export function isOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  if (event.target !== dialog) return false;
  const { left, top, right, bottom } = dialog.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}
