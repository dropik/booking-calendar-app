import React, { useEffect, useState } from "react";
import { useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";

import { useAppSelector } from "../redux/hooks";
import { getLiveVersion, runningVersion } from "../version";

import M3ConfirmExitDialog from "./m3/M3ConfirmExitDialog";
import M3Snackbar from "./m3/M3Snackbar";
import M3SnackbarAlert from "./m3/M3SnackbarAlert";
import M3TextButton from "./m3/M3TextButton";

const CHECK_EVERY = 60 * 1000;
const POSTPONE_FOR = 60 * 60 * 1000;

type Check = {
  liveVersion: string,
  time: number,
};

/** Tells who has the page open that another version was published, or that an older one was put back. */
export default function NewVersionMessage(): React.JSX.Element {
  const theme = useTheme();
  const lastCheck = useLastCheck();
  const [postponed, setPostponed] = useState<Check>();
  const [isConfirming, setIsConfirming] = useState(false);
  const hasUnsavedChanges = useAppSelector((state) => (
    state.edits.unsaved.length > 0 ||
    Object.keys(state.tiles.roomChanges).length > 0 ||
    Object.keys(state.tiles.colorChanges).length > 0
  ));

  const isOutdated = lastCheck !== undefined && lastCheck.liveVersion !== runningVersion;
  const isPostponed = isOutdated &&
    lastCheck.liveVersion === postponed?.liveVersion && lastCheck.time < postponed.time + POSTPONE_FOR;

  function reload(): void {
    window.location.reload();
  }

  function update(): void {
    if (hasUnsavedChanges) {
      setIsConfirming(true);
    } else {
      reload();
    }
  }

  function postpone(): void {
    if (lastCheck) {
      setPostponed({ liveVersion: lastCheck.liveVersion, time: Date.now() });
    }
  }

  const buttonStyle = {
    color: theme.palette.inversePrimary.main,
    "&::before": {
      backgroundColor: theme.palette.inversePrimary.main,
    },
  };

  return (
    <>
      <M3Snackbar
        open={isOutdated && !isPostponed && !isConfirming}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <M3SnackbarAlert action={
          <Stack direction="row" sx={{ ml: "1rem" }}>
            <M3TextButton onClick={postpone} sx={buttonStyle}>Più tardi</M3TextButton>
            <M3TextButton onClick={update} sx={buttonStyle}>Aggiorna</M3TextButton>
          </Stack>
        }>
          È disponibile una nuova versione dell&apos;app.
        </M3SnackbarAlert>
      </M3Snackbar>
      {isOutdated ? (
        <M3ConfirmExitDialog
          title="Aggiornare?"
          open={isConfirming}
          // also over a dialog that is already open
          sx={{ zIndex: theme.zIndex.modal + 1 }}
          onCancel={() => setIsConfirming(false)}
          onConfirm={reload}
        />
      ) : null}
    </>
  );
}

/** Asks for the live version every minute while the page is visible, and at once when somebody comes back to it. */
function useLastCheck(): Check | undefined {
  const [lastCheck, setLastCheck] = useState<Check>();

  useEffect(() => {
    if (!runningVersion) {
      return;
    }

    let lastRequest = 0;

    async function check(): Promise<void> {
      if (document.visibilityState !== "visible") {
        return;
      }
      const request = ++lastRequest;
      const liveVersion = await getLiveVersion();
      // a slow answer must not replace a newer one
      if (liveVersion && request === lastRequest) {
        setLastCheck({ liveVersion, time: Date.now() });
      }
    }

    const interval = setInterval(check, CHECK_EVERY);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);

    return () => {
      lastRequest++;
      clearInterval(interval);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return lastCheck;
}
