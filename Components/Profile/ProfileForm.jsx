import { useState } from "react";
import { Field } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import AvatarPicker from "./AvatarPicker";
import Style from "./Profile.module.css";

const MAX_NAME_LENGTH = 40;
// At most three bytes each, which fits the 480 bytes the contract allows.
const MAX_BIO_LENGTH = 160;

const ProfileForm = ({ onDone }) => {
  const { account, userName, profiles, saveProfile } = useOstraka();
  const stored = profiles[account];
  const [name, setName] = useState(userName);
  const [bio, setBio] = useState(stored.bio);
  const [avatar, setAvatar] = useState(stored.avatar);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const next = { name: name.trim(), bio: bio.trim(), avatar };
    if (!next.name) return setErrors({ name: "Enter a name first." });
    if (next.name === userName && next.bio === stored.bio && next.avatar === stored.avatar) return onDone();

    setErrors({});
    setBusy(true);
    try {
      await saveProfile(next);
      onDone();
    } catch (failure) {
      setErrors({ save: failure.message });
      setBusy(false);
    }
  };

  return (
    <form className={Style.form} onSubmit={submit} noValidate>
      <AvatarPicker name={name} address={account} value={avatar} disabled={busy} onChange={setAvatar} />
      <Field
        label="Your name"
        autoComplete="nickname"
        maxLength={MAX_NAME_LENGTH}
        value={name}
        help="Friends who already added you keep the name they saved."
        error={errors.name}
        disabled={busy}
        onChange={(event) => setName(event.target.value)}
      />
      <Field
        label="Bio"
        autoComplete="off"
        maxLength={MAX_BIO_LENGTH}
        value={bio}
        help={`${bio.length} of ${MAX_BIO_LENGTH} characters`}
        disabled={busy}
        onChange={(event) => setBio(event.target.value)}
      />
      <p className={Style.help}>
        Your profile is public. Old versions stay in the chain’s history, even after you change it.
      </p>
      {errors.save && (
        <p className={Style.error} role="alert">
          {errors.save}
        </p>
      )}
      <div className={Style.actions}>
        <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy}>
          {busy ? "Waiting for a block…" : "Save profile"}
        </button>
        <button type="button" className="btn" onClick={onDone} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export default ProfileForm;
