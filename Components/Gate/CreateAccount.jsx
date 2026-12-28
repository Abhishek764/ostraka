import { useState } from "react";
import { Field } from "..";
import { useChatApp } from "../../Context/ChatAppContext";
import { shortAddress } from "../../Utils/format";
import Style from "./Gate.module.css";

const CreateAccount = () => {
  const { account, createAccount } = useChatApp();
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
        value={name}
        help={`For wallet ${shortAddress(account)}`}
        error={error}
        disabled={busy}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy}>
        {busy ? "Waiting for a block…" : "Create account"}
      </button>
    </form>
  );
};

export default CreateAccount;
