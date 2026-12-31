const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { expect } = require("chai");

describe("Ostraka", function () {
  async function deploy() {
    const [ana, ben, cy] = await ethers.getSigners();
    const Ostraka = await ethers.getContractFactory("Ostraka");
    return { chat: await Ostraka.deploy(), ana, ben, cy };
  }

  async function deployWithFriends() {
    const context = await deploy();
    const { chat, ana, ben, cy } = context;
    await chat.connect(ana).createAccount("Ana");
    await chat.connect(ben).createAccount("Ben");
    await chat.connect(cy).createAccount("Cy");
    await chat.connect(ana).addFriend(ben.address, "Benny");
    return context;
  }

  describe("accounts", function () {
    it("registers a name, lists it and emits AccountCreated", async function () {
      const { chat, ana } = await loadFixture(deploy);

      await expect(chat.connect(ana).createAccount("Ana"))
        .to.emit(chat, "AccountCreated")
        .withArgs(ana.address, "Ana");

      expect(await chat.getUsername(ana.address)).to.equal("Ana");
      const users = await chat.getAllAppUser();
      expect(users.map((u) => [u.name, u.accountAddress])).to.deep.equal([["Ana", ana.address]]);
    });

    it("rejects an empty name and a second account", async function () {
      const { chat, ana } = await loadFixture(deploy);

      await expect(chat.connect(ana).createAccount("")).to.be.revertedWith("Username cannot be empty");
      await chat.connect(ana).createAccount("Ana");
      await expect(chat.connect(ana).createAccount("Ana2")).to.be.revertedWith("USER already Exist");
    });

    it("rejects looking up an unregistered address", async function () {
      const { chat, ana } = await loadFixture(deploy);

      await expect(chat.getUsername(ana.address)).to.be.revertedWith("User is not registered");
    });
  });

  describe("profiles", function () {
    const DESIGN = "0x03";
    const picture = (size) => `0x${"ab".repeat(size)}`;

    it("stores a new name, bio and avatar for the caller only", async function () {
      const { chat, ana, ben } = await loadFixture(deployWithFriends);

      await expect(chat.connect(ben).updateProfile("Benjamin", "Potter", true, DESIGN))
        .to.emit(chat, "ProfileUpdated")
        .withArgs(ben.address);

      expect(await chat.getUsername(ben.address)).to.equal("Benjamin");
      expect((await chat.getAllAppUser()).map(({ name }) => name)).to.deep.equal(["Ana", "Benjamin", "Cy"]);
      const [ofAna, ofBen] = await chat.getProfiles([ana.address, ben.address]);
      expect([ofAna.bio, ofAna.avatar]).to.deep.equal(["", "0x"]);
      expect([ofBen.bio, ofBen.avatar]).to.deep.equal(["Potter", DESIGN]);
    });

    it("keeps the avatar when it is not replaced, and can clear it", async function () {
      const { chat, ana } = await loadFixture(deployWithFriends);
      const avatarOfAna = async () => (await chat.getProfiles([ana.address]))[0].avatar;

      await chat.connect(ana).updateProfile("Ana", "", true, picture(2000));
      await chat.connect(ana).updateProfile("Ana", "New bio", false, "0x");
      expect(await avatarOfAna()).to.equal(picture(2000));

      await chat.connect(ana).updateProfile("Ana", "New bio", true, "0x");
      expect(await avatarOfAna()).to.equal("0x");
    });

    it("accepts the largest sizes and rejects anything over them", async function () {
      const { chat, ana } = await loadFixture(deployWithFriends);
      const update = (bio, avatar) => chat.connect(ana).updateProfile("Ana", bio, true, avatar);

      await expect(update("b".repeat(480), picture(4096))).not.to.be.reverted;
      await expect(update("b".repeat(481), "0x")).to.be.revertedWith("Bio is too long");
      await expect(update("", picture(4097))).to.be.revertedWith("Avatar is too big");
    });

    it("rejects an empty name and a caller without an account", async function () {
      const { chat, ana } = await loadFixture(deployWithFriends);
      const stranger = (await ethers.getSigners())[5];

      await expect(chat.connect(ana).updateProfile("", "", false, "0x")).to.be.revertedWith(
        "Username cannot be empty"
      );
      await expect(chat.connect(stranger).updateProfile("X", "", false, "0x")).to.be.revertedWith(
        "Create an account first"
      );
    });
  });

  describe("friends", function () {
    it("adds both sides, keeping the nickname on the adder's side", async function () {
      const { chat, ana, ben } = await loadFixture(deployWithFriends);

      const [anaSees] = await chat.connect(ana).getMyFriendList();
      const [benSees] = await chat.connect(ben).getMyFriendList();

      expect([anaSees.pubkey, anaSees.name]).to.deep.equal([ben.address, "Benny"]);
      expect([benSees.pubkey, benSees.name]).to.deep.equal([ana.address, "Ana"]);
    });

    it("emits FriendAdded", async function () {
      const { chat, ana, cy } = await loadFixture(deployWithFriends);

      await expect(chat.connect(ana).addFriend(cy.address, "Cy"))
        .to.emit(chat, "FriendAdded")
        .withArgs(ana.address, cy.address);
    });

    it("rejects yourself, a stranger and an existing friend from either side", async function () {
      const { chat, ana, ben } = await loadFixture(deployWithFriends);
      const stranger = (await ethers.getSigners())[5];

      await expect(chat.connect(ana).addFriend(ana.address, "Me")).to.be.revertedWith(
        "User cannot add themselves as friend"
      );
      await expect(chat.connect(ana).addFriend(stranger.address, "X")).to.be.revertedWith(
        "User Is not registered"
      );
      await expect(chat.connect(ben).addFriend(ana.address, "Ana")).to.be.revertedWith(
        "These User are already friends"
      );
    });

    it("rejects a caller without an account", async function () {
      const { chat, ben } = await loadFixture(deployWithFriends);
      const stranger = (await ethers.getSigners())[5];

      await expect(chat.connect(stranger).addFriend(ben.address, "Ben")).to.be.revertedWith(
        "create an account first"
      );
    });
  });

  // Lists come in pages and texts have a limit, so nobody can make a read too big to answer.
  describe("limits", function () {
    const text = (size) => "x".repeat(size);

    it("accepts names up to the limit and rejects longer ones everywhere", async function () {
      const { chat, ana, cy } = await loadFixture(deployWithFriends);
      const stranger = (await ethers.getSigners())[5];
      const tooLong = "Name is too long";

      await expect(chat.connect(stranger).createAccount(text(121))).to.be.revertedWith(tooLong);
      await expect(chat.connect(ana).updateProfile(text(121), "", false, "0x")).to.be.revertedWith(tooLong);
      await expect(chat.connect(ana).addFriend(cy.address, text(121))).to.be.revertedWith(tooLong);

      await expect(chat.connect(stranger).createAccount(text(120))).not.to.be.reverted;
      await expect(chat.connect(ana).updateProfile(text(120), "", false, "0x")).not.to.be.reverted;
      await expect(chat.connect(ana).addFriend(cy.address, text(120))).not.to.be.reverted;
    });

    it("accepts the longest message and rejects empty and longer ones", async function () {
      const { chat, ana, ben } = await loadFixture(deployWithFriends);
      const send = (message) => chat.connect(ana).sendMessage(ben.address, message);

      await expect(send(text(3000))).not.to.be.reverted;
      await expect(send(text(3001))).to.be.revertedWith("Message is too long");
      await expect(send("")).to.be.revertedWith("Message cannot be empty");
    });
  });

  describe("pages", function () {
    const MAX = ethers.constants.MaxUint256;

    it("returns users in pages, and nothing past the end", async function () {
      const { chat } = await loadFixture(deployWithFriends);
      const names = async (start, count) => (await chat.getUsers(start, count)).map(({ name }) => name);

      expect(await names(0, 2)).to.deep.equal(["Ana", "Ben"]);
      expect(await names(2, 2)).to.deep.equal(["Cy"]);
      expect(await names(3, 2)).to.deep.equal([]);
      expect(await names(1, MAX)).to.deep.equal(["Ben", "Cy"]);
      expect(await names(MAX, MAX)).to.deep.equal([]);
    });

    it("returns the caller's own friends in pages", async function () {
      const { chat, ana, ben, cy } = await loadFixture(deployWithFriends);
      await chat.connect(ana).addFriend(cy.address, "Cyrus");
      const names = async (who, start, count) =>
        (await chat.connect(who).getFriends(start, count)).map(({ name }) => name);

      expect(await names(ana, 0, 1)).to.deep.equal(["Benny"]);
      expect(await names(ana, 1, 5)).to.deep.equal(["Cyrus"]);
      expect(await names(ben, 0, 5)).to.deep.equal(["Ana"]);
    });

    it("returns a conversation in pages, the same for both sides", async function () {
      const { chat, ana, ben } = await loadFixture(deployWithFriends);
      for (const message of ["one", "two", "three"]) await chat.connect(ana).sendMessage(ben.address, message);
      const read = async (who, other, start, count) =>
        (await chat.connect(who).readMessages(other.address, start, count)).map(({ msg }) => msg);

      expect(await read(ana, ben, 0, 2)).to.deep.equal(["one", "two"]);
      expect(await read(ben, ana, 2, 2)).to.deep.equal(["three"]);
      expect(await read(ben, ana, 3, 2)).to.deep.equal([]);
    });
  });

  it("charges the same for a message however many friends both people have", async function () {
    const { chat, ana, ben, cy } = await loadFixture(deployWithFriends);
    const costOfMessage = async (from, to) => {
      await chat.connect(from).sendMessage(to.address, "Hi"); // The first one also starts the conversation.
      return (await (await chat.connect(from).sendMessage(to.address, "Hi")).wait()).gasUsed.toNumber();
    };
    const quiet = await costOfMessage(ana, ben);

    for (const other of (await ethers.getSigners()).slice(5, 13)) {
      await chat.connect(other).createAccount("Other");
      await chat.connect(other).addFriend(ana.address, "A");
      await chat.connect(other).addFriend(cy.address, "C");
    }
    await chat.connect(ana).addFriend(cy.address, "Last");

    // Zero bytes in an address are cheaper, which moves the cost by a few units.
    expect(await costOfMessage(ana, cy)).to.be.closeTo(quiet, 100);
  });

  describe("messages", function () {
    it("gives both friends the same conversation in order", async function () {
      const { chat, ana, ben } = await loadFixture(deployWithFriends);

      await chat.connect(ana).sendMessage(ben.address, "Lunch at one?");
      await chat.connect(ben).sendMessage(ana.address, "Make it half past.");

      const fromAna = await chat.connect(ana).readMessage(ben.address);
      const fromBen = await chat.connect(ben).readMessage(ana.address);
      const simplify = (list) => list.map((m) => [m.sender, m.msg]);

      expect(simplify(fromAna)).to.deep.equal([
        [ana.address, "Lunch at one?"],
        [ben.address, "Make it half past."],
      ]);
      expect(simplify(fromBen)).to.deep.equal(simplify(fromAna));
    });

    it("emits MessageSent", async function () {
      const { chat, ana, ben } = await loadFixture(deployWithFriends);

      await expect(chat.connect(ana).sendMessage(ben.address, "Hi"))
        .to.emit(chat, "MessageSent")
        .withArgs(ana.address, ben.address);
    });

    it("rejects messages between people who are not friends", async function () {
      const { chat, ben, cy } = await loadFixture(deployWithFriends);

      await expect(chat.connect(cy).sendMessage(ben.address, "Hi")).to.be.revertedWith(
        "You are not friend with the given user"
      );
    });

    it("rejects senders and recipients without an account", async function () {
      const { chat, ana } = await loadFixture(deployWithFriends);
      const stranger = (await ethers.getSigners())[5];

      await expect(chat.connect(stranger).sendMessage(ana.address, "Hi")).to.be.revertedWith(
        "Create an account first"
      );
      await expect(chat.connect(ana).sendMessage(stranger.address, "Hi")).to.be.revertedWith(
        "User is not registered"
      );
    });
  });
});
