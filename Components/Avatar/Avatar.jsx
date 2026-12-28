import { useOstraka } from "../../Context/OstrakaContext";
import { readAvatar } from "../../Utils/avatar";
import Style from "./Avatar.module.css";

const TINTS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** The tint comes from the address, so two people with one name still look different. */
const tintFor = (address) => TINTS[parseInt(address.slice(2, 10), 16) % TINTS.length];

export const DesignMark = ({ design }) => (
  <svg className={Style.design} viewBox="0 0 256 256" aria-hidden="true">
    <path d={design.path} />
  </svg>
);

const Face = ({ bytes, name }) => {
  const { src, design } = readAvatar(bytes);
  if (src) return <img src={src} alt="" />;
  if (design) return <DesignMark design={design} />;
  return [...name][0]?.toLocaleUpperCase() ?? "?";
};

/** Shows the avatar stored for an address, or the one passed as `bytes` for a preview. */
const Avatar = ({ name, address, bytes, large = false }) => {
  const { profiles } = useOstraka();
  return (
    <span
      className={`${Style.avatar} ${Style[tintFor(address)]} ${large ? Style.large : ""}`}
      aria-hidden="true"
    >
      <Face bytes={bytes ?? profiles[address]?.avatar} name={name} />
    </span>
  );
};

export default Avatar;
