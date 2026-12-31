import React, { forwardRef } from "react";
import Alert, { AlertProps } from "@mui/material/Alert";

const M3Alert = forwardRef<HTMLDivElement, AlertProps>(function M3Alert({ elevation, ...props }, ref): React.JSX.Element {
  return (
    <Alert {...props} ref={ref} elevation={elevation ? elevation : 3} />
  );
});

export default M3Alert;
