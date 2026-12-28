import { useId } from "react";
import Style from "./Field.module.css";

const Field = ({ label, help = "", error = "", mono = false, ...input }) => {
  const id = useId();
  return (
    <div className={Style.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={mono ? Style.mono : undefined}
        aria-describedby={`${id}-help`}
        aria-invalid={error ? true : undefined}
        {...input}
      />
      <p id={`${id}-help`} className={error ? Style.error : Style.help} aria-live="polite">
        {error || help}
      </p>
    </div>
  );
};

export default Field;
