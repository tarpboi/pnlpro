// Deploys PnlEscrow. Run on your own machine with your own key:
//   DEPLOYER_KEY=0x...  TREASURY=0x...  OWNER=0x...  npx hardhat run scripts/deploy.js --network amoy
// OWNER can release or refund disputed orders (use a hardware wallet or Safe).
// TREASURY receives the platform fee.
const { ethers, network } = require("hardhat");

const USDC = {
  polygon: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", // native USDC (Circle)
  amoy: "0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582", // Circle test USDC (faucet.circle.com)
};

async function main() {
  const token = process.env.TOKEN || USDC[network.name];
  const treasury = process.env.TREASURY;
  const owner = process.env.OWNER;
  const fee = Number(process.env.FEE_BPS || 1500);
  if (!token || !ethers.isAddress(treasury || "") || !ethers.isAddress(owner || "")) {
    throw new Error("Set TREASURY and OWNER (and TOKEN for networks other than polygon/amoy).");
  }
  const [deployer] = await ethers.getSigners();
  console.log(`network ${network.name}, deployer ${deployer.address}`);
  console.log(`token ${token}, treasury ${treasury}, owner ${owner}, fee ${fee / 100}%`);
  const esc = await (await ethers.getContractFactory("PnlEscrow")).deploy(token, treasury, fee, owner);
  await esc.waitForDeployment();
  console.log(`\nPnlEscrow deployed: ${await esc.getAddress()}`);
  console.log("Send this address to be added to the site config.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
