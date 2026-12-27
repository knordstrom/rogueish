import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

type DialogFocusOptions = {
  active?: boolean;
  initialFocusSelector?: string;
  onEscape?: () => void;
};

type DialogRegistration = {
  dialog: HTMLElement;
  initialFocusSelector: () => string | undefined;
  onEscape: () => void;
  restoreFocus: HTMLElement | null;
};

type AttributeSnapshot = {
  ariaHidden: string | null;
  inert: string | null;
};

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button",
  "input",
  "select",
  "textarea",
  "iframe",
  "summary",
  "[contenteditable='true']",
  "[tabindex]",
].join(",");

const dialogs: DialogRegistration[] = [];
const isolated = new Map<HTMLElement, AttributeSnapshot>();
let observedDialog: HTMLElement | null = null;
let mutationObserver: MutationObserver | null = null;
let focusRecoveryTimer: ReturnType<typeof setTimeout> | null = null;

function isFocusable(element: HTMLElement): boolean {
  if (element.tabIndex < 0) {
    return false;
  }

  if (element.matches(":disabled")) {
    return false;
  }

  if (element instanceof HTMLInputElement && element.type === "hidden") {
    return false;
  }

  let node: HTMLElement | null = element;

  while (node) {
    if (
      node.hasAttribute("hidden") ||
      node.hasAttribute("inert") ||
      node.getAttribute("aria-hidden") === "true"
    ) {
      return false;
    }

    const style = window.getComputedStyle(node);

    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }

    node = node.parentElement;
  }

  return true;
}

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    isFocusable,
  );
}

function focusElement(element: HTMLElement, scroll = false): void {
  element.focus({ preventScroll: true });

  if (scroll) {
    element.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
}

function focusInitialElement(
  dialog: HTMLElement,
  selector: string | undefined,
  scroll = false,
): void {
  const preferred = selector ? dialog.querySelector<HTMLElement>(selector) : null;

  if (preferred && isFocusable(preferred)) {
    focusElement(preferred, scroll);
    return;
  }

  focusElement(focusableElements(dialog)[0] ?? dialog, scroll);
}

function topDialog(): DialogRegistration | undefined {
  return dialogs[dialogs.length - 1];
}

function currentIsolationTargets(): Set<HTMLElement> {
  const top = topDialog();
  const targets = new Set<HTMLElement>();

  if (!top) {
    return targets;
  }

  let node: Element | null = top.dialog;

  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;

    if (!parent) {
      break;
    }

    for (const sibling of parent.children) {
      if (sibling !== node && sibling instanceof HTMLElement) {
        targets.add(sibling);
      }
    }

    node = parent;
  }

  return targets;
}

function syncModalIsolation(): void {
  const desired = currentIsolationTargets();

  for (const [element, snapshot] of isolated) {
    if (desired.has(element)) {
      continue;
    }

    if (snapshot.inert === null) {
      element.removeAttribute("inert");
    } else {
      element.setAttribute("inert", snapshot.inert);
    }

    if (snapshot.ariaHidden === null) {
      element.removeAttribute("aria-hidden");
    } else {
      element.setAttribute("aria-hidden", snapshot.ariaHidden);
    }

    isolated.delete(element);
  }

  for (const element of desired) {
    if (isolated.has(element)) {
      continue;
    }

    isolated.set(element, {
      ariaHidden: element.getAttribute("aria-hidden"),
      inert: element.getAttribute("inert"),
    });
    element.setAttribute("inert", "");
    element.setAttribute("aria-hidden", "true");
  }
}

function recoverTopDialog(scroll = true): void {
  const top = topDialog();

  if (!top || !top.dialog.isConnected) {
    return;
  }

  const active = document.activeElement;

  if (active instanceof HTMLElement && top.dialog.contains(active)) {
    if (active === top.dialog || isFocusable(active)) {
      return;
    }
  }

  focusInitialElement(top.dialog, top.initialFocusSelector(), scroll);
}

function queueFocusRecovery(): void {
  if (focusRecoveryTimer !== null) {
    return;
  }

  // Let the browser finish its own focus move first. A microtask here would
  // reclaim focus (and scroll the initial control back into view) between the
  // mousedown and mouseup of a click on a control farther down a long dialog.
  focusRecoveryTimer = setTimeout(() => {
    focusRecoveryTimer = null;
    recoverTopDialog();
  }, 0);
}

function observeTopDialog(): void {
  const target = topDialog()?.dialog ?? null;

  if (target === observedDialog) {
    return;
  }

  mutationObserver?.disconnect();
  observedDialog = target;

  if (!target) {
    return;
  }

  if (!mutationObserver) {
    mutationObserver = new MutationObserver(queueFocusRecovery);
  }

  mutationObserver.observe(target, {
    subtree: true,
    childList: true,
    attributes: true,
  });
}

function handleKeyDown(event: KeyboardEvent): void {
  const top = topDialog();

  if (!top) {
    return;
  }

  if (event.key === "Escape") {
    if (event.defaultPrevented || event.isComposing) {
      return;
    }

    // The top dialog owns Escape: stop the key before background or app-level handlers see it.
    event.preventDefault();
    event.stopPropagation();
    top.onEscape();
    return;
  }

  if (event.key !== "Tab") {
    return;
  }

  const focusable = focusableElements(top.dialog);

  if (focusable.length === 0) {
    event.preventDefault();
    focusElement(top.dialog, true);
    return;
  }

  const first = focusable[0]!;
  const last = focusable[focusable.length - 1]!;
  const active = document.activeElement;

  if (!(active instanceof HTMLElement) || !top.dialog.contains(active)) {
    event.preventDefault();
    focusElement(event.shiftKey ? last : first, true);
    return;
  }

  if (focusable.length === 1) {
    event.preventDefault();
    focusElement(first, true);
    return;
  }

  if (!focusable.includes(active)) {
    event.preventDefault();
    focusElement(event.shiftKey ? last : first, true);
    return;
  }

  if (event.shiftKey && active === first) {
    event.preventDefault();
    focusElement(last, true);
    return;
  }

  if (!event.shiftKey && active === last) {
    event.preventDefault();
    focusElement(first, true);
  }
}

function handleFocusIn(event: FocusEvent): void {
  const top = topDialog();

  if (!top || !top.dialog.isConnected) {
    return;
  }

  const target = event.target;

  if (target instanceof Node && top.dialog.contains(target)) {
    return;
  }

  focusInitialElement(top.dialog, top.initialFocusSelector(), true);
}

function handleFocusOut(event: FocusEvent): void {
  const top = topDialog();

  if (!top || !(event.target instanceof Node) || !top.dialog.contains(event.target)) {
    return;
  }

  queueFocusRecovery();
}

function attachListeners(): void {
  window.addEventListener("keydown", handleKeyDown, true);
  document.addEventListener("focusin", handleFocusIn, true);
  document.addEventListener("focusout", handleFocusOut, true);
}

function detachListeners(): void {
  window.removeEventListener("keydown", handleKeyDown, true);
  document.removeEventListener("focusin", handleFocusIn, true);
  document.removeEventListener("focusout", handleFocusOut, true);
}

function restoreFocusOrFallback(opener: HTMLElement | null): void {
  if (opener && opener.isConnected && isFocusable(opener)) {
    focusElement(opener);
    return;
  }

  const remaining = topDialog();

  if (remaining) {
    focusInitialElement(remaining.dialog, remaining.initialFocusSelector(), true);
    return;
  }

  const fallback = focusableElements(document.body)[0];

  if (fallback) {
    focusElement(fallback);
    return;
  }

  if (!document.body.hasAttribute("tabindex")) {
    document.body.setAttribute("tabindex", "-1");
  }

  focusElement(document.body);
}

function registerDialog(
  dialog: HTMLElement,
  onEscape: () => void,
  initialFocusSelector: () => string | undefined,
): () => void {
  const active = document.activeElement;
  const restoreFocus =
    active instanceof HTMLElement &&
    active !== document.body &&
    active !== document.documentElement &&
    !dialog.contains(active)
      ? active
      : null;
  const registration: DialogRegistration = {
    dialog,
    initialFocusSelector,
    onEscape,
    restoreFocus,
  };

  dialogs.push(registration);

  if (dialogs.length === 1) {
    attachListeners();
  }

  syncModalIsolation();
  observeTopDialog();
  focusInitialElement(dialog, initialFocusSelector(), false);

  return () => {
    const wasTop = topDialog() === registration;
    const index = dialogs.indexOf(registration);

    if (index !== -1) {
      dialogs.splice(index, 1);
    }

    syncModalIsolation();
    observeTopDialog();

    if (dialogs.length === 0) {
      detachListeners();
    }

    if (wasTop) {
      restoreFocusOrFallback(registration.restoreFocus);
    }
  };
}

/**
 * Gives a mounted `role="dialog"` element a focus trap, Escape handling, opener focus
 * restoration, and modal isolation. The most recently opened dialog is always the one that owns
 * keyboard focus and the only subtree left available to assistive technology.
 */
export function useDialogFocus<T extends HTMLElement = HTMLDivElement>(
  options: DialogFocusOptions = {},
): RefObject<T | null> {
  const { active = true, initialFocusSelector, onEscape } = options;
  const dialogRef = useRef<T>(null);
  const onEscapeRef = useRef(onEscape);
  const initialFocusSelectorRef = useRef(initialFocusSelector);

  useLayoutEffect(() => {
    onEscapeRef.current = onEscape;
    initialFocusSelectorRef.current = initialFocusSelector;
  }, [initialFocusSelector, onEscape]);

  useEffect(() => {
    if (!active) {
      return;
    }

    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    return registerDialog(
      dialog,
      () => onEscapeRef.current?.(),
      () => initialFocusSelectorRef.current,
    );
  }, [active]);

  return dialogRef;
}
