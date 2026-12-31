import React, { ReactNode, useContext } from "react";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";

import { MenuContext } from ".";

import M3MenuItem from "../m3/M3MenuItem";

export type MenuItemProps = {
  text: string,
  icon: ReactNode,
  disabled?: boolean
};

export type LeafMenuItemProps = MenuItemProps & {
  onClick: (event: React.MouseEvent<HTMLElement>) => void
};

export default function LeafListItem({ text, icon, disabled, onClick }: LeafMenuItemProps): React.JSX.Element {
  const { onAnyItemClick, setAnchorEl, setFocusedItemId } = useContext(MenuContext);

  return(
    <M3MenuItem
      disabled={disabled}
      onClick={(event) => {
        onClick(event);
        onAnyItemClick();
      }}
      onMouseEnter={() => {
        setAnchorEl?.(undefined);
        setFocusedItemId?.(text);
      }}
    >
      <ListItemIcon sx={{ flexBasis: "1.5rem", flexGrow: 0 }}>{icon}</ListItemIcon>
      <ListItemText sx={{ flexGrow: 1, mr: "0.75rem" }}>{text}</ListItemText>
      <ListItemIcon sx={{ flexBasis: "1.5rem", flexGrow: 1, mr: 0 }} />
    </M3MenuItem>
  );
}
