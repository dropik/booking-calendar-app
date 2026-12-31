import React from "react";
import { useTheme } from "@mui/material/styles";
import Menu, { MenuProps } from "@mui/material/Menu";
import { MenuListProps } from "@mui/material/MenuList";
import { PaperProps } from "@mui/material/Paper";
import { SxProps, Theme } from "@mui/material/styles";
import { TransitionProps } from "@mui/material/transitions";

import { M3SurfaceTint } from "./M3Tints";

export type M3MenuProps = Omit<MenuProps, "slotProps"> & {
  slotProps?: {
    paper?: PaperProps & { ref?: React.Ref<HTMLDivElement> },
    list?: MenuListProps,
    transition?: Pick<TransitionProps, "onEntering" | "onEntered" | "onExiting" | "onExited">,
  }
};

export default function M3Menu({ children, slotProps, ...props }: M3MenuProps): React.JSX.Element {
  const theme = useTheme();

  return (
    <Menu
      {...props}
      elevation={2}
      // the arrow keys start from the first entry, without showing it as focused after a click
      disableAutoFocusItem
      slotProps={{
        list: slotProps?.list,
        paper: {
          ...slotProps?.paper,
          sx: {
            backgroundColor: theme.palette.surface.main,
            minWidth: "7rem",
            maxWidth: "17.5rem",
            "& .surface-tint": {
              backgroundColor: theme.palette.surfaceTint.main,
              opacity: theme.opacities.surface2
            },
            ...slotProps?.paper?.sx,
          } as SxProps<Theme>
        },
        transition: {
          ...slotProps?.transition,
          mountOnEnter: true,
          unmountOnExit: true
        }
      }}
    >
      {children}
      <M3SurfaceTint />
    </Menu>
  );
}
