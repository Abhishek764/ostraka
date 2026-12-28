import { useEffect, useId, useRef } from "react";
import { Icon } from "..";
import Style from "./Model.module.css";

const Model = ({ title, onClose, children }) => {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  const closeOnBackdrop = (event) => {
    if (event.target === dialogRef.current) dialogRef.current.close();
  };

  return (
    <dialog
      ref={dialogRef}
      className={Style.model}
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={closeOnBackdrop}
    >
      <div className={Style.body}>
        <header className={Style.head}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={() => dialogRef.current.close()} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
};

export default Model;
