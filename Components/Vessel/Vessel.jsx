import { useEffect, useRef, useState } from "react";
import { Mark } from "..";
import Style from "./Vessel.module.css";

/** A pot that puts itself together from shards. Decoration only, so it loads after the page. */
const Vessel = () => {
  const canvasRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isGone = false;
    let stop = () => {};
    const start = async () => {
      try {
        const { startVessel } = await import("./vesselScene");
        if (isGone) return;
        const stopScene = await startVessel(canvasRef.current, {
          still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          fontFamily: getComputedStyle(document.documentElement).getPropertyValue("--font-display"),
        });
        if (isGone) stopScene();
        else stop = stopScene;
      } catch (error) {
        console.warn("Could not draw the pot, showing the logo instead", error);
        if (!isGone) setFailed(true);
      }
    };
    start();
    return () => {
      isGone = true;
      stop();
    };
  }, []);

  return (
    <div className={Style.vessel} aria-hidden="true">
      {failed ? <Mark size={220} /> : <canvas ref={canvasRef} />}
    </div>
  );
};

export default Vessel;
