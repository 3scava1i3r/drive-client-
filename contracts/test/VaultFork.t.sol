// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {ProtectionVault} from "../src/ProtectionVault.sol";

interface IERC20Like {
    function balanceOf(address account) external view returns (uint256);
}

interface IAggregatorLike {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

contract VaultForkTest is Test {
    bool internal forkEnabled;
    address internal mntAddress;
    address internal rateFeedAddress;
    ProtectionVault internal vault;

    function setUp() public {
        string memory rpcUrl = vm.envOr("MANTLE_RPC_URL", string(""));
        if (bytes(rpcUrl).length == 0) {
            return;
        }

        forkEnabled = true;
        vm.createSelectFork(rpcUrl);

        // MNT on Mantle mainnet
        mntAddress = address(0xDeadDeAddeAddEAddeadDEaDDEAdDeaDDeAD0000);
        // ETH/USD Chainlink feed on Mantle mainnet (for testing the oracle interface)
        rateFeedAddress = address(0x5bc7Cf88EB131DB18b5d7930e793095140799aD5);

        vault = new ProtectionVault(address(this), mntAddress, rateFeedAddress);
    }

    function testForkReadsLiveTokenBalanceShape() public view {
        if (!forkEnabled) return;

        uint256 balance = IERC20Like(mntAddress).balanceOf(address(vault));
        assertEq(balance, 0, "fresh vault should start empty on fork");
    }

    function testForkCurrentValueIsZeroForEmptyVault() public view {
        if (!forkEnabled) return;

        assertEq(vault.getCurrentPositionValue(), 0, "empty forked vault should have zero position value");
    }

    function testForkReadsLiveRateFeed() public view {
        if (!forkEnabled) return;

        (, int256 answer,, uint256 updatedAt,) = IAggregatorLike(rateFeedAddress).latestRoundData();
        assertTrue(answer > 0, "live rate feed should return a positive answer");
        assertTrue(updatedAt > 0, "live rate feed should have a timestamp");
        assertTrue(block.timestamp - updatedAt <= vault.MAX_RATE_AGE(), "live rate feed should be fresh enough");
    }
}
