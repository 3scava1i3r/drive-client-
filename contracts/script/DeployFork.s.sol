// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import { Script, console2 } from "forge-std/Script.sol";
import { ProtectionVaultHarness } from "../src/ProtectionVaultHarness.sol";

// Simple ERC20 for fork deployment
contract SimpleUSDC {
    string  public name     = "USD Coin";
    string  public symbol   = "USDC";
    uint8   public decimals = 6;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    uint256 public totalSupply;
    address public masterMinter;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor() {
        masterMinter = msg.sender;
    }

    function configureMinter(address minter, uint256) external {
        require(msg.sender == masterMinter, "not master minter");
    }

    function mint(address to, uint256 amount) external {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        require(balanceOf[from] >= amount, "balance");
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
        return true;
    }
}

contract DeployFork is Script {
    function run() external {
        address deployer = vm.envAddress("DEPLOYER_ADDRESS");
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address agentAddress = vm.envOr("AGENT_ADDRESS", deployer);

        address feed = 0x22b422CECb0D4Bd5afF3EA999b048FA17F5263bD;

        // Fund deployer with native MNT for gas
        vm.deal(deployer, 10e18);

        uint256 depositAmount = 100_000 * 10**6;

        vm.startBroadcast(deployerPrivateKey);

        SimpleUSDC usdc = new SimpleUSDC();
        usdc.mint(deployer, depositAmount);

        ProtectionVaultHarness vault = new ProtectionVaultHarness(deployer, address(usdc), feed);

        usdc.approve(address(vault), depositAmount);
        vault.deposit(depositAmount);
        vault.setAgent(agentAddress);
        vault.setRecipientWhitelist(agentAddress, true);
        vault.setPerTxCap(10_000 * 10**6);

        vm.stopBroadcast();

        // Simulate yield by minting more USDC directly to vault
        usdc.mint(address(vault), 2_000 * 10**6);

        console2.log("USDC:", address(usdc));
        console2.log("Feed:", feed);
        console2.log("Vault:", address(vault));
    }
}
