import { useState } from "react";
import { Field, Model } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import { isAddress } from "../../Utils/apiFeature";
import { MAX_NAME_LENGTH } from "../../Utils/limits";

const NO_ERRORS = { address: "", name: "" };

const validate = ({ address, name }) => ({
  address: isAddress(address) ? "" : "That is not an Ethereum address. It starts with 0x and has 42 characters.",
  name: name ? "" : "Enter the name you want to see in your list.",
});

const AddFriend = ({ initial = { address: "", name: "" }, onClose }) => {
  const { addFriend } = useOstraka();
  const [address, setAddress] = useState(initial.address);
  const [name, setName] = useState(initial.name);
  const [errors, setErrors] = useState(NO_ERRORS);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const friend = { address: address.trim(), name: name.trim() };
    const found = validate(friend);
    setErrors(found);
    if (found.address || found.name) return;

    setBusy(true);
    try {
      await addFriend(friend);
      onClose();
    } catch (error) {
      setErrors({ ...NO_ERRORS, address: error.message });
      setBusy(false);
    }
  };

  return (
    <Model title="Add a friend" onClose={onClose}>
      <form onSubmit={submit} noValidate style={{ display: "contents" }}>
        <Field
          label="Wallet address"
          mono
          placeholder="0x…"
          autoComplete="off"
          spellCheck={false}
          value={address}
          error={errors.address}
          disabled={busy}
          onChange={(event) => setAddress(event.target.value)}
        />
        <Field
          label="Name in your list"
          autoComplete="off"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          help="Stored on the chain, so anyone can look it up."
          error={errors.name}
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy}>
          {busy ? "Waiting for a block…" : "Add friend"}
        </button>
      </form>
    </Model>
  );
};

export default AddFriend;
