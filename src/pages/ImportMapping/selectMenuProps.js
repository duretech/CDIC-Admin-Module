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

/** Force-unlock if a menu unmounts without onMenuClose (e.g. step change). */
export const resetSelectScrollLock = () => {
  scrollLockCount = 0;
  if (typeof document === "undefined") return;
  document.body.style.overflow = previousBodyOverflow || "";
  previousBodyOverflow = "";
  document.querySelector(".im-page")?.classList.remove("im-dropdown-open");
};

export const SELECT_MENU_PORTAL = {
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
};

export const selectMenuProps = {
  menuPortalTarget: typeof document !== "undefined" ? document.body : null,
  menuPosition: "fixed",
  onMenuOpen: lockPageScroll,
  onMenuClose: unlockPageScroll,
  styles: SELECT_MENU_PORTAL,
};
