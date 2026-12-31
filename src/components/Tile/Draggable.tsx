import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useStore } from "react-redux";
import { useTheme } from "@mui/material/styles";
import Box from "@mui/material/Box";

import { useAppDispatch } from "../../redux/hooks";
import { grab, drop, TileData } from "../../redux/tilesSlice";
import { RootState } from "../../redux/store";
import { TileContext } from "./context";
import { useTouchDrag } from "./useTouchDrag";

type DraggableProps = {
  children: React.ReactNode
};

export default function Draggable({ children }: DraggableProps): React.JSX.Element {
  const data = useContext(TileContext).data;

  if (!data) {
    return <>{children}</>;
  }

  return <DraggableWrappee data={data}>{children}</DraggableWrappee>;
}

type DraggableWrappeeProps = {
  children: React.ReactNode,
  data: TileData
};

function DraggableWrappee({ children, data }: DraggableWrappeeProps): React.JSX.Element {
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const [startedGrabbing, setStartedGrabbing] = useState(false);
  const [isGrabbing, setIsGrabbing] = useState(false);
  const [width, setWidth] = useState(0);
  const [isGoingBack, setIsGoingBack] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // read when it is needed: a tile that is drawn again because of the scrolling would drop itself
  const store = useStore<RootState>();
  const { cropLeft, cropRight } = useContext(TileContext);

  // where the tile was picked up, and how far it is from there
  const origin = useRef({ x: 0, y: 0 });
  const distance = useRef({ x: 0, y: 0 });

  const moveTo = useCallback((x: number, y: number) => {
    distance.current = { x, y };
    if (ref.current) {
      ref.current.style.translate = `${origin.current.x + x}px ${origin.current.y + y}px`;
    }
  }, []);

  const move = useCallback((event: MouseEvent) => {
    event.preventDefault();
    moveTo(distance.current.x + event.movementX, distance.current.y + event.movementY);
  }, [moveTo]);

  const endGrab = useCallback((event: MouseEvent) => {
    if (event.button === 0) {
      event.preventDefault();
      if (ref.current) {
        ref.current.style.translate = `-${store.getState().table.scrollLeft}px ${-window.scrollY}px`;
      }
      dispatch(drop({ tileId: data.id }));
      setIsGrabbing(false);
      setStartedGrabbing(false);
      setIsGoingBack(true);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", endGrab);
    }
  }, [dispatch, data.id, move, store]);

  const pickUp = useCallback(() => {
    if (ref.current) {
      dispatch(grab({ tileId: data.id, mouseY: 0 }));
      setWidth(ref.current.getBoundingClientRect().width);
      origin.current = { x: -store.getState().table.scrollLeft, y: -window.scrollY };
      moveTo(0, 0);
      setIsGrabbing(true);
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", endGrab);
    }
  }, [dispatch, data.id, endGrab, move, moveTo, store]);

  useTouchDrag(ref, { onStart: pickUp, onMove: moveTo });

  useEffect(() => {
    return () => {
      dispatch(drop({ tileId: data.id }));
    };
  }, [dispatch, data.id]);

  function startGrab(event: React.MouseEvent<HTMLDivElement>): void {
    if (event.button === 0) {
      setStartedGrabbing(true);
    }
  }

  function checkFirstMove(): void {
    if (startedGrabbing) {
      pickUp();
    }
  }

  function release(event: React.MouseEvent<HTMLDivElement>): void {
    if (event.button === 0) {
      setStartedGrabbing(false);
    }
  }

  function onTransitionEnd(): void {
    if (!isGrabbing) {
      setIsGoingBack(false);
    }
  }

  return (
    <Box ref={ref} onMouseDown={startGrab} onMouseMove={checkFirstMove} onMouseUp={release} onTransitionEnd={onTransitionEnd} sx={{
      borderRadius: "0.75rem",
      position: "relative",
      // otherwise dragging the tile selects its text, and the text of the page on the way
      userSelect: "none",
      // no preview of Safari while a finger holds the tile
      WebkitTouchCallout: "none",
      translate: "0px 0px !important",
      transition: theme.transitions.create(["box-shadow"], {
        duration: theme.transitions.duration.short
      }),
      ...(cropLeft && {
        borderTopLeftRadius: 0,
        borderBottomLeftRadius: 0,
      }),
      ...(cropRight && {
        borderTopRightRadius: 0,
        borderBottomRightRadius: 0,
      }),
      ...((isGrabbing || isGoingBack) && {
        position: "fixed",
        translate: undefined,
        zIndex: theme.zIndex.modal,
        width: width,
        pointerEvents: "none",
        boxShadow: theme.shadows[3]
      }),
      ...(isGoingBack && {
        transition: theme.transitions.create(["box-shadow", "translate"], {
          duration: theme.transitions.duration.short
        })
      })
    }}>
      { children }
      <Box sx={{
        position: "absolute",
        inset: 0,
        borderRadius: "inherit",
        pointerEvents: "none",
        backgroundColor: theme.palette.primary.light,
        opacity: 0,
        transition: theme.transitions.create(["opacity"], {
          duration: theme.transitions.duration.short
        }),
        ...((isGrabbing || isGoingBack) && {
          opacity: theme.opacities.surface3
        })
      }} />
    </Box>
  );
}
