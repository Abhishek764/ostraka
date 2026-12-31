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

    // Without limits, one account could store a text so big that no node can read the list it is in.
    uint256 public constant MAX_NAME_BYTES = 120;
    uint256 public constant MAX_MESSAGE_BYTES = 3000;
    uint256 public constant MAX_BIO_BYTES = 480;
    uint256 public constant MAX_AVATAR_BYTES = 4096;

    AllUserStruck[] getAllUsers;
    mapping(address => uint256) userIndex;
    mapping(address => Profile) profiles;
    mapping(address => user) userList;
    mapping(bytes32 => message[]) allMessages;
    // By chat code. Looking a friendship up here costs the same however long the lists get.
    mapping(bytes32 => bool) areFriends;

    event AccountCreated(address indexed account, string name);
    event ProfileUpdated(address indexed account);
    event FriendAdded(address indexed from, address indexed to);
    event MessageSent(address indexed from, address indexed to);

    modifier validName(string calldata name) {
        require(bytes(name).length > 0, "Username cannot be empty");
        require(bytes(name).length <= MAX_NAME_BYTES, "Name is too long");
        _;
    }

    function checkUserExists(address pubkey) public view returns (bool) {
        return bytes(userList[pubkey].name).length > 0;
    }

    function createAccount(string calldata name) external validName(name) {
        require(checkUserExists(msg.sender) == false, "USER already Exist");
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
    ) external validName(name) {
        require(checkUserExists(msg.sender), "Create an account first");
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

    function addFriend(address friend_key, string calldata name) external validName(name) {
        require(checkUserExists(msg.sender), "create an account first");
        require(checkUserExists(friend_key), "User Is not registered");
        require(msg.sender != friend_key, "User cannot add themselves as friend");
        require(checkAlreadyFriends(msg.sender, friend_key) == false, "These User are already friends");
        areFriends[_getChatCode(msg.sender, friend_key)] = true;
        _addFriend(msg.sender, friend_key, name);
        _addFriend(friend_key, msg.sender, userList[msg.sender].name);
        emit FriendAdded(msg.sender, friend_key);
    }

    function checkAlreadyFriends(address pubkey1, address pubkey2) internal view returns (bool) {
        return areFriends[_getChatCode(pubkey1, pubkey2)];
    }

    function _addFriend(address me, address friend_key, string memory name) internal {
        friend memory newFriend = friend(friend_key, name);
        userList[me].friendList.push(newFriend);
    }

    // How many items a page holds when `total` exist. Asking past the end gives an empty page.
    function _pageSize(uint256 total, uint256 start, uint256 count) internal pure returns (uint256) {
        if (start >= total) return 0;
        uint256 left = total - start;
        return count < left ? count : left;
    }

    function getFriends(uint256 start, uint256 count) external view returns (friend[] memory) {
        friend[] storage all = userList[msg.sender].friendList;
        friend[] memory page = new friend[](_pageSize(all.length, start, count));
        for (uint256 i = 0; i < page.length; i++) {
            page[i] = all[start + i];
        }
        return page;
    }

    // Reads the whole list at once, which fails when it gets very long. Use getFriends.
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
        require(bytes(_msg).length > 0, "Message cannot be empty");
        require(bytes(_msg).length <= MAX_MESSAGE_BYTES, "Message is too long");
        require(checkUserExists(friend_key), "User is not registered");
        require(checkAlreadyFriends(msg.sender, friend_key), "You are not friend with the given user");
        bytes32 chatCode = _getChatCode(msg.sender, friend_key);
        message memory newMsg = message(msg.sender, block.timestamp, _msg);
        allMessages[chatCode].push(newMsg);
        emit MessageSent(msg.sender, friend_key);
    }

    function readMessages(address friend_key, uint256 start, uint256 count) external view returns (message[] memory) {
        message[] storage all = allMessages[_getChatCode(msg.sender, friend_key)];
        message[] memory page = new message[](_pageSize(all.length, start, count));
        for (uint256 i = 0; i < page.length; i++) {
            page[i] = all[start + i];
        }
        return page;
    }

    // Reads the whole conversation at once. Use readMessages.
    function readMessage(address friend_key) external view returns (message[] memory) {
        bytes32 chatCode = _getChatCode(msg.sender, friend_key);
        return allMessages[chatCode];
    }

    function getUsers(uint256 start, uint256 count) external view returns (AllUserStruck[] memory) {
        AllUserStruck[] memory page = new AllUserStruck[](_pageSize(getAllUsers.length, start, count));
        for (uint256 i = 0; i < page.length; i++) {
            page[i] = getAllUsers[start + i];
        }
        return page;
    }

    // Reads every user at once. Use getUsers.
    function getAllAppUser() public view returns (AllUserStruck[] memory) {
        return getAllUsers;
    }
}
