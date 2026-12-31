import { useState } from "react";
import { Field } from "..";
import { FaucetUrl } from "../../Context/constants";
import { useOstraka } from "../../Context/OstrakaContext";
import { shortAddress } from "../../Utils/format";
import { MAX_NAME_LENGTH } from "../../Utils/limits";
import Style from "./Gate.module.css";

const CreateAccount = () => {
  const { account, createAccount } = useOstraka();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim()) return setError("Enter a name first.");

    setError("");
    setBusy(true);
    try {
      await createAccount(name.trim());
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  };

  return (
    <form className={Style.form} onSubmit={submit} noValidate>
      <Field
        label="Your name"
        autoComplete="nickname"
        maxLength={MAX_NAME_LENGTH}
        value={name}
        help={`For wallet ${shortAddress(account)}`}
        error={error}
        disabled={busy}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy}>
        {busy ? "Waiting for a block…" : "Create account"}
      </button>
      {FaucetUrl && (
        <p className={Style.faucet}>
          Creating an account costs a little test ETH.{" "}
          <a href={FaucetUrl} target="_blank" rel="noreferrer">
            Get some for free
          </a>
        </p>
      )}
    </form>
  );
};

export default CreateAccount;
