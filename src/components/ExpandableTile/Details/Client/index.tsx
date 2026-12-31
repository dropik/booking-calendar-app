import React from "react";
import Stack from "@mui/material/Stack";

import { Client as ClientData } from "../../../../api";

import FullName from "./FullName";
import BirthInfo from "./BirthInfo";
import ClientContext from "./context";

type ClientProps = {
  client: ClientData
};

export default function Client({ client }: ClientProps): React.JSX.Element {
  return (
    <ClientContext.Provider value={client}>
      <Stack>
        <FullName />
        <BirthInfo />
      </Stack>
    </ClientContext.Provider>
  );
}
