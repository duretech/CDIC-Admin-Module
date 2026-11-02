/** Shared react-select props: portal menus + lock page scroll while open. */

let scrollLockCount = 0;
let previousBodyOverflow = "";

const lockPageScroll = () => {
  if (typeof document === "undefined") return;
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow || "";
    document.body.style.overflow = "hidden";
    document.querySelector(".im-page")?.classList.add("im-dropdown-open");
  }
  scrollLockCount += 1;
};

const unlockPageScroll = () => {
  if (typeof document === "undefined") return;
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    previousBodyOverflow = "";
    document.querySelector(".im-page")?.classList.remove("im-dropdown-open");
  }
};

/** Force-unlock if a menu unmounts without onMenuClose (e.g. options rebuild on Ignore). */
export const resetSelectScrollLock = () => {
  scrollLockCount = 0;
  if (typeof document === "undefined") return;
  document.body.style.overflow = previousBodyOverflow || "";
  previousBodyOverflow = "";
  document.querySelector(".im-page")?.classList.remove("im-dropdown-open");
};

/**
 * Call before setState that rebuilds many Selects while a menu is open.
 * Defers the update so react-select can close its portal itself (do not remove
 * portal nodes from the DOM — that races React and throws removeChild errors).
 */
export const afterSelectClose = (fn) => {
  resetSelectScrollLock();
  if (typeof window === "undefined") {
    fn();
    return;
  }
  window.requestAnimationFrame(() => {
    window.setTimeout(fn, 0);
  });
};

export const SELECT_MENU_PORTAL = {
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
};

export const selectMenuProps = {
  menuPortalTarget: typeof document !== "undefined" ? document.body : null,
  menuPosition: "fixed",
  closeMenuOnSelect: true,
  blurInputOnSelect: true,
  onMenuOpen: lockPageScroll,
  onMenuClose: unlockPageScroll,
  styles: SELECT_MENU_PORTAL,
};
