import React, { useContext } from "react";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";

import { Utils } from "../../../utils";
import { TileContext } from "../../Tile/context";

export default function RoomType(): React.JSX.Element {
  const { data } = useContext(TileContext);
  const formattedRoomType = data ? `${data.roomType[0].toLocaleUpperCase()}${data.roomType.slice(1)}` : undefined;

  return (
    <Typography variant="bodySmall">{formattedRoomType ? Utils.evaluateEntitiesInString(formattedRoomType) : <Skeleton width="8rem" />}</Typography>
  );
}
