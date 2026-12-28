import Style from "./Avatar.module.css";

const TINTS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** The tint comes from the address, so two people with one name still look different. */
const tintFor = (address) => TINTS[parseInt(address.slice(2, 10), 16) % TINTS.length];

const Avatar = ({ name, address }) => (
  <span className={`${Style.avatar} ${Style[tintFor(address)]}`} aria-hidden="true">
    {[...name][0].toLocaleUpperCase()}
  </span>
);

export default Avatar;
