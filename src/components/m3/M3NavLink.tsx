import { styled } from "@mui/material/styles";
import { NavLink, NavLinkProps } from "react-router";

const M3NavLink = styled(NavLink)<NavLinkProps>(() => ({
  textDecoration: "none",
  // otherwise what is inside gets the colours of links: blue, and red while it is pressed
  color: "inherit",
}));

export default M3NavLink;
