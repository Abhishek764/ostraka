import Style from "./Loader.module.css";

const ROWS = [1, 2, 3, 4];

const Loader = ({ label }) => (
  <div className={Style.loader} role="status">
    <p>{label}</p>
    <div aria-hidden="true">
      {ROWS.map((row) => (
        <span key={row} className={Style.row} />
      ))}
    </div>
  </div>
);

export default Loader;
