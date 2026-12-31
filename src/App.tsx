import React from "react";
import { BrowserRouter } from "react-router";
import Box from "@mui/material/Box";

import M3GlobalStyles from "./components/m3/M3GlobalStyles";
import ResizeHandler from "./components/ResizeHandler";
import AppRoutes from "./components/AppRoutes";
import SnackbarMessage from "./components/SnackbarMessage";
import NewVersionMessage from "./components/NewVersionMessage";

export default function App(): React.JSX.Element {
  return (
    // a page is replaced at once, instead of staying for a moment after the address has changed
    <BrowserRouter useTransitions={false}>
      <Box>
        <M3GlobalStyles />
        <AppRoutes />
        <SnackbarMessage />
        <NewVersionMessage />
        <ResizeHandler />
      </Box>
    </BrowserRouter>
  );
}
