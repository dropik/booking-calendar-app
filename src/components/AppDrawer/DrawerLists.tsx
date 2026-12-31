import React, { ReactNode } from "react";
import { useTheme } from "@mui/material/styles";
import Box from "@mui/material/Box";
import List from "@mui/material/List";
import Fade from "@mui/material/Fade";
import Divider from "@mui/material/Divider";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";

import { useAppDispatch } from "../../redux/hooks";
import { set as setScroll } from "../../redux/scrollSlice";

import M3NavLink from "../m3/M3NavLink";

type Props = {
  open: boolean,
  lists: {
    subheader?: string,
    items: {
      icon: ReactNode,
      text: string,
      link: string,
      end: boolean
    }[]
  }[]
};

export default function DrawerLists({ open, lists }: Props): React.JSX.Element {
  const theme = useTheme();
  const dispatch = useAppDispatch();

  function resetScroll(): void {
    dispatch(setScroll({ top: 0 }));
  }

  return (
    <>
      {lists.map((list, index) => (
        <React.Fragment key={list.subheader ? list.subheader : list.items.toString()}>
          {list.subheader ? <Divider /> : <></>}
          <List
            sx={{ paddingBottom: index < lists.length - 1 ? "1rem" : 0 }}
            subheader={
              <ListSubheader>{list.subheader ? list.subheader : ""}</ListSubheader>
            }
          >
            {list.items.map((item, itemIndex) => (
              <M3NavLink
                key={item.link}
                end={item.end}
                to={item.link}
                aria-label={item.text}
                style={{ textDecoration: "none" }}
                onClick={resetScroll}
              >
                {({ isActive }) => (
                  <ListItemButton selected={isActive} aria-label={item.text} sx={{
                    overflow: "hidden",
                    transition: theme.transitions.create(["height", "margin-bottom"], {
                      easing: theme.transitions.easing.emphasized,
                      duration: theme.transitions.duration.long2,
                    }),
                    ...(!open && {
                      height: "2rem",
                      mb: itemIndex < list.items.length - 1 ? "2rem" : undefined,
                    })
                  }}>
                    <ListItemIcon>{item.icon}</ListItemIcon>
                    <Fade in={open} easing={theme.transitions.easing.emphasized}>
                      <Box>
                        <ListItemText>{item.text}</ListItemText>
                      </Box>
                    </Fade>
                  </ListItemButton>
                )}
              </M3NavLink>
            ))}
          </List>
        </React.Fragment>
      ))}
    </>
  );
}
