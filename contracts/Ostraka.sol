// SPDX-License-Identifier: MIT
pragma solidity >=0.7.0 <0.9.0;

contract Ostraka {
    struct user {
        string name;
        friend[] friendList;
    }
    struct friend {
        address pubkey;
        string name;
    }
    struct message {
        address sender;
        uint256 timestamp;
        string msg;
    }
    struct AllUserStruck {
        string name;
        address accountAddress;
    }

    struct Profile {
        string bio;
        // Empty: no avatar. One byte: the number of a ready-made design. Longer: an image file.
        bytes avatar;
    }

    uint256 public constant MAX_BIO_BYTES = 480;
    uint256 public constant MAX_AVATAR_BYTES = 4096;

    AllUserStruck[] getAllUsers;
    mapping(address => uint256) userIndex;
    mapping(address => Profile) profiles;
    mapping(address => user) userList;
    mapping(bytes32 => message[]) allMessages;

    event AccountCreated(address indexed account, string name);
    event ProfileUpdated(address indexed account);
    event FriendAdded(address indexed from, address indexed to);
    event MessageSent(address indexed from, address indexed to);

    function checkUserExists(address pubkey) public view returns (bool) {
        return bytes(userList[pubkey].name).length > 0;
    }

    function createAccount(string calldata name) external {
        require(checkUserExists(msg.sender) == false, "USER already Exist");
        require(bytes(name).length > 0, "Username cannot be empty");
        userList[msg.sender].name = name;
        userIndex[msg.sender] = getAllUsers.length;
        getAllUsers.push(AllUserStruck(name, msg.sender));
        emit AccountCreated(msg.sender, name);
    }

    function getUsername(address pubkey) external view returns (string memory) {
        require(checkUserExists(pubkey), "User is not registered");
        return userList[pubkey].name;
    }

    // Leaving the avatar out when it has not changed saves most of the gas.
    function updateProfile(
        string calldata name,
        string calldata bio,
        bool replaceAvatar,
        bytes calldata avatar
    ) external {
        require(checkUserExists(msg.sender), "Create an account first");
        require(bytes(name).length > 0, "Username cannot be empty");
        require(bytes(bio).length <= MAX_BIO_BYTES, "Bio is too long");
        require(avatar.length <= MAX_AVATAR_BYTES, "Avatar is too big");

        userList[msg.sender].name = name;
        getAllUsers[userIndex[msg.sender]].name = name;
        profiles[msg.sender].bio = bio;
        if (replaceAvatar) {
            profiles[msg.sender].avatar = avatar;
        }
        emit ProfileUpdated(msg.sender);
    }

    function getProfiles(address[] calldata accounts) external view returns (Profile[] memory) {
        Profile[] memory found = new Profile[](accounts.length);
        for (uint256 i = 0; i < accounts.length; i++) {
            found[i] = profiles[accounts[i]];
        }
        return found;
    }

    function addFriend(address friend_key, string calldata name) external {
        require(checkUserExists(msg.sender), "create an account first");
        require(checkUserExists(friend_key), "User Is not registered");
        require(msg.sender != friend_key, "User cannot add themselves as friend");
        require(checkAlreadyFriends(msg.sender, friend_key) == false, "These User are already friends");
        _addFriend(msg.sender, friend_key, name);
        _addFriend(friend_key, msg.sender, userList[msg.sender].name);
        emit FriendAdded(msg.sender, friend_key);
    }

    function checkAlreadyFriends(address pubkey1, address pubkey2) internal view returns (bool) {
        if (userList[pubkey1].friendList.length > userList[pubkey2].friendList.length) {
            address tmp = pubkey1;
            pubkey1 = pubkey2;
            pubkey2 = tmp;
        }
        for (uint256 i = 0; i < userList[pubkey1].friendList.length; i++) {
            if (userList[pubkey1].friendList[i].pubkey == pubkey2) {
                return true;
            }
        }
        return false;
    }

    function _addFriend(address me, address friend_key, string memory name) internal {
        friend memory newFriend = friend(friend_key, name);
        userList[me].friendList.push(newFriend);
    }

    // get friend list
    function getMyFriendList() external view returns (friend[] memory) {
        return userList[msg.sender].friendList;
    }

    // get chat code
    function _getChatCode(address pubkey1, address pubkey2) internal pure returns (bytes32) {
        if (pubkey1 < pubkey2) {
            return keccak256(abi.encodePacked(pubkey1, pubkey2));
        } else {
            return keccak256(abi.encodePacked(pubkey2, pubkey1));
        }
    }

    function sendMessage(address friend_key, string calldata _msg) external {
        require(checkUserExists(msg.sender), "Create an account first");
        require(checkUserExists(friend_key), "User is not registered");
        require(checkAlreadyFriends(msg.sender, friend_key), "You are not friend with the given user");
        bytes32 chatCode = _getChatCode(msg.sender, friend_key);
        message memory newMsg = message(msg.sender, block.timestamp, _msg);
        allMessages[chatCode].push(newMsg);
        emit MessageSent(msg.sender, friend_key);
    }

    function readMessage(address friend_key) external view returns (message[] memory) {
        bytes32 chatCode = _getChatCode(msg.sender, friend_key);
        return allMessages[chatCode];
    }

    function getAllAppUser() public view returns (AllUserStruck[] memory) {
        return getAllUsers;
    }
}
