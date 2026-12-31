import React, { useContext } from "react";
import Alert from "@mui/material/Alert";

import { SaveAndResetWidgetContext } from ".";

import M3Snackbar from "../m3/M3Snackbar";

export default function SavingNotification(): React.JSX.Element {
  const { status } = useContext(SaveAndResetWidgetContext);

  return (
    <M3Snackbar open={status.isLoading}>
      <Alert severity="info">Salviamo modifiche...</Alert>
    </M3Snackbar>
  );
}
