import React from "react";

import Stack from "@mui/material/Stack";
import Divider from "@mui/material/Divider";

import PersonalDataSection from "./PersonalDataSection";
import ChangePasswordSection from "./ChangePasswordSection";

export default function UserTab(): React.JSX.Element {
  return (
    <Stack spacing={4}>
      <PersonalDataSection />
      <Divider />
      <ChangePasswordSection />
    </Stack>
  );
}
