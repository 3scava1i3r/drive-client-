// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";

contract FindSlotTest is Test {
    address constant usdc = 0x09Bc4E0D864854c6aFB6eB9A9cdF58aC190D0dF9;
    address constant deployer = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;
    address constant masterMinter = 0x09734bB3980906Bb217305EA6Bd34256feEAB105;

    function test_findSlot() public {
        string memory rpcUrl = vm.envOr("MANTLE_RPC_URL", string(""));
        vm.assume(bytes(rpcUrl).length > 0);
        vm.createSelectFork(rpcUrl);

        // Impersonate masterMinter to mint 1000 USDC
        vm.prank(masterMinter);
        (bool configOk,) = usdc.call(abi.encodeWithSignature("configureMinter(address,uint256)", deployer, type(uint256).max));
        assertTrue(configOk);

        vm.prank(deployer);
        (bool mintOk,) = usdc.call(abi.encodeWithSignature("mint(address,uint256)", deployer, 1000 * 10**6));
        assertTrue(mintOk);

        // Check balance
        (bool balRes, bytes memory balData) = usdc.staticcall(abi.encodeWithSignature("balanceOf(address)", deployer));
        uint256 balance = abi.decode(balData, (uint256));
        assertEq(balance, 1000 * 10**6);

        // Probe storage slots to find where balance is stored
        // For OpenZeppelin ERC20: _balances at slot 0
        bytes32 slot0 = keccak256(abi.encode(deployer, uint256(0)));
        uint256 val0 = uint256(vm.load(usdc, slot0));
        emit log_named_uint("Slot 0 balance", val0);

        // Try slot 1-20
        for (uint256 i = 1; i <= 20; i++) {
            bytes32 slotKey = keccak256(abi.encode(deployer, i));
            uint256 val = uint256(vm.load(usdc, slotKey));
            if (val == balance) {
                emit log_named_uint("Found at slot index", i);
                emit log_named_uint("Storage value", val);
            }
        }

        // Also check: maybe it's slot 0 but with non-standard encoding
        // Try keccak256(abi.encode(uint256(0), deployer)) - solc <0.5.0 style
        bytes32 slot0_old = keccak256(abi.encode(uint256(0), deployer));
        if (uint256(vm.load(usdc, slot0_old)) == balance) {
            emit log_string("Found at slot 0 (old-style)");
        }

        // Try Solady-style: keccak256(deployer, 0)
        bytes32 slot_solady = keccak256(abi.encode(deployer, uint256(0)));
        emit log_named_uint("Solady slot", uint256(vm.load(usdc, slot_solady)));
    }
}
