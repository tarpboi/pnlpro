// Dev check: deploy a mock USDC + escrow on a local hardhat node (port 8547)
// and print the addresses for scripts that exercise the site's ABIs.
const { ethers } = require("hardhat");
async function main() {
  const [owner, treasury] = await ethers.getSigners();
  const usdc = await (await ethers.getContractFactory("MockUSDC")).deploy();
  const esc = await (await ethers.getContractFactory("PnlEscrow")).deploy(usdc, treasury.address, 1500, owner.address);
  console.log(JSON.stringify({ usdc: await usdc.getAddress(), escrow: await esc.getAddress(), treasury: treasury.address }));
}
main();
