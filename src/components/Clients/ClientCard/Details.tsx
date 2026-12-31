import React from "react";
import { Link } from "react-router";
import { useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { ClientWithBooking } from "../../../api";
import { setBookingsFormFrom, setBookingsFormName, setBookingsFormTo } from "../../../redux/bookingsFormSlice";
import { useAppDispatch } from "../../../redux/hooks";

import M3TextButton from "../../m3/M3TextButton";
import { Utils } from "../../../utils";

type DetailsProps = {
  client: ClientWithBooking
};

export default function Details({ client }: DetailsProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const theme = useTheme();

  const periodStr = `${(new Date(client.bookingFrom)).toLocaleDateString("it")} - ${(new Date(client.bookingTo)).toLocaleDateString("it")}`;

  return (
    <Stack spacing={2} sx={{
      p: "1rem",
      borderTop: `1px solid ${theme.palette.outline.light}`
    }}>
      <Typography variant="titleLarge">Prenotazione</Typography>
      <Stack sx={{ pl: "1rem" }}>
        <Typography variant="titleMedium">{Utils.evaluateEntitiesInString(client.bookingName)}</Typography>
        <Typography variant="bodySmall">{periodStr}</Typography>
      </Stack>
      <Stack sx={{
        alignItems: "flex-end"
      }}>
        <Link to={`/app/bookings/${client.bookingFrom}/${client.bookingId}`} style={{ textDecoration: "none" }}>
          <M3TextButton onClick={() => {
            dispatch(setBookingsFormFrom(client.bookingFrom));
            dispatch(setBookingsFormTo(client.bookingTo));
            dispatch(setBookingsFormName(client.bookingName));
          }}>
            Mostra prenotazione
          </M3TextButton>
        </Link>
      </Stack>
    </Stack>
  );
}
