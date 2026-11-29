import { useEffect } from "react";

// Keyboard users cannot scroll an overflowing container unless it can take
// focus. This hook makes the known table wrappers focusable ONLY while they
// actually overflow, and labels them as regions. It only touches elements it
// marked itself (data-scroll-region), and it does not read or change anything
// React renders.

const SELECTOR = [
  ".bus-table-scroll",
  ".al-table-scroll",
  ".mt-table-scroll",
  ".rpt-table-scroll",
  ".fu-table-scroll",
  ".sc-table-wrap",
  ".accounts .table-wrap",
].join(", ");

const MARK = "data-scroll-region";

function regionLabel(element) {
  const caption = element.querySelector("caption")?.textContent?.trim();
  return caption ? `${caption} (scrollable)` : "Scrollable table";
}

function overflows(element) {
  return (
    element.scrollWidth > element.clientWidth + 1 ||
    element.scrollHeight > element.clientHeight + 1
  );
}

function clear(element) {
  element.removeAttribute(MARK);
  element.removeAttribute("tabindex");
  element.removeAttribute("role");
  element.removeAttribute("aria-label");
}

function sync(element) {
  const marked = element.hasAttribute(MARK);
  if (overflows(element)) {
    if (!marked) {
      element.setAttribute(MARK, "");
      element.setAttribute("tabindex", "0");
      element.setAttribute("role", "region");
    }
    element.setAttribute("aria-label", regionLabel(element));
  } else if (marked) {
    clear(element);
  }
}

export default function useScrollableRegions() {
  useEffect(() => {
    let elements = [];
    let frame = 0;

    // Size changes only re-check the known elements (no re-scan, no loop).
    const resizeObserver =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => elements.forEach(sync))
        : null;

    function scan() {
      frame = 0;
      resizeObserver?.disconnect();
      elements = Array.from(document.querySelectorAll(SELECTOR));
      for (const element of elements) {
        sync(element);
        resizeObserver?.observe(element);
        if (element.firstElementChild) {
          resizeObserver?.observe(element.firstElementChild);
        }
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(scan);
    }

    const mutationObserver = new MutationObserver(schedule);
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    scan();

    return () => {
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      if (frame) cancelAnimationFrame(frame);
      elements.forEach((element) => {
        if (element.hasAttribute(MARK)) clear(element);
      });
    };
  }, []);
}
