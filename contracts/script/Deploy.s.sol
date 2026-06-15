// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface Vm {
    function envAddress(string calldata name) external returns (address);
    function envUint(string calldata name) external returns (uint256);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
    function serializeAddress(string calldata objectKey, string calldata valueKey, address value)
        external
        returns (string memory json);
    function serializeUint(string calldata objectKey, string calldata valueKey, uint256 value)
        external
        returns (string memory json);
    function writeJson(string calldata json, string calldata path) external;
}

abstract contract BaseScript {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
}

import { ProtectionVault } from "../src/ProtectionVault.sol";
import { ProtectionVaultHarness } from "../src/ProtectionVaultHarness.sol";

contract DeployVault is BaseScript {
    function run() external returns (ProtectionVault production, ProtectionVaultHarness harness) {
        address ownerAddress = vm.envAddress("OWNER_ADDRESS");
        address vaultAssetAddress = vm.envAddress("VAULT_ASSET_ADDRESS");
        address rateFeedAddress = vm.envAddress("RATE_FEED_ADDRESS");
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");

        vm.startBroadcast(deployerPrivateKey);
        production = new ProtectionVault(ownerAddress, vaultAssetAddress, rateFeedAddress);
        harness = new ProtectionVaultHarness(ownerAddress, vaultAssetAddress, rateFeedAddress);
        vm.stopBroadcast();

        string memory root = "obelisk";
        vm.serializeUint(root, "chainId", block.chainid);
        vm.serializeAddress(root, "owner", ownerAddress);
        vm.serializeAddress(root, "vaultAsset", vaultAssetAddress);
        vm.serializeAddress(root, "production", address(production));
        string memory json = vm.serializeAddress(root, "harness", address(harness));
        vm.writeJson(json, "./config/deployments.json");
    }
}
