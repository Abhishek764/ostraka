import { ICON_PATHS } from "./iconPaths";

const Icon = ({ name, size = 20 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 256 256" fill="currentColor">
    <path d={ICON_PATHS[name]} />
  </svg>
);

export default Icon;
