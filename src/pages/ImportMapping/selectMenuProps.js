/** Shared react-select props: portal menus + lock page scroll while open. */

const lockPageScroll = () => {
  if (typeof document === "undefined") return;
  const page = document.querySelector(".im-page");
  if (page) page.classList.add("im-dropdown-open");
  document.body.style.overflow = "hidden";
};

const unlockPageScroll = () => {
  if (typeof document === "undefined") return;
  const page = document.querySelector(".im-page");
  if (page) page.classList.remove("im-dropdown-open");
  if (!document.querySelector(".im-select__menu")) {
    document.body.style.overflow = "";
  }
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
