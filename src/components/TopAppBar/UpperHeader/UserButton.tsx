import React, { useState } from "react";

import { useNavigate } from "react-router";

import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";
import LogoutOutlinedIcon from "@mui/icons-material/LogoutOutlined";
import AccountCircleOutlinedIcon from "@mui/icons-material/AccountCircleOutlined";
import SettingsIcon from "@mui/icons-material/Settings";

import { api } from "../../../api";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { logout as dispatchLogout } from "../../../redux/authSlice";

import M3TextButton from "../../m3/M3TextButton";
import M3Menu from "../../m3/M3Menu";
import M3IconButton from "../../m3/M3IconButton";

export default function UserButton(): React.JSX.Element {
  const { isFetching } = api.endpoints.getCurrentUser.useQuery(null);
  const user = useAppSelector(state => state.user);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  function openMenu(event: React.MouseEvent<HTMLButtonElement>): void {
    setAnchorEl(event.currentTarget);
  }

  function closeMenu(): void {
    setAnchorEl(null);
  }

  function logout(): void {
    dispatch(dispatchLogout());
    closeMenu();
    window.location.href = "/login";
  }

  function openSettings(): void {
    navigate("/app/settings");
  }

  return (
    <>
      {!isFetching ? (
        <M3IconButton aria-label="Utente" onClick={openMenu}>
          <AccountCircleOutlinedIcon />
        </M3IconButton>
      ) : (
        <Typography variant="titleSmall">
          <Skeleton variant="text" width="2rem" />
        </Typography>
      )}
      <M3Menu
        anchorEl={anchorEl}
        open={open}
        onClose={closeMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        slotProps={{
          paper: { sx: {
            minWidth: "20rem",
            maxWidth: "20rem",
            minHeight: "10rem",
          } },
          list: { sx: {
            p: "1rem",
            boxSizing: "border-box",
            display: "flex",
            minWidth: "20rem",
            minHeight: "10rem",
            flexDirection: "column",
            justifyContent: "space-between"
          } }
        }}>
        <Stack spacing={0}>
          <Typography variant="displaySmall">{user?.visibleName ?? user?.username ?? ""}</Typography>
          <Typography variant="titleMedium">{user?.structure}</Typography>
        </Stack>
        <Stack
          direction="row"
          sx={{
            justifyContent: "space-between",
            width: "100%"
          }}>
          <M3IconButton aria-label="Impostazioni" onClick={openSettings}>
            <SettingsIcon />
          </M3IconButton>
          <M3TextButton onClick={logout} startIcon={<LogoutOutlinedIcon />}>Logout</M3TextButton>
        </Stack>
      </M3Menu>
    </>
  );
}
