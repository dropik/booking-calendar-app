import { RefObject, useEffect } from "react";

/** How long a finger must stay on the element to pick it up. Shorter than what a browser needs to open its own menu. */
const HOLD_FOR = 400;
/** A finger is never perfectly still. Moving further before the element is picked up is a swipe that scrolls the page. */
const TOLERANCE = 10;
/** So close to the end of the visible part, the page scrolls by itself. */
const EDGE = 80;
/** In pixels per millisecond, at the very end of the visible part. */
const MAX_SPEED = 0.8;

type Finger = {
  id: number,
  start: { x: number, y: number },
  now: { x: number, y: number },
  isHolding: boolean,
  hasMoved: boolean,
};

type Handlers = {
  /** The element was picked up. From now on the window waits for a `mouseup`. */
  onStart: () => void,
  /** Distance from where it was picked up. */
  onMove: (x: number, y: number) => void,
};

/**
 * Lets a finger drag an element, after holding it for a moment: a swipe still scrolls the page, and a tap is still a click.
 *
 * A browser sends the events of a finger to the element where it started, wherever it is now. So when the finger leaves the screen,
 * what is under it gets a `mouseup`, the same as from a mouse. Without a move there is a `contextmenu` instead, because holding is
 * also how a touch screen opens a menu.
 */
export function useTouchDrag(ref: RefObject<HTMLElement | null>, { onStart, onMove }: Handlers): void {
  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    let finger: Finger | undefined;
    let timer: number | undefined;
    let frame: number | undefined;

    function forget(): void {
      window.clearTimeout(timer);
      if (frame !== undefined) {
        window.cancelAnimationFrame(frame);
      }
      finger = undefined;
      frame = undefined;
    }

    function start(event: TouchEvent): void {
      if (finger?.isHolding) {
        return;
      }
      forget();
      // two fingers zoom the page
      if (event.touches.length > 1) {
        return;
      }
      const { identifier, clientX: x, clientY: y } = event.changedTouches[0];
      const started: Finger = { id: identifier, start: { x, y }, now: { x, y }, isHolding: false, hasMoved: false };
      finger = started;
      timer = window.setTimeout(() => {
        started.isHolding = true;
        onStart();
      }, HOLD_FOR);
    }

    function move(event: TouchEvent): void {
      const touch = findTouch(event, finger);
      if (!finger || !touch) {
        return;
      }
      finger.now = { x: touch.clientX, y: touch.clientY };
      const x = finger.now.x - finger.start.x;
      const y = finger.now.y - finger.start.y;
      const isFar = Math.hypot(x, y) > TOLERANCE;

      if (!finger.isHolding) {
        if (isFar) {
          forget();
        }
        return;
      }

      // Otherwise the browser scrolls the page, and stops telling about the finger.
      event.preventDefault();
      finger.hasMoved ||= isFar;
      onMove(x, y);
      if (finger.hasMoved && frame === undefined) {
        frame = window.requestAnimationFrame(time => scroll(time, time));
      }
    }

    function scroll(time: number, previousTime: number): void {
      if (finger) {
        window.scrollBy(0, getSpeed(finger.now.y) * (time - previousTime));
        frame = window.requestAnimationFrame(nextTime => scroll(nextTime, time));
      }
    }

    function end(event: TouchEvent): void {
      if (!finger || !findTouch(event, finger)) {
        return;
      }
      const { isHolding, hasMoved, now } = finger;
      forget();
      if (!isHolding) {
        return;
      }

      // no click
      event.preventDefault();
      const position = { bubbles: true, cancelable: true, button: 0, clientX: now.x, clientY: now.y };
      const target = hasMoved ? document.elementFromPoint(now.x, now.y) : null;
      (target ?? window).dispatchEvent(new MouseEvent("mouseup", position));
      if (!hasMoved) {
        element?.dispatchEvent(new MouseEvent("contextmenu", position));
      }
    }

    function cancel(event: TouchEvent): void {
      if (!finger || !findTouch(event, finger)) {
        return;
      }
      const { isHolding } = finger;
      forget();
      if (isHolding) {
        window.dispatchEvent(new MouseEvent("mouseup", { button: 0 }));
      }
    }

    /** Some browsers open the menu while the finger is still on the screen, and then stop telling about the finger. */
    function ignoreMenu(event: Event): void {
      if (finger) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    // Not with the properties of React, which can not prevent the scrolling. Safari also needs the listener before the finger comes.
    element.addEventListener("touchstart", start, { passive: true });
    element.addEventListener("touchmove", move, { passive: false });
    element.addEventListener("touchend", end, { passive: false });
    element.addEventListener("touchcancel", cancel);
    element.addEventListener("contextmenu", ignoreMenu);
    return () => {
      forget();
      element.removeEventListener("touchstart", start);
      element.removeEventListener("touchmove", move);
      element.removeEventListener("touchend", end);
      element.removeEventListener("touchcancel", cancel);
      element.removeEventListener("contextmenu", ignoreMenu);
    };
  }, [ref, onStart, onMove]);
}

function findTouch(event: TouchEvent, finger: Finger | undefined): Touch | undefined {
  return Array.from(event.changedTouches).find(({ identifier }) => identifier === finger?.id);
}

/** Speed of the scrolling for a finger at this height: negative to the top, 0 away from both ends. */
function getSpeed(y: number): number {
  const top = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
  const intoTop = top + EDGE - y;
  const intoBottom = y - (window.innerHeight - EDGE);
  if (intoTop > 0) {
    return -MAX_SPEED * Math.min(intoTop / EDGE, 1);
  }
  if (intoBottom > 0) {
    return MAX_SPEED * Math.min(intoBottom / EDGE, 1);
  }
  return 0;
}
