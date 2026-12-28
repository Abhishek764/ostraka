import { Icon } from "..";
import { useChatApp } from "../../Context/ChatAppContext";
import Style from "./Error.module.css";

const Error = () => {
  const { error, clearError } = useChatApp();
  return (
    <div role="alert">
      {error && (
        <div className={Style.notice}>
          <p>{error}</p>
          <button type="button" className="icon-btn" onClick={clearError} aria-label="Dismiss">
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
};

export default Error;
