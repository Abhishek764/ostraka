import { Icon } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import Style from "./Error.module.css";

const Error = () => {
  const { error, clearError } = useOstraka();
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
