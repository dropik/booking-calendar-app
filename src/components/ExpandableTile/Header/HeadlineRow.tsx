import React, { useContext } from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";

import { TileContext } from "../../Tile/context";
import ExpandableTileContext from "../context";

import MoreButton from "./MoreButton";
import { Utils } from "../../../utils";

export default function HeadlineRow(): React.JSX.Element {
  const { data } = useContext(TileContext);
  const { variant } = useContext(ExpandableTileContext);

  return (
    <Stack direction="row" sx={{
      justifyContent: "space-between"
    }}>
      <Typography variant="headlineMedium">{data ? Utils.evaluateEntitiesInString(data.name) : <Skeleton width="10rem" />}</Typography>
      {variant === "popup" ? <MoreButton /> : null}
    </Stack>
  );
}
