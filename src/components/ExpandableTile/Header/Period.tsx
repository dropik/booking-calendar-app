import React, { useContext } from "react";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";

import { Utils } from "../../../utils";
import { TileContext } from "../../Tile/context";

export default function Period(): React.JSX.Element {
  const { data } = useContext(TileContext);

  const periodStr = data ?
    `${(new Date(data.from)).toLocaleDateString("it")} - ${(new Date(Utils.getDateShift(data.from, data.nights))).toLocaleDateString("it")}` :
    undefined;

  return (
    <Typography variant="bodySmall">{periodStr ? periodStr : <Skeleton width="8rem" />}</Typography>
  );
}
