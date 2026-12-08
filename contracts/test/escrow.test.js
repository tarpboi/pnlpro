const { expect } = require("chai");
const { ethers } = require("hardhat");

const USDC = (n) => ethers.parseUnits(String(n), 6);
const oid = (uuid) => "0x" + uuid.replace(/-/g, "").padStart(64, "0");
const ORDER = oid("b8b8b8b8-0000-4000-8000-000000000008");

describe("PnlEscrow", () => {
  let usdc, esc, owner, treasury, buyer, seller, stranger;

  beforeEach(async () => {
    [owner, treasury, buyer, seller, stranger] = await ethers.getSigners();
    usdc = await (await ethers.getContractFactory("MockUSDC")).deploy();
    esc = await (await ethers.getContractFactory("PnlEscrow")).deploy(usdc, treasury.address, 1500, owner.address);
    await usdc.mint(buyer.address, USDC(1000));
    await usdc.connect(buyer).approve(esc, USDC(1000));
  });

  const pay = (amt = 100) => esc.connect(buyer).pay(ORDER, seller.address, USDC(amt));

  it("holds the payment and records the deal", async () => {
    await expect(pay()).to.emit(esc, "Funded");
    expect(await usdc.balanceOf(esc)).to.equal(USDC(100));
    const d = await esc.getDeal(buyer.address, ORDER);
    expect(d.seller).to.equal(seller.address);
    expect(d.amount).to.equal(USDC(100));
    expect(d.feeBps).to.equal(1500);
    expect(d.status).to.equal(1n);
    expect(await esc.locked()).to.equal(USDC(100));
  });

  it("buyer release pays 85% to the seller and 15% to the treasury", async () => {
    await pay();
    await expect(esc.connect(buyer).release(buyer.address, ORDER)).to.emit(esc, "Released").withArgs(anyKey(), ORDER, buyer.address, USDC(85), USDC(15));
    expect(await usdc.balanceOf(seller)).to.equal(USDC(85));
    expect(await usdc.balanceOf(treasury)).to.equal(USDC(15));
    expect(await usdc.balanceOf(esc)).to.equal(0n);
    expect(await esc.locked()).to.equal(0n);
  });

  it("owner can release; seller and strangers cannot", async () => {
    await pay();
    await expect(esc.connect(seller).release(buyer.address, ORDER)).to.be.revertedWithCustomError(esc, "NotAllowed");
    await expect(esc.connect(stranger).release(buyer.address, ORDER)).to.be.revertedWithCustomError(esc, "NotAllowed");
    await esc.connect(owner).release(buyer.address, ORDER);
    expect(await usdc.balanceOf(seller)).to.equal(USDC(85));
  });

  it("owner or seller can refund; buyer and strangers cannot", async () => {
    await pay();
    await expect(esc.connect(buyer).refund(buyer.address, ORDER)).to.be.revertedWithCustomError(esc, "NotAllowed");
    await expect(esc.connect(stranger).refund(buyer.address, ORDER)).to.be.revertedWithCustomError(esc, "NotAllowed");
    await esc.connect(seller).refund(buyer.address, ORDER);
    expect(await usdc.balanceOf(buyer)).to.equal(USDC(1000));
    expect(await esc.locked()).to.equal(0n);
  });

  it("a deal settles only once", async () => {
    await pay();
    await esc.connect(buyer).release(buyer.address, ORDER);
    await expect(esc.connect(owner).refund(buyer.address, ORDER)).to.be.revertedWithCustomError(esc, "NotFunded");
    await expect(esc.connect(buyer).release(buyer.address, ORDER)).to.be.revertedWithCustomError(esc, "NotFunded");
    await expect(pay()).to.be.revertedWithCustomError(esc, "DealExists");
  });

  it("someone else paying the same order id does not block the buyer", async () => {
    await usdc.mint(stranger.address, USDC(1));
    await usdc.connect(stranger).approve(esc, USDC(1));
    await esc.connect(stranger).pay(ORDER, stranger.address === seller.address ? owner.address : seller.address, USDC(1));
    await expect(pay()).to.emit(esc, "Funded");
    expect((await esc.getDeal(buyer.address, ORDER)).amount).to.equal(USDC(100));
  });

  it("fee changes apply only to new deals", async () => {
    await pay();
    await esc.connect(owner).setFee(3000);
    await esc.connect(buyer).release(buyer.address, ORDER);
    expect(await usdc.balanceOf(treasury)).to.equal(USDC(15));
  });

  it("rejects bad input and caps the fee", async () => {
    await expect(esc.connect(buyer).pay(ethers.ZeroHash, seller.address, USDC(1))).to.be.revertedWithCustomError(esc, "BadInput");
    await expect(esc.connect(buyer).pay(ORDER, ethers.ZeroAddress, USDC(1))).to.be.revertedWithCustomError(esc, "BadInput");
    await expect(esc.connect(buyer).pay(ORDER, buyer.address, USDC(1))).to.be.revertedWithCustomError(esc, "BadInput");
    await expect(esc.connect(buyer).pay(ORDER, seller.address, 0)).to.be.revertedWithCustomError(esc, "BadInput");
    await expect(esc.connect(owner).setFee(3001)).to.be.revertedWithCustomError(esc, "BadInput");
    await expect(esc.connect(stranger).setFee(100)).to.be.revertedWithCustomError(esc, "OwnableUnauthorizedAccount");
  });

  it("pause stops new payments but never release or refund", async () => {
    await pay();
    await esc.connect(owner).setPaused(true);
    await expect(esc.connect(buyer).pay(oid("11111111-0000-4000-8000-000000000001"), seller.address, USDC(1))).to.be.revertedWithCustomError(esc, "Paused");
    await esc.connect(buyer).release(buyer.address, ORDER);
    expect(await usdc.balanceOf(seller)).to.equal(USDC(85));
  });

  it("owner cannot rescue escrowed funds, only stray tokens", async () => {
    await pay();
    await usdc.mint(esc, USDC(5)); // sent by mistake
    await expect(esc.connect(owner).rescue(usdc, owner.address, USDC(6))).to.be.revertedWithCustomError(esc, "NotAllowed");
    await esc.connect(owner).rescue(usdc, owner.address, USDC(5));
    expect(await usdc.balanceOf(esc)).to.equal(USDC(100));
    await esc.connect(buyer).release(buyer.address, ORDER);
  });

  it("refuses fee-on-transfer tokens", async () => {
    const fee = await (await ethers.getContractFactory("FeeToken")).deploy();
    const e2 = await (await ethers.getContractFactory("PnlEscrow")).deploy(fee, treasury.address, 1500, owner.address);
    await fee.mint(buyer.address, 1000n);
    await fee.connect(buyer).approve(e2, 1000n);
    await expect(e2.connect(buyer).pay(ORDER, seller.address, 1000n)).to.be.revertedWithCustomError(e2, "FeeOnTransfer");
  });

  it("ownership moves only in two steps", async () => {
    await esc.connect(owner).transferOwnership(stranger.address);
    expect(await esc.owner()).to.equal(owner.address);
    await esc.connect(stranger).acceptOwnership();
    expect(await esc.owner()).to.equal(stranger.address);
  });
});

function anyKey() {
  return (v) => typeof v === "string" && v.length === 66;
}
