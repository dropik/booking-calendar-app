import React, { useEffect, useState } from "react";

import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import CircularProgress from "@mui/material/CircularProgress";

import { api } from "../../api";
import { useAppDispatch, useAppSelector, useUnsavedChanges } from "../../redux/hooks";
import { show as showSnackbarMessage } from "../../redux/snackbarMessageSlice";

import M3FilledButton from "../m3/M3FilledButton";

export default function PersonalDataSection(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const originalVisibleName = useAppSelector(state => state.user.visibleName);
  const isLoaded = useAppSelector(state => state.user.username !== "");
  // undefined until something is written, because the user can arrive after this page
  const [editedVisibleName, setEditedVisibleName] = useState<string>();
  const visibleName = editedVisibleName ?? originalVisibleName ?? "";
  const [updateVisibleName, updateVisibleNameResult] = api.endpoints.updateVisibleName.useMutation();

  useUnsavedChanges(updateVisibleNameResult.isLoading || visibleName !== (originalVisibleName ?? ""));

  function updateField(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void {
    setEditedVisibleName(event.target?.value ?? "");
  }

  function save(): void {
    updateVisibleName({ visibleName: visibleName === "" ? null : visibleName });
  }

  useEffect(() => {
    if (updateVisibleNameResult.isSuccess) {
      dispatch(showSnackbarMessage({ type: "success", message: "Salvato correttamente!" }));
      updateVisibleNameResult.reset();
    }
  }, [dispatch, updateVisibleNameResult]);

  return (
    <Stack spacing={2}>
      <Typography variant="headlineLarge">Dati personali</Typography>
      <Stack direction="row" spacing={2} sx={{
        alignItems: "center"
      }}>
        <TextField
          id="visibleName"
          label="Nome visualizzato"
          autoComplete="visible-name"
          value={visibleName}
          onChange={updateField}
          sx={{
            minWidth: "20rem",
          }}
        />
        {updateVisibleNameResult.isLoading
          ? <CircularProgress />
          : <M3FilledButton onClick={save} disabled={!isLoaded}>Salva</M3FilledButton>}
      </Stack>
    </Stack>
  );
}
