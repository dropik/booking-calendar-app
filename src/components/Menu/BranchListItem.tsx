import React, { ReactNode, useContext, useState } from "react";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ArrowRightIcon from "@mui/icons-material/ArrowRight";

import { MenuContext } from ".";
import { ListNestedMenuExtensionProps } from "./ListNestedMenu";
import { MenuItemProps } from "./LeafListItem";

import { M3MenuProps } from "../m3/M3Menu";
import M3MenuItem from "../m3/M3MenuItem";
import NestedMenu from "./NestedMenu";

type CustomNestedMenuExtensionProps = {
  children: ReactNode
};

export type CustomNestedMenuProps = M3MenuProps & CustomNestedMenuExtensionProps;

type NestedMenuExtensionProps = ListNestedMenuExtensionProps | CustomNestedMenuExtensionProps;

export type BranchMenuItemProps = MenuItemProps & NestedMenuExtensionProps;

export default function BranchListItem({ text, icon, disabled, ...props}: BranchMenuItemProps): React.JSX.Element {
  const { anchorEl, setAnchorEl, focusedItemId, setFocusedItemId } = useContext(MenuContext);
  const [menuRef, setMenuRef] = useState<HTMLElement | null>(null);

  const openOnLeft = menuRef && anchorEl && ((document.body.clientWidth - anchorEl.getBoundingClientRect().right - 16) < menuRef.clientWidth);
  const anchorOriginHorizontal = openOnLeft ? "left" : "right";
  const transforOriginHorizontal = openOnLeft ? "right" : "left";

  const open = Boolean(anchorEl) && (focusedItemId === text);
  const id = open ? text : undefined;

  function openSubmenu(event: React.MouseEvent<HTMLElement>) {
    setAnchorEl?.(event.currentTarget);
    setFocusedItemId?.(text);
  }

  return (
    <>
      <M3MenuItem
        disabled={disabled}
        onMouseEnter={openSubmenu}
      >
        <ListItemIcon sx={{ flexBasis: "1.5rem", flexGrow: 0 }}>{icon}</ListItemIcon>
        <ListItemText sx={{ flexGrow: 1, mr: "0.75rem" }}>{text}</ListItemText>
        <ListItemIcon sx={{ flexBasis: "1.5rem", flexGrow: 0, mr: 0 }}><ArrowRightIcon /></ListItemIcon>
      </M3MenuItem>
      <NestedMenu
        {...props}
        id={id}
        anchorEl={anchorEl}
        open={open}
        sx={{ pointerEvents: "none" }}
        slotProps={{ paper: { ref: setMenuRef, sx: { pointerEvents: "all" } } }}
        anchorOrigin={{ vertical: "top", horizontal: anchorOriginHorizontal }}
        transformOrigin={{ vertical: "top", horizontal: transforOriginHorizontal }}
      />
    </>
  );
}
