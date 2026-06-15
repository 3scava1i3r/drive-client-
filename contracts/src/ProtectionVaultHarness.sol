// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import { ProtectionVault } from "./ProtectionVault.sol";

contract ProtectionVaultHarness is ProtectionVault {
    event SpendableDeltaGranted(uint256 delta, uint256 newTotal);
    event SpendableDeltaReset();

    uint256 public spendableDelta;

    constructor(address owner_, address vaultAsset_, address rateFeed_)
        ProtectionVault(owner_, vaultAsset_, rateFeed_)
    {}

    function grantSpendableDelta(uint256 delta) external onlyOwner {
        if (delta == 0) {
            revert ZeroAmount();
        }

        spendableDelta += delta;
        emit SpendableDeltaGranted(delta, spendableDelta);
    }

    function resetSpendableDelta() external onlyOwner {
        spendableDelta = 0;
        emit SpendableDeltaReset();
    }

    function _effectivePrincipalBaseline() internal view override returns (uint256) {
        uint256 baseline = principalBaseline;
        uint256 delta = spendableDelta;

        if (delta >= baseline) {
            return 0;
        }

        return baseline - delta;
    }
}
