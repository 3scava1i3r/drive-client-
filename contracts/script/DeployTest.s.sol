// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import { Script, console2 } from "forge-std/Script.sol";
import { MockERC20 } from "../src/test/MockERC20.sol";
import { MockRateFeed } from "../src/test/MockRateFeed.sol";
import { ProtectionVault } from "../src/ProtectionVault.sol";
import { ProtectionVaultHarness } from "../src/ProtectionVaultHarness.sol";

contract DeployTest is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);

        MockERC20 asset = new MockERC20("Test Yield Asset", "TYA", 18);
        MockRateFeed feed = new MockRateFeed(18, 1e18);
        asset.mint(deployer, 100_000e18);

        ProtectionVault vault = new ProtectionVault(deployer, address(asset), address(feed));
        ProtectionVaultHarness harness = new ProtectionVaultHarness(deployer, address(asset), address(feed));

        vault.setAgent(deployer);
        vault.setRecipientWhitelist(deployer, true);
        vault.setPerTxCap(1000e18);
        harness.setAgent(deployer);
        harness.setRecipientWhitelist(deployer, true);
        harness.setPerTxCap(1000e18);

        vm.stopBroadcast();

        console2.log("MockAsset:", address(asset));
        console2.log("MockFeed:", address(feed));
        console2.log("Vault:", address(vault));
        console2.log("Harness:", address(harness));
    }
}
