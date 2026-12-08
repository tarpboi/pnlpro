// Runs only with FORK=1: the escrow against the real native USDC contract on a
// local fork of Polygon mainnet. No real funds move.
const { expect } = require("chai");
const { ethers, network } = require("hardhat");

const USDC = "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359";
const AAVE_AUSDC = "0xA4D94019934D8333Ef880ABFFbF2FDd611C762BD"; // holds lots of native USDC

(process.env.FORK ? describe : describe.skip)("PnlEscrow on a Polygon fork (real USDC)", function () {
  this.timeout(180000);
  it("pay -> release splits real USDC 85/15", async () => {
    await network.provider.request({ method: "hardhat_reset", params: [{ forking: { jsonRpcUrl: process.env.POLYGON_RPC || "https://polygon.drpc.org" } }] });
    const [owner, treasury, buyer, seller] = await ethers.getSigners();
    const usdc = await ethers.getContractAt("IERC20", USDC);
    await network.provider.request({ method: "hardhat_impersonateAccount", params: [AAVE_AUSDC] });
    await network.provider.send("hardhat_setBalance", [AAVE_AUSDC, "0x56BC75E2D63100000"]);
    const whale = await ethers.getSigner(AAVE_AUSDC);
    await usdc.connect(whale).transfer(buyer.address, 250_000000n);

    const esc = await (await ethers.getContractFactory("PnlEscrow")).deploy(USDC, treasury.address, 1500, owner.address);
    const order = "0x" + "b8b8b8b800004000800000000000000008".padStart(64, "0");
    await usdc.connect(buyer).approve(esc, 200_000000n);
    await esc.connect(buyer).pay(order, seller.address, 200_000000n);
    expect(await usdc.balanceOf(esc)).to.equal(200_000000n);
    await esc.connect(buyer).release(buyer.address, order);
    expect(await usdc.balanceOf(seller.address)).to.equal(170_000000n);
    expect(await usdc.balanceOf(treasury.address)).to.equal(30_000000n);
  });
});
