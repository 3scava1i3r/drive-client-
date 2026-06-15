// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test, console} from "forge-std/Test.sol";
import {ProtectionVault} from "../src/ProtectionVault.sol";
import {ProtectionVaultHarness} from "../src/ProtectionVaultHarness.sol";
import {MockERC20} from "../src/test/MockERC20.sol";
import {MockRateFeed} from "../src/test/MockRateFeed.sol";

contract ProtectionVaultTest is Test {
    uint256 internal constant ONE = 1e18;

    address internal constant OWNER = address(0xA11CE);
    address internal constant AGENT = address(0xB0B);
    address internal constant RECIPIENT = address(0xCAFE);
    address internal constant OTHER = address(0xD00D);

    MockERC20 internal asset;
    MockRateFeed internal rateFeed;
    ProtectionVault internal vault;
    ProtectionVaultHarness internal harness;

    function setUp() public {
        asset = new MockERC20("Test Yield Asset", "TYA", 18);
        rateFeed = new MockRateFeed(18, int256(ONE));
        vault = new ProtectionVault(OWNER, address(asset), address(rateFeed));
        harness = new ProtectionVaultHarness(OWNER, address(asset), address(rateFeed));

        asset.mint(OWNER, 100 * ONE);

        vm.prank(OWNER);
        vault.setAgent(AGENT);
        vm.prank(OWNER);
        harness.setAgent(AGENT);

        vm.prank(OWNER);
        vault.setRecipientWhitelist(RECIPIENT, true);
        vm.prank(OWNER);
        harness.setRecipientWhitelist(RECIPIENT, true);

        vm.prank(OWNER);
        vault.setPerTxCap(100 * ONE);
        vm.prank(OWNER);
        harness.setPerTxCap(100 * ONE);
    }

    function testDepositUpdatesPrincipalBaselineByValue() public {
        rateFeed.setAnswer(1_200_000_000_000_000_000);
        _deposit(address(vault), 2 * ONE);

        assertEq(vault.principalBaseline(), 2_400_000_000_000_000_000, "baseline should use asset value");
        assertEq(vault.getClaimableAmount(), 0, "claimable should start at zero");
    }

    function testClaimableIsZeroWhenRateIsUnchanged() public {
        _deposit(address(vault), 10 * ONE);

        assertEq(vault.principalBaseline(), 10 * ONE, "baseline should equal deposited value at 1:1");
        assertEq(vault.getClaimableAmount(), 0, "unchanged rate should not create claimable amount");
    }

    function testClaimableTracksRateIncrease() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_100_000_000_000_000_000);

        uint256 expected = _assetFromBase(ONE);
        assertEq(vault.getClaimableAmount(), expected, "claimable should be value delta converted back to asset");
    }

    function testOwnerCanWithdrawPrincipalAndReduceBaselineAtCurrentRate() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_200_000_000_000_000_000);

        uint256 withdrawnAmount = 2 * ONE;
        uint256 withdrawnValue = _baseValue(withdrawnAmount);
        uint256 baselineBefore = vault.principalBaseline();

        vm.prank(OWNER);
        vault.withdrawPrincipal(withdrawnAmount, OTHER);

        assertEq(asset.balanceOf(OTHER), withdrawnAmount, "recipient should receive withdrawn principal");
        assertEq(
            vault.principalBaseline(),
            baselineBefore - withdrawnValue,
            "baseline should fall by the withdrawn value at the current rate"
        );
        assertTrue(
            vault.getCurrentPositionValue() >= vault.principalBaseline(),
            "remaining position value should still cover the reduced baseline"
        );
    }

    function testWithdrawPrincipalRevertsForUnauthorizedOwner() public {
        _deposit(address(vault), 10 * ONE);

        vm.expectRevert(ProtectionVault.UnauthorizedOwner.selector);
        vm.prank(OTHER);
        vault.withdrawPrincipal(ONE, OWNER);
    }

    function testWithdrawPrincipalRevertsWhenWithdrawnValueExceedsBaseline() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(2 * int256(ONE));

        uint256 withdrawnAmount = 6 * ONE;
        uint256 withdrawnValue = _baseValue(withdrawnAmount);
        vm.expectRevert(
            abi.encodeWithSelector(
                ProtectionVault.AmountExceedsPrincipalBaseline.selector,
                withdrawnValue,
                vault.principalBaseline()
            )
        );
        vm.prank(OWNER);
        vault.withdrawPrincipal(withdrawnAmount, OWNER);
    }

    function testClaimRevertsForUnauthorizedAgent() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_100_000_000_000_000_000);

        vm.prank(OTHER);
        (bool ok,) =
            address(vault).call(abi.encodeWithSelector(vault.claim.selector, vault.getClaimableAmount(), RECIPIENT));
        assertFalse(ok, "unauthorized caller should revert");
    }

    function testClaimRevertsForNonWhitelistedRecipient() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_100_000_000_000_000_000);

        vm.prank(AGENT);
        (bool ok,) =
            address(vault).call(abi.encodeWithSelector(vault.claim.selector, vault.getClaimableAmount(), OTHER));
        assertFalse(ok, "non-whitelisted recipient should revert");
    }

    function testClaimRevertsWhenAmountExceedsCap() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_200_000_000_000_000_000);

        uint256 claimableBefore = vault.getClaimableAmount();
        vm.prank(OWNER);
        vault.setPerTxCap(claimableBefore - 1);

        vm.expectRevert(
            abi.encodeWithSelector(
                ProtectionVault.AmountExceedsPerTxCap.selector,
                claimableBefore,
                claimableBefore - 1
            )
        );
        vm.prank(AGENT);
        vault.claim(claimableBefore, RECIPIENT);
    }

    function testClaimRevertsWhenAmountExceedsClaimable() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_100_000_000_000_000_000);

        uint256 claimableBefore = vault.getClaimableAmount();
        vm.expectRevert(
            abi.encodeWithSelector(
                ProtectionVault.AmountExceedsClaimable.selector,
                claimableBefore + 1,
                claimableBefore
            )
        );
        vm.prank(AGENT);
        vault.claim(claimableBefore + 1, RECIPIENT);
    }

    function testSuccessfulClaimPreservesInvariant() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_100_000_000_000_000_000);

        uint256 claimableBefore = vault.getClaimableAmount();
        vm.prank(AGENT);
        vault.claim(claimableBefore, RECIPIENT);
        uint256 claimableAfter = vault.getClaimableAmount();

        assertEq(asset.balanceOf(RECIPIENT), claimableBefore, "recipient should receive claimed asset");
        assertEq(claimableAfter, 0, "claiming the full amount should zero out claimable value");
        assertTrue(
            vault.getCurrentPositionValue() >= vault.principalBaseline(),
            "remaining position value must stay above the principal baseline"
        );
    }

    function testHarnessGrantCreatesClaimableWithoutRateMove() public {
        _deposit(address(harness), 10 * ONE);

        vm.prank(OWNER);
        harness.grantSpendableDelta(2 * ONE);

        uint256 claimableBefore = harness.getClaimableAmount();
        vm.prank(AGENT);
        harness.claim(claimableBefore, RECIPIENT);
        uint256 claimableAfter = harness.getClaimableAmount();

        assertEq(harness.spendableDelta(), 2 * ONE, "harness delta should be observable");
        assertEq(claimableBefore, 2 * ONE, "harness delta should create claimable amount at 1:1 rate");
        assertEq(claimableAfter, 0, "full harness claim should consume the spendable delta");
    }

    function testHarnessResetClearsSpendableDelta() public {
        _deposit(address(harness), 10 * ONE);

        vm.prank(OWNER);
        harness.grantSpendableDelta(2 * ONE);
        assertEq(harness.getClaimableAmount(), 2 * ONE, "grant should create claimable amount");

        vm.prank(OWNER);
        harness.resetSpendableDelta();

        assertEq(harness.spendableDelta(), 0, "reset should clear the stored harness delta");
        assertEq(harness.getClaimableAmount(), 0, "reset should clear harness claimability");
    }

    function testHarnessWithdrawPrincipalPreservesExplicitSpendableDelta() public {
        _deposit(address(harness), 10 * ONE);

        vm.prank(OWNER);
        harness.grantSpendableDelta(2 * ONE);

        vm.prank(OWNER);
        harness.withdrawPrincipal(4 * ONE, OTHER);

        assertEq(harness.principalBaseline(), 6 * ONE, "principal baseline should fall with the withdrawn value");
        assertEq(harness.getEffectivePrincipalBaseline(), 4 * ONE, "effective baseline should still reflect the harness delta");
        assertEq(harness.getClaimableAmount(), 2 * ONE, "withdrawing principal should not erase the explicit harness spendable delta");
    }

    function testVaultDoesNotExposeHarnessFunction() public {
        (bool ok,) = address(vault).call(abi.encodeWithSignature("grantSpendableDelta(uint256)", ONE));
        assertFalse(ok, "vault contract must not expose harness-only functions");

        (bool resetOk,) = address(vault).call(abi.encodeWithSignature("resetSpendableDelta()"));
        assertFalse(resetOk, "vault contract must not expose harness-only reset functions");
    }

    function testPartialClaimLeavesRemainder() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(1_100_000_000_000_000_000);

        uint256 fullClaimable = vault.getClaimableAmount();
        uint256 half = fullClaimable / 2;
        vm.prank(AGENT);
        vault.claim(half, RECIPIENT);

        uint256 remaining = vault.getClaimableAmount();
        assertTrue(remaining > 0, "partial claim should leave remaining claimable");
        assertEq(asset.balanceOf(RECIPIENT), half, "recipient should receive half");
        assertTrue(
            vault.getCurrentPositionValue() >= vault.principalBaseline(),
            "principal baseline must remain protected after partial claim"
        );
    }

    function testMultipleDepositsAtDifferentRates() public {
        _deposit(address(vault), 5 * ONE);
        uint256 baselineAfterFirst = vault.principalBaseline();
        assertEq(baselineAfterFirst, 5 * ONE, "first deposit at 1:1 rate");

        rateFeed.setAnswer(1_200_000_000_000_000_000);
        asset.mint(OWNER, 5 * ONE);
        _deposit(address(vault), 5 * ONE);

        // Second deposit: 5 asset at 1.2 rate = 6e18 base value. Total baseline = 5e18 + 6e18 = 11e18.
        uint256 expectedBaseline = 5 * ONE + _baseValue(5 * ONE);
        assertEq(vault.principalBaseline(), expectedBaseline, "cumulative baseline should reflect both rates");
    }

    function testClaimableIsZeroWhenRateDecreases() public {
        _deposit(address(vault), 10 * ONE);
        rateFeed.setAnswer(900_000_000_000_000_000);

        assertEq(vault.getClaimableAmount(), 0, "rate decrease must not create claimable amount");
        assertTrue(
            vault.getCurrentPositionValue() < vault.principalBaseline(),
            "current value should be below baseline when rate drops"
        );
    }

    function testRateReadsRevertWhenFeedIsStale() public {
        uint256 feedUpdatedAt = block.timestamp;
        uint256 staleTimestamp = block.timestamp + vault.MAX_RATE_AGE() + 1;
        vm.warp(staleTimestamp);

        vm.expectRevert(
            abi.encodeWithSelector(ProtectionVault.StaleRateFeed.selector, feedUpdatedAt, staleTimestamp)
        );
        vault.getCurrentPositionValue();
    }

    function testWithdrawPrincipalRevertsWhenFeedIsStale() public {
        _deposit(address(vault), 10 * ONE);
        uint256 feedUpdatedAt = block.timestamp;
        uint256 staleTimestamp = block.timestamp + vault.MAX_RATE_AGE() + 1;
        vm.warp(staleTimestamp);

        vm.expectRevert(
            abi.encodeWithSelector(ProtectionVault.StaleRateFeed.selector, feedUpdatedAt, staleTimestamp)
        );
        vm.prank(OWNER);
        vault.withdrawPrincipal(ONE, OWNER);
    }

    function testHarnessDeltaExceedingBaselineUnlocksFullBalance() public {
        _deposit(address(harness), 10 * ONE);

        vm.prank(OWNER);
        harness.grantSpendableDelta(20 * ONE);

        assertEq(harness.getEffectivePrincipalBaseline(), 0, "effective baseline should be zero when delta exceeds baseline");
        uint256 claimable = harness.getClaimableAmount();
        uint256 vaultBalance = asset.balanceOf(address(harness));
        assertEq(claimable, vaultBalance, "full vault balance should be claimable when delta exceeds baseline");
    }

    function testHarnessDeltaEqualToBaselineBoundary() public {
        _deposit(address(harness), 10 * ONE);

        vm.prank(OWNER);
        harness.grantSpendableDelta(10 * ONE);

        assertEq(harness.getEffectivePrincipalBaseline(), 0, "effective baseline should be zero when delta equals baseline");
        uint256 claimable = harness.getClaimableAmount();
        uint256 vaultBalance = asset.balanceOf(address(harness));
        assertEq(claimable, vaultBalance, "full vault balance should be claimable at boundary");
    }

    function _deposit(address vault_, uint256 amount) internal {
        vm.prank(OWNER);
        asset.approve(vault_, amount);

        if (vault_ == address(vault)) {
            vm.prank(OWNER);
            vault.deposit(amount);
            return;
        }

        vm.prank(OWNER);
        harness.deposit(amount);
    }

    function _baseValue(uint256 assetAmount) internal view returns (uint256) {
        (, int256 ans,,,) = rateFeed.latestRoundData();
        return (assetAmount * uint256(ans)) / ONE;
    }

    function _assetFromBase(uint256 baseValue) internal view returns (uint256) {
        (, int256 ans,,,) = rateFeed.latestRoundData();
        return (baseValue * ONE) / uint256(ans);
    }
}
