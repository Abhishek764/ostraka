import { useEffect, useState } from "react";
import { Icon } from "..";

const RESET_MS = 2000;
const LABELS = { idle: "Copy address", copied: "Address copied", failed: "Could not copy" };

const CopyButton = ({ value }) => {
  const [state, setState] = useState("idle");

  useEffect(() => {
    if (state === "idle") return undefined;
    const timer = setTimeout(() => setState("idle"), RESET_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch (error) {
      console.error(error);
      setState("failed");
    }
  };

  return (
    <button type="button" className="icon-btn" onClick={copy} aria-label={LABELS[state]} title={LABELS[state]}>
      <Icon name={{ idle: "copy", copied: "check", failed: "close" }[state]} />
    </button>
  );
};

export default CopyButton;
