(function () {
  "use strict";

  const dialog = document.querySelector("[data-booking-dialog]");
  const openButton = document.querySelector("[data-booking-open]");
  if (!dialog || !openButton) return;

  const panel = dialog.querySelector("[data-booking-panel]");
  const frame = dialog.querySelector("[data-booking-frame]");
  const closeButtons = dialog.querySelectorAll("[data-booking-close]");
  const focusableSelector = [
    "a[href]",
    "button:not([disabled])",
    "iframe",
    "[tabindex]:not([tabindex='-1'])"
  ].join(",");
  let previousFocus = null;
  let closeTimer = null;

  const visibleFocusableElements = () => Array.from(dialog.querySelectorAll(focusableSelector))
    .filter((element) => element.getClientRects().length > 0);

  const loadCalendar = () => {
    if (!frame || frame.src) return;
    frame.src = frame.dataset.src;
  };

  const openDialog = () => {
    if (dialog.classList.contains("is-open")) return;
    window.clearTimeout(closeTimer);
    previousFocus = openButton;
    document.body.appendChild(dialog);
    dialog.classList.remove("is-loaded");
    dialog.classList.add("is-open");
    dialog.setAttribute("aria-hidden", "false");
    document.body.classList.add("booking-dialog-open", "modal-open");
    window.dispatchEvent(new CustomEvent("site:modal-open", { detail: { modal: dialog } }));
    loadCalendar();

    const closeButton = dialog.querySelector("[data-booking-close]");
    if (closeButton) closeButton.focus({ preventScroll: true });
  };

  const closeDialog = () => {
    if (!dialog.classList.contains("is-open")) return;
    dialog.classList.remove("is-open");
    dialog.setAttribute("aria-hidden", "true");
    document.body.classList.remove("booking-dialog-open", "modal-open");
    window.dispatchEvent(new CustomEvent("site:modal-close", { detail: { modal: dialog } }));

    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus({ preventScroll: true });
    }

    closeTimer = window.setTimeout(() => {
      dialog.classList.remove("is-loaded");
      if (frame) frame.removeAttribute("src");
    }, 260);
  };

  openButton.addEventListener("click", openDialog);
  closeButtons.forEach((button) => button.addEventListener("click", closeDialog));

  if (frame) {
    frame.addEventListener("load", () => dialog.classList.add("is-loaded"));
  }

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });

  window.addEventListener("keydown", (event) => {
    if (!dialog.classList.contains("is-open")) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeDialog();
      return;
    }

    if (event.key !== "Tab") return;
    const focusable = visibleFocusableElements();
    if (!focusable.length) {
      event.preventDefault();
      if (panel) panel.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}());
