// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title PnL Profit marketplace escrow
/// @notice Holds a buyer's USDC for one order until the buyer accepts the
///         delivery. On release, the seller receives the amount minus the
///         platform fee and the treasury receives the fee. Nobody, including
///         the owner, can send escrowed funds anywhere except to that order's
///         seller and treasury (release) or back to its buyer (refund).
/// @dev    Deals are keyed by keccak256(buyer, orderId), so a third party
///         who sees an order id in the mempool cannot block it.
contract PnlEscrow is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status { None, Funded, Released, Refunded }

    struct Deal {
        address seller;
        uint96 amount;   // token units (USDC has 6 decimals)
        uint16 feeBps;   // fee fixed when the buyer pays
        Status status;
    }

    uint16 public constant MAX_FEE_BPS = 3000; // 30% hard cap

    IERC20 public immutable token;
    address public treasury;
    uint16 public feeBps;
    bool public paused;           // stops new payments only; release/refund always work
    uint256 public locked;        // total funded and not yet released or refunded

    mapping(bytes32 => Deal) public deals;

    event Funded(bytes32 indexed key, bytes32 indexed orderId, address indexed buyer, address seller, uint256 amount, uint16 feeBps);
    event Released(bytes32 indexed key, bytes32 indexed orderId, address indexed by, uint256 toSeller, uint256 fee);
    event Refunded(bytes32 indexed key, bytes32 indexed orderId, address indexed by, uint256 amount);
    event FeeChanged(uint16 feeBps);
    event TreasuryChanged(address treasury);
    event PausedChanged(bool paused);

    error Paused();
    error BadInput();
    error DealExists();
    error NotFunded();
    error NotAllowed();
    error FeeOnTransfer();

    constructor(IERC20 token_, address treasury_, uint16 feeBps_, address owner_) Ownable(owner_) {
        if (address(token_) == address(0) || treasury_ == address(0) || feeBps_ > MAX_FEE_BPS) revert BadInput();
        token = token_;
        treasury = treasury_;
        feeBps = feeBps_;
    }

    function dealKey(address buyer, bytes32 orderId) public pure returns (bytes32) {
        return keccak256(abi.encode(buyer, orderId));
    }

    function getDeal(address buyer, bytes32 orderId) external view returns (Deal memory) {
        return deals[dealKey(buyer, orderId)];
    }

    /// @notice Pay for an order. The caller must have approved `amount` first.
    function pay(bytes32 orderId, address seller, uint256 amount) external nonReentrant {
        if (paused) revert Paused();
        if (orderId == bytes32(0) || seller == address(0) || seller == msg.sender || amount == 0 || amount > type(uint96).max) {
            revert BadInput();
        }
        bytes32 key = dealKey(msg.sender, orderId);
        if (deals[key].status != Status.None) revert DealExists();

        deals[key] = Deal(seller, uint96(amount), feeBps, Status.Funded);
        locked += amount;

        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        if (token.balanceOf(address(this)) - before != amount) revert FeeOnTransfer();

        emit Funded(key, orderId, msg.sender, seller, amount, feeBps);
    }

    /// @notice Pay the seller. Called by the buyer (accepting the delivery) or by the owner (dispute resolution).
    function release(address buyer, bytes32 orderId) external nonReentrant {
        bytes32 key = dealKey(buyer, orderId);
        Deal storage d = deals[key];
        if (d.status != Status.Funded) revert NotFunded();
        if (msg.sender != buyer && msg.sender != owner()) revert NotAllowed();

        d.status = Status.Released;
        uint256 amount = d.amount;
        locked -= amount;
        uint256 fee = (amount * d.feeBps) / 10_000;
        token.safeTransfer(d.seller, amount - fee);
        if (fee > 0) token.safeTransfer(treasury, fee);

        emit Released(key, orderId, msg.sender, amount - fee, fee);
    }

    /// @notice Return the full amount to the buyer. Called by the seller (voluntarily) or by the owner.
    function refund(address buyer, bytes32 orderId) external nonReentrant {
        bytes32 key = dealKey(buyer, orderId);
        Deal storage d = deals[key];
        if (d.status != Status.Funded) revert NotFunded();
        if (msg.sender != d.seller && msg.sender != owner()) revert NotAllowed();

        d.status = Status.Refunded;
        uint256 amount = d.amount;
        locked -= amount;
        token.safeTransfer(buyer, amount);

        emit Refunded(key, orderId, msg.sender, amount);
    }

    // ---- owner settings (never touch funded deals) ----

    function setFee(uint16 feeBps_) external onlyOwner {
        if (feeBps_ > MAX_FEE_BPS) revert BadInput();
        feeBps = feeBps_;
        emit FeeChanged(feeBps_);
    }

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert BadInput();
        treasury = treasury_;
        emit TreasuryChanged(treasury_);
    }

    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit PausedChanged(paused_);
    }

    /// @notice Recover tokens sent here by mistake (not through pay). Escrowed funds cannot be taken.
    function rescue(IERC20 other, address to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert BadInput();
        if (address(other) == address(token) && amount > token.balanceOf(address(this)) - locked) revert NotAllowed();
        other.safeTransfer(to, amount);
    }
}
