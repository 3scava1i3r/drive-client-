// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";

contract PikePerpsForkTest is Test {
    bool internal forkEnabled;

    // PikePerps mainnet address
    address constant PIKEPERPS_TRADING = 0x6b9bb36519538e0C073894E964E90172E1c0B41F;

    function setUp() public {
        string memory rpcUrl = vm.envOr("MANTLE_RPC_URL", string(""));
        if (bytes(rpcUrl).length == 0) {
            return;
        }

        forkEnabled = true;
        vm.createSelectFork(rpcUrl);
    }

    function testForkPikePerpsContractExists() public {
        if (!forkEnabled) return;

        uint256 codeSize;
        assembly {
            codeSize := extcodesize(PIKEPERPS_TRADING)
        }
        assertTrue(codeSize > 0, "PikePerps should have code on mainnet fork");
    }

    function testForkPikePerpsEmptyPositions() public {
        if (!forkEnabled) return;

        (bool success,) = PIKEPERPS_TRADING.call(abi.encodeWithSignature("getPositions(address)", address(this)));
        assertTrue(success, "getPositions call should succeed");
    }
}
