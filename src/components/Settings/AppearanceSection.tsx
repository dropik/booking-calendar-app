import React, { useEffect, useState } from "react";

import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import CircularProgress from "@mui/material/CircularProgress";

import { api } from "../../api";
import { useAppDispatch, useAppSelector, useUnsavedChanges } from "../../redux/hooks";
import { show as showSnackbarMessage } from "../../redux/snackbarMessageSlice";
import { parseColor, previewColor } from "../../redux/userSlice";

import { DEFAULT_COLOR } from "../m3/theme";
import M3FilledButton from "../m3/M3FilledButton";
import M3TextButton from "../m3/M3TextButton";

export default function AppearanceSection(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const savedColor = useAppSelector(state => state.user.themeColor) ?? DEFAULT_COLOR;
  const isLoaded = useAppSelector(state => state.user.username !== "");
  // undefined until something is written, because the user can arrive after this page
  const [editedColor, setEditedColor] = useState<string>();
  const [updateTheme, updateThemeResult] = api.endpoints.updateTheme.useMutation();

  const text = editedColor ?? savedColor;
  const color = parseColor(text);
  const isChanged = color !== savedColor;

  useUnsavedChanges(updateThemeResult.isLoading || isChanged);

  useEffect(() => {
    dispatch(previewColor(isChanged ? color : undefined));
  }, [dispatch, color, isChanged]);

  useEffect(() => () => {
    dispatch(previewColor(undefined));
  }, [dispatch]);

  useEffect(() => {
    if (updateThemeResult.isSuccess) {
      dispatch(showSnackbarMessage({ type: "success", message: "Salvato correttamente!" }));
      updateThemeResult.reset();
    }
  }, [dispatch, updateThemeResult]);

  function save(): void {
    if (color) {
      updateTheme({ color: color === DEFAULT_COLOR ? null : color });
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="headlineLarge">Aspetto</Typography>
      <Typography variant="bodyLarge">
        Tutti i colori dell&apos;applicazione si ricavano da questo. Quelli delle prenotazioni non cambiano.
      </Typography>
      <Stack direction="row" spacing={2} sx={{
        alignItems: "flex-start"
      }}>
        <TextField
          id="themeColor"
          label="Colore"
          value={text}
          error={!color}
          helperText={color ? undefined : `Scrivi un colore come ${DEFAULT_COLOR}`}
          onChange={event => setEditedColor(event.target.value)}
          sx={{
            width: "20rem",
          }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <input
                    type="color"
                    aria-label="Scegli il colore"
                    value={(color ?? savedColor).toLowerCase()}
                    onChange={event => setEditedColor(event.target.value.toUpperCase())}
                    style={{
                      width: "2rem",
                      height: "2rem",
                      padding: 0,
                      border: "none",
                      background: "none",
                      cursor: "pointer",
                    }}
                  />
                </InputAdornment>
              ),
            },
          }}
        />
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", height: "3.5rem" }}>
          {updateThemeResult.isLoading
            ? <CircularProgress />
            : <M3FilledButton onClick={save} disabled={!isLoaded || !color || !isChanged}>Salva</M3FilledButton>}
          {color !== DEFAULT_COLOR && !updateThemeResult.isLoading
            ? <M3TextButton onClick={() => setEditedColor(DEFAULT_COLOR)}>Colore predefinito</M3TextButton>
            : null}
        </Stack>
      </Stack>
    </Stack>
  );
}
