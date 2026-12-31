import React, { useState } from "react";
import { useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";
import Collapse from "@mui/material/Collapse";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";
import ExpandMoreOutlined from "@mui/icons-material/ExpandMoreOutlined";
import ExpandLessOutlined from "@mui/icons-material/ExpandLessOutlined";

import { ClientWithBooking } from "../../../api";

import M3IconButton from "../../m3/M3IconButton";
import Details from "./Details";
import { Utils } from "../../../utils";

type ClientCardProps = {
  client?: ClientWithBooking
};

export default function ClientCard({ client }: ClientCardProps): React.JSX.Element {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <Stack sx={{
      borderRadius: "0.75rem",
      border: `1px solid ${theme.palette.outline.light}`,
      mr: "0.5rem",
      mb: "0.5rem",
      overflow: "hidden"
    }}>
      <Stack spacing={2} sx={{ position: "relative", p: "1rem", flexGrow: 1 }}>
        <Stack>
          <Typography variant="headlineMedium">{client ? `${Utils.evaluateEntitiesInString(client.name)} ${Utils.evaluateEntitiesInString(client.surname)}` : <Skeleton width="10rem" />}</Typography>
          <Typography variant="titleMedium">{client ? (new Date(client.dateOfBirth).toLocaleDateString("it")) : <Skeleton width="6rem" />}</Typography>
        </Stack>
        <Typography variant="bodySmall">
          {client ? Utils.evaluateEntitiesInString(`${client.placeOfBirth ? `${client.placeOfBirth}${client.provinceOfBirth ? ` (${client.provinceOfBirth})` : ""} - ` : ""}${client.stateOfBirth}`) : <Skeleton width="9rem" />}
        </Typography>
        {client ? (
          <M3IconButton
            aria-label={`Dettagli di ${Utils.evaluateEntitiesInString(`${client.name} ${client.surname}`)}`}
            aria-expanded={open}
            sx={{ position: "absolute", right: "1rem", bottom: "0.5rem" }}
            onClick={() => setOpen(!open)}
          >
            {open ? <ExpandLessOutlined /> : <ExpandMoreOutlined />}
          </M3IconButton>
        ) : null}
      </Stack>
      {client ? (
        <Collapse mountOnEnter unmountOnExit in={open} easing={theme.transitions.easing.emphasized}>
          <Details client={client} />
        </Collapse>
      ) : null}
    </Stack>
  );
}
