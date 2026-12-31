import React, { useMemo } from "react";
import Box from "@mui/material/Box";

import { Utils } from "../../../../utils";
import { useAppSelector } from "../../../../redux/hooks";
import { TileData } from "../../../../redux/tilesSlice";

import Row from "./Row";
import TableWrapper from "../TableWrapper";

export default function NotAssignedTable(): React.JSX.Element {
  const leftmostDate = useAppSelector(state => state.table.leftmostDate);
  const columns = useAppSelector(state => state.table.columns);
  const unassignedMap = useAppSelector(state => state.tiles.unassignedMap);
  const allTiles = useAppSelector(state => state.tiles.data);

  const rows = useMemo(() => {
    const tiles: TileData[] = [];
    const dateObj = new Date(leftmostDate);
    const visitedTiles: string[] = [];
    // The map has a tile that lost its room after all the others of the same day. This order never changes, so the tile returns to its row.
    const tileIds = Object.keys(allTiles);
    for (let i = 0; i < columns; i++) {
      const date = Utils.dateToString(dateObj);
      const unassignedTiles = unassignedMap[date];

      if (unassignedTiles) {
        tileIds.forEach((tileId) => {
          if (unassignedTiles[tileId] && !visitedTiles.includes(tileId)) {
            tiles.push(allTiles[tileId]);
            visitedTiles.push(tileId);
          }
        });
      }
      dateObj.setDate(dateObj.getDate() + 1);
    }

    return tiles.map((tile, index) => (
      <Row key={tile.id} tile={tile} isFirst={index === 0} isLast={index === tiles.length - 1} />
    ));
  }, [allTiles, columns, leftmostDate, unassignedMap]);

  return (
    <TableWrapper>
      {rows.length > 0 ? rows : (
        // Keeps the width without bookings too. A narrower table loses its scroll position, and all the others follow it.
        <Box sx={{ position: "absolute", width: `calc((8rem + 1px) * ${columns})`, height: "1px" }} />
      )}
    </TableWrapper>
  );
}
