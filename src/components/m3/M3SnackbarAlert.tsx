import React from "react";
import { useTheme } from "@mui/material/styles";
import Alert from "@mui/material/Alert";

type M3SnackbarAlertProps = {
  children: React.ReactNode,
  /** Buttons after the text. */
  action?: React.ReactNode,
};

/** The dark message that Material 3 shows at the bottom of the page. */
export default function M3SnackbarAlert({ children, action }: M3SnackbarAlertProps): React.JSX.Element {
  const theme = useTheme();

  return (
    <Alert icon={<></>} sx={{
      height: "3rem",
      boxSizing: "border-box",
      py: 0,
      pl: "1rem",
      pr: action ? "0.5rem" : "1rem",
      backgroundColor: theme.palette.inverseSurface.main,
      color: theme.palette.inverseOnSurface.main,
      ".MuiAlert-icon": {
        mr: 0,
      },
      ".MuiAlert-message": {
        padding: 0,
        display: "flex",
        alignItems: "center",
        position: "relative",
        bottom: 0,
        height: "3rem",
      }
    }}>
      {children}
      {action}
    </Alert>
  );
}
