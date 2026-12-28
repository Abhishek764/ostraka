import { useId, useRef, useState } from "react";
import { Avatar, Icon } from "..";
import { DESIGNS, NO_AVATAR, designToBytes, pictureToBytes } from "../../Utils/avatar";
import { DesignMark } from "../Avatar/Avatar";
import Style from "./Profile.module.css";

const AvatarPicker = ({ name, address, value, disabled, onChange }) => {
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const group = useId();

  const pick = (bytes) => {
    setError("");
    onChange(bytes);
  };

  const pickFile = async ({ target }) => {
    const [file] = target.files;
    // Cleared so that choosing the same file again still counts as a change.
    target.value = "";
    if (!file) return;
    try {
      pick(await pictureToBytes(file));
    } catch (failure) {
      setError(failure.message);
    }
  };

  const options = [
    { label: "First letter of your name", bytes: NO_AVATAR, mark: [...name.trim()][0]?.toLocaleUpperCase() ?? "?" },
    ...DESIGNS.map((design, index) => ({
      label: design.label,
      bytes: designToBytes(index),
      mark: <DesignMark design={design} />,
    })),
  ];

  return (
    <fieldset className={Style.picker} disabled={disabled}>
      <legend>Avatar</legend>
      <Avatar name={name.trim() || "?"} address={address} bytes={value} large />
      <div className={Style.options}>
        {options.map(({ label, bytes, mark }) => (
          <label key={bytes} className={Style.option} title={label}>
            <input type="radio" name={group} checked={value === bytes} onChange={() => pick(bytes)} />
            <span className="visually-hidden">{label}</span>
            <span className={Style.mark} aria-hidden="true">{mark}</span>
          </label>
        ))}
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden aria-label="Picture file" onChange={pickFile} />
      <button type="button" className="btn" onClick={() => fileRef.current.click()}>
        <Icon name="picture" size={18} />
        Use a picture
      </button>
      <p className={error ? Style.error : Style.help} aria-live="polite">
        {error || "A design costs very little gas. A picture is shrunk to 96 pixels first and costs far more."}
      </p>
    </fieldset>
  );
};

export default AvatarPicker;
