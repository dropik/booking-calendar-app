import { styled } from "@mui/material/styles";
import MuiListItemText, { ListItemTextProps } from "@mui/material/ListItemText";

const ListItemText = styled(MuiListItemText)<ListItemTextProps>(() => ({
  marginTop: 0,
  marginBottom: 0
}));

export default ListItemText;
