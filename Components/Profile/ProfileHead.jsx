import { Avatar } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import Style from "./Profile.module.css";

const ProfileHead = ({ name, address }) => {
  const { profiles } = useOstraka();
  return (
    <div className={Style.head}>
      <Avatar name={name} address={address} large />
      <p className={Style.bio}>{profiles[address]?.bio || "No bio yet."}</p>
    </div>
  );
};

export default ProfileHead;
