import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { Contract } from "ethers";

describe("XHASH", function () {
  const REGISTRATION_FEE = ethers.parseEther("0.001");
  const BURN_AMOUNT = ethers.parseEther("0.0002");
  const OWNER_FEE = ethers.parseEther("0.0008");
  const MAX_NUMBER = 2n ** 64n - 1n;

  interface SetupOutput {
    xhash: Contract;
    owner: SignerWithAddress;
    user1: SignerWithAddress;
    user2: SignerWithAddress;
    user3: SignerWithAddress;
    deth: Contract;
  }

  async function deployDeth(): Promise<Contract> {
    const deth = await ethers.deployContract("DETH");
    await deth.waitForDeployment();
    return deth;
  }

  async function setup(): Promise<SetupOutput> {
    const [owner, user1, user2, user3] = await ethers.getSigners();
    const deth = await deployDeth();
    const xhash = await ethers.deployContract("XHASH", [
      owner.address,
      await deth.getAddress(),
    ]);
    await xhash.waitForDeployment();

    return { xhash, owner, user1, user2, user3, deth };
  }

  function nameKey(name: string): string {
    return ethers.keccak256(ethers.toUtf8Bytes(name));
  }

  async function signRegisterNameAuth(
    xhash: Contract,
    signer: SignerWithAddress,
    recipient: string,
    name: string,
    validUntil: bigint,
  ): Promise<string> {
    const network = await ethers.provider.getNetwork();
    const domain = {
      name: "XHASH",
      version: "1",
      chainId: network.chainId,
      verifyingContract: await xhash.getAddress(),
    };

    const types = {
      RegisterNameAuth: [
        { name: "recipient", type: "address" },
        { name: "name", type: "string" },
        { name: "validUntil", type: "uint256" },
      ],
    };

    const value = { recipient, name, validUntil };
    return signer.signTypedData(domain, types, value);
  }

  async function setNextNumberOf(
    xhash: Contract,
    name: string,
    value: bigint,
  ) {
    const contractAddress = await xhash.getAddress();
    const abiCoder = ethers.AbiCoder.defaultAbiCoder();
    const encodedValue = ethers.zeroPadValue(ethers.toBeHex(value), 32);

    for (let candidateSlot = 0n; candidateSlot < 64n; candidateSlot++) {
      const slot = ethers.keccak256(
        abiCoder.encode(["bytes32", "uint256"], [nameKey(name), candidateSlot]),
      );

      await ethers.provider.send("hardhat_setStorageAt", [
        contractAddress,
        slot,
        encodedValue,
      ]);

      if ((await xhash.nextNumberOf(name)) === value) {
        return;
      }
    }

    throw new Error("Unable to locate _nextNumberOf storage slot");
  }

  describe("Contract initialization", function () {
    it("Should initialize the contract correctly", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.owner()).to.equal(s.owner.address);
      expect(await s.xhash.pendingOwner()).to.equal(ethers.ZeroAddress);
      expect(await s.xhash.nextNumberOf("alice")).to.equal(1n);
      expect(await s.xhash.registrationOpen("alice")).to.equal(true);
    });

    it("Should have correct constants", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.REGISTRATION_FEE()).to.equal(REGISTRATION_FEE);
      expect(await s.xhash.BURN_AMOUNT()).to.equal(BURN_AMOUNT);
      expect(await s.xhash.OWNER_FEE()).to.equal(OWNER_FEE);
      expect(await s.xhash.MAX_NUMBER()).to.equal(MAX_NUMBER);
      expect(await s.xhash.DETH()).to.equal(await s.deth.getAddress());
    });

    it("Should revert when owner is address(0)", async () => {
      const deth = await deployDeth();
      const XHASHFactory = await ethers.getContractFactory("XHASH");

      await expect(
        XHASHFactory.deploy(ethers.ZeroAddress, await deth.getAddress()),
      ).to.be.revertedWithCustomError(XHASHFactory, "OwnableInvalidOwner");
    });

    it("Should revert when DETH is address(0)", async () => {
      const [owner] = await ethers.getSigners();
      const XHASHFactory = await ethers.getContractFactory("XHASH");

      await expect(
        XHASHFactory.deploy(owner.address, ethers.ZeroAddress),
      ).to.be.revertedWith("XHASH: zero DETH");
    });
  });

  describe("register", function () {
    it("Should register the next sequential number for the name", async () => {
      const s = await loadFixture(setup);

      await expect(
        s.xhash
          .connect(s.user1)
          .register("alice", { value: REGISTRATION_FEE }),
      )
        .to.emit(s.xhash, "Registered")
        .withArgs(
          nameKey("alice"),
          s.user1.address,
          s.user1.address,
          "alice",
          1n,
        );

      const record = await s.xhash.recordOf(s.user1.address);
      expect(record.name).to.equal("alice");
      expect(record.number).to.equal(1n);
      expect(await s.xhash.addressOf("alice#1")).to.equal(s.user1.address);
      expect(await s.xhash.isRegistered(s.user1.address)).to.equal(true);
      expect(await s.xhash.nextNumberOf("alice")).to.equal(2n);
      expect(await s.xhash.xhashOf(s.user1.address)).to.equal("alice#1");
    });

    it("Should allocate sequential numbers per name", async () => {
      const s = await loadFixture(setup);

      await s.xhash
        .connect(s.user1)
        .register("alice", { value: REGISTRATION_FEE });
      await s.xhash
        .connect(s.user2)
        .register("alice", { value: REGISTRATION_FEE });
      await s.xhash
        .connect(s.user3)
        .register("bob", { value: REGISTRATION_FEE });

      expect(await s.xhash.xhashOf(s.user1.address)).to.equal("alice#1");
      expect(await s.xhash.xhashOf(s.user2.address)).to.equal("alice#2");
      expect(await s.xhash.xhashOf(s.user3.address)).to.equal("bob#1");
      expect(await s.xhash.nextNumberOf("alice")).to.equal(3n);
      expect(await s.xhash.nextNumberOf("bob")).to.equal(2n);
    });

    it("Should register single-character and hyphenated names", async () => {
      const s = await loadFixture(setup);

      await s.xhash
        .connect(s.user1)
        .register("x", { value: REGISTRATION_FEE });
      await s.xhash
        .connect(s.user2)
        .register("alice-bob", { value: REGISTRATION_FEE });

      expect(await s.xhash.xhashOf(s.user1.address)).to.equal("x#1");
      expect(await s.xhash.xhashOf(s.user2.address)).to.equal("alice-bob#1");
    });

    it("Should burn via DETH, credit owner fees, and refund excess", async () => {
      const s = await loadFixture(setup);
      const excess = ethers.parseEther("0.001");
      const payment = REGISTRATION_FEE + excess;

      const initialBurned = await s.deth.burned(s.user1.address);
      const initialUserBalance = await ethers.provider.getBalance(
        s.user1.address,
      );

      const tx = await s.xhash
        .connect(s.user1)
        .register("alice", { value: payment });
      const receipt = await tx.wait();
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;

      expect(await s.deth.burned(s.user1.address)).to.equal(
        initialBurned + BURN_AMOUNT,
      );
      expect(await s.xhash.getPendingFees(s.owner.address)).to.equal(OWNER_FEE);

      const finalUserBalance = await ethers.provider.getBalance(
        s.user1.address,
      );
      expect(initialUserBalance - finalUserBalance).to.equal(
        REGISTRATION_FEE + gasUsed,
      );
    });

    it("Should revert when address is already registered", async () => {
      const s = await loadFixture(setup);

      await s.xhash
        .connect(s.user1)
        .register("alice", { value: REGISTRATION_FEE });

      await expect(
        s.xhash
          .connect(s.user1)
          .register("bob", { value: REGISTRATION_FEE }),
      ).to.be.revertedWith("XHASH: address already registered");
    });

    it("Should revert for insufficient payment", async () => {
      const s = await loadFixture(setup);

      await expect(
        s.xhash
          .connect(s.user1)
          .register("alice", {
            value: REGISTRATION_FEE - 1n,
          }),
      ).to.be.revertedWith("XHASH: insufficient payment");
    });

    it("Should revert for an invalid name", async () => {
      const s = await loadFixture(setup);

      await expect(
        s.xhash
          .connect(s.user1)
          .register("Alice", { value: REGISTRATION_FEE }),
      ).to.be.revertedWith("XHASH: invalid name");
    });

    it("Should register for an owned contract via owner()", async () => {
      const s = await loadFixture(setup);
      const recipient = await ethers.deployContract("OwnableRecipient", [
        s.user1.address,
      ]);
      await recipient.waitForDeployment();

      await expect(
        s.xhash
          .connect(s.user1)
          .registerNameForOwnedContract(
            await recipient.getAddress(),
            "vault",
            { value: REGISTRATION_FEE },
          ),
      )
        .to.emit(s.xhash, "Registered")
        .withArgs(
          nameKey("vault"),
          await recipient.getAddress(),
          s.user1.address,
          "vault",
          1n,
        );

      expect(await s.xhash.xhashOf(await recipient.getAddress())).to.equal(
        "vault#1",
      );
    });

    it("Should register for an owned contract via getOwner() fallback", async () => {
      const s = await loadFixture(setup);
      const recipient = await ethers.deployContract("OwnerRevertsRecipient", [
        s.user2.address,
      ]);
      await recipient.waitForDeployment();

      await s.xhash
        .connect(s.user2)
        .registerNameForOwnedContract(await recipient.getAddress(), "module", {
          value: REGISTRATION_FEE,
        });

      expect(await s.xhash.xhashOf(await recipient.getAddress())).to.equal(
        "module#1",
      );
    });

    it("Should register when only getOwner() exists", async () => {
      const s = await loadFixture(setup);
      const recipient = await ethers.deployContract("GetOwnerRecipient", [
        s.user3.address,
      ]);
      await recipient.waitForDeployment();

      await s.xhash
        .connect(s.user3)
        .registerNameForOwnedContract(await recipient.getAddress(), "agent", {
          value: REGISTRATION_FEE,
        });

      expect(await s.xhash.xhashOf(await recipient.getAddress())).to.equal(
        "agent#1",
      );
    });

    it("Should revert when recipient is not a contract", async () => {
      const s = await loadFixture(setup);

      await expect(
        s.xhash.connect(s.user1).registerNameForOwnedContract(
          s.user2.address,
          "alice",
          { value: REGISTRATION_FEE },
        ),
      ).to.be.revertedWith("XHASH: recipient not contract");
    });

    it("Should revert when caller does not own recipient contract", async () => {
      const s = await loadFixture(setup);
      const recipient = await ethers.deployContract("OwnableRecipient", [
        s.user1.address,
      ]);
      await recipient.waitForDeployment();

      await expect(
        s.xhash.connect(s.user2).registerNameForOwnedContract(
          await recipient.getAddress(),
          "vault",
          { value: REGISTRATION_FEE },
        ),
      ).to.be.revertedWith("XHASH: not authorized");
    });

    it("Should treat owner() as authoritative when it succeeds", async () => {
      const s = await loadFixture(setup);
      const recipient = await ethers.deployContract("OwnerZeroGetOwnerRecipient", [
        s.user1.address,
      ]);
      await recipient.waitForDeployment();

      await expect(
        s.xhash.connect(s.user1).registerNameForOwnedContract(
          await recipient.getAddress(),
          "proxy",
          { value: REGISTRATION_FEE },
        ),
      ).to.be.revertedWith("XHASH: not authorized");
    });

    it("Should revert when refund fails", async () => {
      const s = await loadFixture(setup);
      const caller = await ethers.deployContract("NoReceiveRegisterCaller");
      await caller.waitForDeployment();

      await expect(
        caller.register(await s.xhash.getAddress(), "alice", {
          value: REGISTRATION_FEE + 1n,
        }),
      ).to.be.revertedWith("XHASH: refund failed");
    });

    it("Should register with recipient authorization (sponsored flow)", async () => {
      const s = await loadFixture(setup);
      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const signature = await signRegisterNameAuth(
        s.xhash,
        s.user1,
        s.user1.address,
        "alice",
        validUntil,
      );

      await expect(
        s.xhash
          .connect(s.user2)
          .registerNameWithAuthorization(
            {
              recipient: s.user1.address,
              name: "alice",
              validUntil,
            },
            signature,
            { value: REGISTRATION_FEE },
          ),
      )
        .to.emit(s.xhash, "Registered")
        .withArgs(nameKey("alice"), s.user1.address, s.user2.address, "alice", 1n);

      expect(await s.xhash.xhashOf(s.user1.address)).to.equal("alice#1");
      expect(await s.deth.burned(s.user2.address)).to.equal(BURN_AMOUNT);
      expect(await s.deth.burned(s.user1.address)).to.equal(0n);
    });

    it("Should register with ERC-1271 contract signature authorization", async () => {
      const s = await loadFixture(setup);
      const wallet = await ethers.deployContract("ContractSignatureWallet", [
        s.user1.address,
      ]);
      await wallet.waitForDeployment();

      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const signature = await signRegisterNameAuth(
        s.xhash,
        s.user1,
        await wallet.getAddress(),
        "vault",
        validUntil,
      );

      await s.xhash.connect(s.user2).registerNameWithAuthorization(
        {
          recipient: await wallet.getAddress(),
          name: "vault",
          validUntil,
        },
        signature,
        { value: REGISTRATION_FEE },
      );

      expect(await s.xhash.xhashOf(await wallet.getAddress())).to.equal("vault#1");
    });

    it("Should revert for insufficient payment on authorization", async () => {
      const s = await loadFixture(setup);
      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const signature = await signRegisterNameAuth(
        s.xhash,
        s.user1,
        s.user1.address,
        "alice",
        validUntil,
      );

      await expect(
        s.xhash
          .connect(s.user2)
          .registerNameWithAuthorization(
            {
              recipient: s.user1.address,
              name: "alice",
              validUntil,
            },
            signature,
            { value: REGISTRATION_FEE - 1n },
          ),
      ).to.be.revertedWith("XHASH: insufficient payment");
    });

    it("Should revert for expired authorization", async () => {
      const s = await loadFixture(setup);
      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp - 1);
      const signature = await signRegisterNameAuth(
        s.xhash,
        s.user1,
        s.user1.address,
        "alice",
        validUntil,
      );

      await expect(
        s.xhash
          .connect(s.user2)
          .registerNameWithAuthorization(
            {
              recipient: s.user1.address,
              name: "alice",
              validUntil,
            },
            signature,
            { value: REGISTRATION_FEE },
          ),
      ).to.be.revertedWith("XHASH: authorization expired");
    });

    it("Should revert for bad authorization", async () => {
      const s = await loadFixture(setup);
      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const signature = await signRegisterNameAuth(
        s.xhash,
        s.user2,
        s.user1.address,
        "alice",
        validUntil,
      );

      await expect(
        s.xhash
          .connect(s.user3)
          .registerNameWithAuthorization(
            {
              recipient: s.user1.address,
              name: "alice",
              validUntil,
            },
            signature,
            { value: REGISTRATION_FEE },
          ),
      ).to.be.revertedWith("XHASH: bad authorization");
    });

    it("Should revert when authorization is reused", async () => {
      const s = await loadFixture(setup);
      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const signature = await signRegisterNameAuth(
        s.xhash,
        s.user1,
        s.user1.address,
        "alice",
        validUntil,
      );

      await s.xhash.connect(s.user2).registerNameWithAuthorization(
        {
          recipient: s.user1.address,
          name: "alice",
          validUntil,
        },
        signature,
        { value: REGISTRATION_FEE },
      );

      await expect(
        s.xhash
          .connect(s.user3)
          .registerNameWithAuthorization(
            {
              recipient: s.user1.address,
              name: "alice",
              validUntil,
            },
            signature,
            { value: REGISTRATION_FEE },
          ),
      ).to.be.revertedWith("XHASH: address already registered");
    });

    it("Should batch register with authorization and charge only successful entries", async () => {
      const s = await loadFixture(setup);

      await s.xhash.connect(s.user1).register("pre", { value: REGISTRATION_FEE });
      const baselineOwnerFees = await s.xhash.getPendingFees(s.owner.address);

      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const auths = [
        { recipient: s.user1.address, name: "alice", validUntil }, // skipped: already registered
        { recipient: s.user2.address, name: "alice", validUntil }, // success -> alice#1
        { recipient: s.user3.address, name: "alice", validUntil }, // success -> alice#2
      ];

      const signatures = [
        await signRegisterNameAuth(s.xhash, s.user1, auths[0].recipient, auths[0].name, validUntil),
        await signRegisterNameAuth(s.xhash, s.user2, auths[1].recipient, auths[1].name, validUntil),
        await signRegisterNameAuth(s.xhash, s.user3, auths[2].recipient, auths[2].name, validUntil),
      ];

      const payment = REGISTRATION_FEE * 3n;
      const successfulCount = await s.xhash
        .connect(s.owner)
        .batchRegisterNameWithAuthorization.staticCall(auths, signatures, { value: payment });
      expect(successfulCount).to.equal(2n);

      await s.xhash
        .connect(s.owner)
        .batchRegisterNameWithAuthorization(auths, signatures, { value: payment });

      expect(await s.xhash.xhashOf(s.user2.address)).to.equal("alice#1");
      expect(await s.xhash.xhashOf(s.user3.address)).to.equal("alice#2");
      expect(await s.deth.burned(s.owner.address)).to.equal(BURN_AMOUNT * 2n);
      expect(await s.xhash.getPendingFees(s.owner.address)).to.equal(
        baselineOwnerFees + OWNER_FEE * 2n,
      );
    });

    it("Should return 0 and refund all payment when all batch entries are skipped", async () => {
      const s = await loadFixture(setup);

      await s.xhash.connect(s.user1).register("u1", { value: REGISTRATION_FEE });
      await s.xhash.connect(s.user2).register("u2", { value: REGISTRATION_FEE });

      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const auths = [
        { recipient: s.user1.address, name: "alice", validUntil },
        { recipient: s.user2.address, name: "bob", validUntil },
      ];
      const signatures = [
        await signRegisterNameAuth(s.xhash, s.user1, auths[0].recipient, auths[0].name, validUntil),
        await signRegisterNameAuth(s.xhash, s.user2, auths[1].recipient, auths[1].name, validUntil),
      ];

      const payment = REGISTRATION_FEE * 2n;
      const balanceBefore = await ethers.provider.getBalance(s.owner.address);

      const tx = await s.xhash
        .connect(s.owner)
        .batchRegisterNameWithAuthorization(auths, signatures, { value: payment });
      const receipt = await tx.wait();
      const gasCost = receipt!.gasUsed * receipt!.gasPrice;

      expect(
        await s.xhash
          .connect(s.owner)
          .batchRegisterNameWithAuthorization.staticCall(auths, signatures, { value: payment }),
      ).to.equal(0n);
      expect(await ethers.provider.getBalance(s.owner.address)).to.equal(
        balanceBefore - gasCost,
      );
    });

    it("Should revert batch for length mismatch or empty arrays", async () => {
      const s = await loadFixture(setup);
      const validUntil = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);

      await expect(
        s.xhash
          .connect(s.owner)
          .batchRegisterNameWithAuthorization(
            [{ recipient: s.user1.address, name: "alice", validUntil }],
            [],
            { value: REGISTRATION_FEE },
          ),
      ).to.be.revertedWith("XHASH: length mismatch");

      await expect(
        s.xhash
          .connect(s.owner)
          .batchRegisterNameWithAuthorization([], [], { value: 0 }),
      ).to.be.revertedWith("XHASH: empty array");
    });

    it("Should revert batch for expired or bad authorization on eligible entries", async () => {
      const s = await loadFixture(setup);
      const future = BigInt((await ethers.provider.getBlock("latest"))!.timestamp + 3600);
      const past = BigInt((await ethers.provider.getBlock("latest"))!.timestamp - 1);

      const expiredSig = await signRegisterNameAuth(
        s.xhash,
        s.user1,
        s.user1.address,
        "alice",
        past,
      );
      await expect(
        s.xhash
          .connect(s.owner)
          .batchRegisterNameWithAuthorization(
            [{ recipient: s.user1.address, name: "alice", validUntil: past }],
            [expiredSig],
            { value: REGISTRATION_FEE },
          ),
      ).to.be.revertedWith("XHASH: authorization expired");

      const badSig = await signRegisterNameAuth(
        s.xhash,
        s.user2,
        s.user1.address,
        "alice",
        future,
      );
      await expect(
        s.xhash
          .connect(s.owner)
          .batchRegisterNameWithAuthorization(
            [{ recipient: s.user1.address, name: "alice", validUntil: future }],
            [badSig],
            { value: REGISTRATION_FEE },
          ),
      ).to.be.revertedWith("XHASH: bad authorization");
    });

    it("Should assign MAX_NUMBER for a name and then reject further registrations of that name", async () => {
      const s = await loadFixture(setup);

      await setNextNumberOf(s.xhash, "alice", MAX_NUMBER);
      expect(await s.xhash.registrationOpen("alice")).to.equal(true);
      expect(await s.xhash.registrationOpen("bob")).to.equal(true);

      await s.xhash
        .connect(s.user1)
        .register("alice", { value: REGISTRATION_FEE });

      expect((await s.xhash.recordOf(s.user1.address)).number).to.equal(
        MAX_NUMBER,
      );
      // uint64 cannot store MAX_NUMBER + 1; next stays sticky at MAX_NUMBER.
      expect(await s.xhash.nextNumberOf("alice")).to.equal(MAX_NUMBER);
      expect(await s.xhash.registrationOpen("alice")).to.equal(false);

      await expect(
        s.xhash
          .connect(s.user2)
          .register("alice", { value: REGISTRATION_FEE }),
      ).to.be.revertedWith("XHASH: number space exhausted");

      await s.xhash
        .connect(s.user2)
        .register("bob", { value: REGISTRATION_FEE });
      expect(await s.xhash.xhashOf(s.user2.address)).to.equal("bob#1");
    });
  });

  describe("Registry views", function () {
    it("Should return zero / false / empty for unregistered lookups", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.addressOf("alice#0")).to.equal(ethers.ZeroAddress);
      expect(await s.xhash.addressOf("alice#1")).to.equal(ethers.ZeroAddress);
      expect(await s.xhash.addressOf("Alice#1")).to.equal(ethers.ZeroAddress);
      expect(await s.xhash.addressOf("a".repeat(42))).to.equal(
        ethers.ZeroAddress,
      );
      expect(await s.xhash.isRegistered(s.user1.address)).to.equal(false);
      expect(await s.xhash.isRegistered(ethers.ZeroAddress)).to.equal(false);

      const record = await s.xhash.recordOf(s.user1.address);
      expect(record.name).to.equal("");
      expect(record.number).to.equal(0n);
    });

    it("Should return recordOf after registration", async () => {
      const s = await loadFixture(setup);

      await s.xhash
        .connect(s.user1)
        .register("alice", { value: REGISTRATION_FEE });

      const record = await s.xhash.recordOf(s.user1.address);
      expect(record.name).to.equal("alice");
      expect(record.number).to.equal(1n);
      expect(await s.xhash.addressOf("alice#1")).to.equal(s.user1.address);
    });
  });

  describe("Name validation", function () {
    it("Should accept valid names", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.isValidName("x")).to.equal(true);
      expect(await s.xhash.isValidName("alice")).to.equal(true);
      expect(await s.xhash.isValidName("alice-bob")).to.equal(true);
      expect(await s.xhash.isValidName("bob007")).to.equal(true);
      expect(await s.xhash.isValidName("abcdefghijklmnopqrst")).to.equal(true);
    });

    it("Should reject invalid names", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.isValidName("")).to.equal(false);
      expect(await s.xhash.isValidName("Alice")).to.equal(false);
      expect(await s.xhash.isValidName("-alice")).to.equal(false);
      expect(await s.xhash.isValidName("alice-")).to.equal(false);
      expect(await s.xhash.isValidName("alice--bob")).to.equal(false);
      expect(await s.xhash.isValidName("-")).to.equal(false);
      expect(await s.xhash.isValidName("alice.bob")).to.equal(false);
      expect(await s.xhash.isValidName("abcdefghijklmnopqrstu")).to.equal(
        false,
      );
    });

    it("Should revert nextNumberOf for an invalid name", async () => {
      const s = await loadFixture(setup);

      await expect(s.xhash.nextNumberOf("Alice")).to.be.revertedWith(
        "XHASH: invalid name",
      );
    });

    it("Should return false from registrationOpen for an invalid name", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.registrationOpen("Alice")).to.equal(false);
    });
  });

  describe("Formatting and parsing", function () {
    it("Should format canonical XHASH identifiers", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.format("alice", 1n)).to.equal("alice#1");
      expect(await s.xhash.format("alice", 2n)).to.equal("alice#2");
      expect(await s.xhash.format("x", 2n)).to.equal("x#2");
      expect(await s.xhash.format("alice-bob", 1n)).to.equal("alice-bob#1");
      expect(await s.xhash.format("alice", 10n)).to.equal("alice#10");
    });

    it("Should parse canonical XHASH identifiers", async () => {
      const s = await loadFixture(setup);

      const alice = await s.xhash.parse("alice#1");
      expect(alice.name).to.equal("alice");
      expect(alice.number).to.equal(1n);

      const x = await s.xhash.parse("x#2");
      expect(x.name).to.equal("x");
      expect(x.number).to.equal(2n);

      const hyphenated = await s.xhash.parse("alice-bob#1");
      expect(hyphenated.name).to.equal("alice-bob");
      expect(hyphenated.number).to.equal(1n);

      const maximumLength = await s.xhash.parse(
        "abcdefghijklmnopqrst#" + MAX_NUMBER.toString(),
      );
      expect(maximumLength.name).to.equal("abcdefghijklmnopqrst");
      expect(maximumLength.number).to.equal(MAX_NUMBER);
    });

    it("Should return xhashOf for registered addresses", async () => {
      const s = await loadFixture(setup);

      await s.xhash
        .connect(s.user1)
        .register("alice", { value: REGISTRATION_FEE });

      expect(await s.xhash.xhashOf(s.user1.address)).to.equal("alice#1");
    });

    it("Should revert xhashOf for unregistered addresses", async () => {
      const s = await loadFixture(setup);

      await expect(s.xhash.xhashOf(s.user1.address)).to.be.revertedWith(
        "XHASH: address not registered",
      );
    });

    it("Should revert format helpers for invalid names or numbers", async () => {
      const s = await loadFixture(setup);

      await expect(s.xhash.format("alice", 0n)).to.be.revertedWith(
        "XHASH: invalid number",
      );
      await expect(s.xhash.format("Alice", 1n)).to.be.revertedWith(
        "XHASH: invalid name",
      );
      // Values above uint64.max cannot be passed as uint64; parse rejects them.
      await expect(
        s.xhash.parse("alice#" + (MAX_NUMBER + 1n).toString()),
      ).to.be.revertedWith("XHASH: invalid xhash");
    });

    it("Should revert parse for malformed identifiers", async () => {
      const s = await loadFixture(setup);

      await expect(s.xhash.parse("alice")).to.be.revertedWith(
        "XHASH: invalid xhash",
      );
      await expect(s.xhash.parse("alice#")).to.be.revertedWith(
        "XHASH: invalid xhash",
      );
      await expect(s.xhash.parse("#1")).to.be.revertedWith(
        "XHASH: invalid xhash",
      );
      await expect(s.xhash.parse("alice#0")).to.be.revertedWith(
        "XHASH: invalid xhash",
      );
      await expect(s.xhash.parse("alice#01")).to.be.revertedWith(
        "XHASH: invalid xhash",
      );
      await expect(s.xhash.parse("Alice#1")).to.be.revertedWith(
        "XHASH: invalid xhash",
      );
      await expect(s.xhash.parse("a".repeat(42))).to.be.revertedWith(
        "XHASH: invalid xhash",
      );
    });

    it("Should return nameKeyOf for valid names", async () => {
      const s = await loadFixture(setup);

      expect(await s.xhash.nameKeyOf("alice")).to.equal(nameKey("alice"));
    });
  });

  describe("Fees", function () {
    it("Should claim fees to a recipient and to self", async () => {
      const s = await loadFixture(setup);

      await s.xhash
        .connect(s.user1)
        .register("alice", { value: REGISTRATION_FEE });
      expect(await s.xhash.getPendingFees(s.owner.address)).to.equal(OWNER_FEE);

      const initialRecipient = await ethers.provider.getBalance(
        s.user2.address,
      );

      await expect(s.xhash.connect(s.owner).claimFees(s.user2.address))
        .to.emit(s.xhash, "FeesClaimed")
        .withArgs(s.owner.address, s.user2.address, OWNER_FEE);

      expect(await s.xhash.getPendingFees(s.owner.address)).to.equal(0n);
      expect(await ethers.provider.getBalance(s.user2.address)).to.equal(
        initialRecipient + OWNER_FEE,
      );

      await s.xhash
        .connect(s.user2)
        .register("bob", { value: REGISTRATION_FEE });

      const ownerBalanceBefore = await ethers.provider.getBalance(
        s.owner.address,
      );
      const claimTx = await s.xhash.connect(s.owner).claimFeesToSelf();
      const claimReceipt = await claimTx.wait();
      const claimGas = claimReceipt!.gasUsed * claimReceipt!.gasPrice;

      expect(await ethers.provider.getBalance(s.owner.address)).to.equal(
        ownerBalanceBefore + OWNER_FEE - claimGas,
      );
    });

    it("Should revert claimFees for zero recipient or empty balance", async () => {
      const s = await loadFixture(setup);

      await expect(
        s.xhash.connect(s.owner).claimFees(ethers.ZeroAddress),
      ).to.be.revertedWith("XHASH: zero recipient");

      await expect(
        s.xhash.connect(s.owner).claimFeesToSelf(),
      ).to.be.revertedWith("XHASH: no fees to claim");
    });

    it("Should revert when fee transfer fails", async () => {
      const s = await loadFixture(setup);
      await s.xhash
        .connect(s.user1)
        .register("alice", { value: REGISTRATION_FEE });

      const revertingReceiver = await ethers.deployContract(
        "RevertingReceiver",
      );
      await revertingReceiver.waitForDeployment();

      await expect(
        s.xhash
          .connect(s.owner)
          .claimFees(await revertingReceiver.getAddress()),
      ).to.be.revertedWith("XHASH: fee transfer failed");
    });
  });

  describe("Ownership transfer", function () {
    it("Should transfer ownership via two-step process", async () => {
      const s = await loadFixture(setup);

      await expect(s.xhash.connect(s.owner).transferOwnership(s.user1.address))
        .to.emit(s.xhash, "OwnershipTransferStarted")
        .withArgs(s.owner.address, s.user1.address);

      expect(await s.xhash.pendingOwner()).to.equal(s.user1.address);
      expect(await s.xhash.owner()).to.equal(s.owner.address);

      await expect(s.xhash.connect(s.user1).acceptOwnership())
        .to.emit(s.xhash, "OwnershipTransferred")
        .withArgs(s.owner.address, s.user1.address);

      expect(await s.xhash.owner()).to.equal(s.user1.address);
      expect(await s.xhash.pendingOwner()).to.equal(ethers.ZeroAddress);
    });

    it("Should keep accrued fees with the old owner and credit new fees to the new owner", async () => {
      const s = await loadFixture(setup);

      await s.xhash
        .connect(s.user2)
        .register("alice", { value: REGISTRATION_FEE });
      expect(await s.xhash.getPendingFees(s.owner.address)).to.equal(OWNER_FEE);

      await s.xhash.connect(s.owner).transferOwnership(s.user1.address);
      await s.xhash.connect(s.user1).acceptOwnership();

      expect(await s.xhash.getPendingFees(s.owner.address)).to.equal(OWNER_FEE);
      expect(await s.xhash.getPendingFees(s.user1.address)).to.equal(0n);

      await s.xhash
        .connect(s.user3)
        .register("bob", { value: REGISTRATION_FEE });

      expect(await s.xhash.getPendingFees(s.owner.address)).to.equal(OWNER_FEE);
      expect(await s.xhash.getPendingFees(s.user1.address)).to.equal(OWNER_FEE);

      await expect(s.xhash.connect(s.owner).claimFeesToSelf())
        .to.emit(s.xhash, "FeesClaimed")
        .withArgs(s.owner.address, s.owner.address, OWNER_FEE);
    });

    it("Should revert when non-owner transfers or non-pending owner accepts", async () => {
      const s = await loadFixture(setup);

      await expect(
        s.xhash.connect(s.user1).transferOwnership(s.user2.address),
      ).to.be.revertedWithCustomError(s.xhash, "OwnableUnauthorizedAccount");

      await s.xhash.connect(s.owner).transferOwnership(s.user1.address);

      await expect(
        s.xhash.connect(s.user2).acceptOwnership(),
      ).to.be.revertedWithCustomError(s.xhash, "OwnableUnauthorizedAccount");
    });

    it("Should revert when renouncing ownership", async () => {
      const s = await loadFixture(setup);

      await expect(
        s.xhash.connect(s.owner).renounceOwnership(),
      ).to.be.revertedWith("XHASH: renounce disabled");
    });
  });

  describe("Contract self-registration", function () {
    it("Should register via SelfRegisteringContract constructor", async () => {
      const s = await loadFixture(setup);

      const selfRegistering = await ethers.deployContract(
        "SelfRegisteringContract",
        [await s.xhash.getAddress(), "self", true],
        { value: REGISTRATION_FEE },
      );
      await selfRegistering.waitForDeployment();

      const addr = await selfRegistering.getAddress();
      expect(await s.xhash.isRegistered(addr)).to.equal(true);
      expect(await s.xhash.xhashOf(addr)).to.equal("self#1");
    });

    it("Should register MockERC20A in constructor and MockERC20B via register()", async () => {
      const s = await loadFixture(setup);

      const tokenA = await ethers.deployContract(
        "MockERC20A",
        [
          "Token A",
          "TKA",
          await s.xhash.getAddress(),
          ethers.parseEther("1000"),
          true,
          "tokena",
        ],
        { value: REGISTRATION_FEE },
      );
      await tokenA.waitForDeployment();

      expect(await s.xhash.isRegistered(await tokenA.getAddress())).to.equal(
        true,
      );
      expect(await s.xhash.xhashOf(await tokenA.getAddress())).to.equal(
        "tokena#1",
      );

      const tokenB = await ethers.deployContract("MockERC20B", [
        "Token B",
        "TKB",
        await s.xhash.getAddress(),
        ethers.parseEther("1000"),
        "tokenb",
      ]);
      await tokenB.waitForDeployment();

      await tokenB.register({ value: REGISTRATION_FEE });
      expect(await s.xhash.isRegistered(await tokenB.getAddress())).to.equal(
        true,
      );
      expect(await s.xhash.xhashOf(await tokenB.getAddress())).to.equal(
        "tokenb#1",
      );
    });
  });
});
