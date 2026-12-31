import React from "react";
import Box from "@mui/material/Box";

import { useColumns } from "../../../../../../redux/hooks";
import { Utils } from "../../../../../../utils";
import { getDaysWidth } from "../../../../getDaysWidth";

export type FreeSpaceProps = {
  from: string,
  to: string,
  cropLeft: boolean,
  cropRight: boolean
};

export default function FreeSpace({ from, to, cropLeft, cropRight }: FreeSpaceProps): React.JSX.Element {
  const columns = useColumns();
  const nights = Utils.daysBetweenDates(from, to);
  const size = nights - 0.5 * Number(cropLeft) - 0.5 * Number(cropRight);

  return <Box sx={{ width: getDaysWidth(size, columns) }}></Box>;
}
