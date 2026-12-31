import React from "react";
import { useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";
import AppBar from "@mui/material/AppBar";

import { useAppSelector } from "../../redux/hooks";

import M3DrawerAdjacent from "../m3/M3DrawerAdjacent";

type TopAppBarProps = {
  children: React.ReactNode
};

export default function TopAppBar({ children }: TopAppBarProps): React.JSX.Element {
  const theme = useTheme();
  const isScrolled = useAppSelector((state) => state.scroll.top > 0);

  return (
    <AppBar sx={{
      position: "sticky",
      pr: "0 !important",
      display: "flex",
      flexDirection: "row",
      backgroundColor: (isScrolled ? theme.palette.surface2 : theme.palette.surface).main,
      transition: theme.transitions.create("background-color", {
        duration: theme.transitions.duration.standard,
        easing: theme.transitions.easing.emphasized
      })
    }}>
      <M3DrawerAdjacent sx={{ width: "100%" }}>
        <Stack sx={{ width: "100%" }}>
          {children}
        </Stack>
      </M3DrawerAdjacent>
    </AppBar>
  );
}
