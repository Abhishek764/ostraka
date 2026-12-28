import Style from "./Mark.module.css";

const SHARD = "M12 11 Q27 4 43 7 L58 20 L53 42 L33 47 L18 58 L19 45 L7 34 Z";
const LETTER = "M40 14 L24 13.5 L17 26 L25 38.5 L41 36 L48 23 L41.5 17.5";

/**
 * The Ostraka mark: a pottery shard shaped like a speech bubble, with an O cut into it.
 * It plays once when mounted, so change its `key` to play it again.
 * public/icon.svg holds the same drawing for the browser tab.
 */
const Mark = ({ size = 32 }) => (
  <svg className={Style.mark} aria-hidden="true" width={size} height={size} viewBox="0 0 64 64">
    <g className={Style.shard}>
      <path className={Style.edge} d={SHARD} transform="translate(0 2.5)" />
      <path className={Style.face} d={SHARD} />
      <path className={Style.letter} d={LETTER} pathLength="1" />
    </g>
  </svg>
);

export default Mark;
