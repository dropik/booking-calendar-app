import React from "react";
import { useTheme } from "@mui/material/styles";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";

import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { hide as hideMessage } from "../redux/snackbarMessageSlice";

import M3Snackbar from "./m3/M3Snackbar";
import M3SnackbarAlert from "./m3/M3SnackbarAlert";
import M3IconButton from "./m3/M3IconButton";

export default function SnackbarMessage(): React.JSX.Element {
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const message = useAppSelector((state) => state.snackbarMessage.message);
  const open = useAppSelector((state) => state.snackbarMessage.show);

  function close() {
    dispatch(hideMessage());
  }

  return (
    <M3Snackbar open={open} autoHideDuration={message.type === "error" ? undefined : 3000} onClose={close}>
      <M3SnackbarAlert action={message.type === "error" ? (
        <M3IconButton aria-label="Chiudi messaggio" onClick={close} sx={{
          ml: "1rem",
        }}>
          <CloseOutlinedIcon sx={{
            color: theme.palette.inverseOnSurface.main,
          }} />
        </M3IconButton>
      ) : null}>
        {message.message ? message.message : "Server error!"}
      </M3SnackbarAlert>
    </M3Snackbar>
  );
}
