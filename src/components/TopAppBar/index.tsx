import React from "react";

import Stack from "@mui/material/Stack";
import AppBar from "@mui/material/AppBar";

import M3DrawerAdjacent from "../m3/M3DrawerAdjacent";
import Tint from "./Tint";

type TopAppBarProps = {
  children: React.ReactNode
};

export default function TopAppBar({ children }: TopAppBarProps): React.JSX.Element {
  return (
    <AppBar sx={{
      position: "sticky",
      pr: "0 !important",
      display: "flex",
      flexDirection: "row"
    }}>
      <M3DrawerAdjacent sx={{ width: "100%" }}>
        <Stack sx={{ width: "100%" }}>
          {children}
        </Stack>
      </M3DrawerAdjacent>
      <Tint />
    </AppBar>
  );
}
