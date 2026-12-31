import React from "react";

import { Floor as FloorData } from "../../../../redux/floorsSlice";

import Section from "..";
import RoomHeaders from "./RoomHeaders";
import RoomsTable from "./RoomsTable";

type FloorProps = {
  floor: FloorData
};

export default function Floor({ floor }: FloorProps): React.JSX.Element {
  return (
    <Section header={floor.name}>
      <RoomHeaders floor={floor} />
      <RoomsTable floor={floor} />
    </Section>
  );
}
