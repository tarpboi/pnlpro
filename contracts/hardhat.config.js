require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// The deployer key comes from .env (gitignored). Never commit it or paste it anywhere.
const accounts = process.env.DEPLOYER_KEY ? [process.env.DEPLOYER_KEY] : [];

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 } } },
  networks: {
    amoy: { url: process.env.AMOY_RPC || "https://rpc-amoy.polygon.technology", chainId: 80002, accounts },
    polygon: { url: process.env.POLYGON_RPC || "https://polygon.drpc.org", chainId: 137, accounts },
  },
  etherscan: { apiKey: process.env.ETHERSCAN_API_KEY || "" },
};
