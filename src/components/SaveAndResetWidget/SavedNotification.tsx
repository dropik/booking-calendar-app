import React, { useContext } from "react";
import Alert from "@mui/material/Alert";

import { SaveAndResetWidgetContext } from ".";

import M3Snackbar from "../m3/M3Snackbar";

export default function SavedNotification(): React.JSX.Element {
  const { status } = useContext(SaveAndResetWidgetContext);

  function resetIdle() {
    status.reset();
  }

  return (
    <M3Snackbar open={status.isSuccess} onClose={resetIdle} autoHideDuration={1000}>
      <Alert severity="success">Modifiche salvate!</Alert>
    </M3Snackbar>
  );
}
