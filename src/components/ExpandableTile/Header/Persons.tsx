import React, { useContext } from "react";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";

import { TileContext } from "../../Tile/context";

export default function Persons(): React.JSX.Element {
  const { data } = useContext(TileContext);
  const personsStr = data ? `${data.persons} person${data.persons === 1 ? "a" : "e"}` : undefined;

  return (
    <Typography variant="titleMedium">{personsStr ? personsStr : <Skeleton width="5rem" />}</Typography>
  );
}
