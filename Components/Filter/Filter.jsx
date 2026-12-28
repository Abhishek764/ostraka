import { Icon } from "..";
import Style from "./Filter.module.css";

const Filter = ({ label, value, onChange, autoFocus = false }) => (
  <label className={Style.filter}>
    <span className="visually-hidden">{label}</span>
    <Icon name="search" size={18} />
    <input
      type="search"
      placeholder={label}
      value={value}
      autoFocus={autoFocus}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);

export default Filter;
