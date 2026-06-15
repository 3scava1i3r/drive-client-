// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

contract MockRateFeed {
    uint8 public decimals;
    int256 private latestAnswer;
    uint256 private latestTimestamp;
    uint80 private latestRound;

    constructor(uint8 decimals_, int256 initialAnswer) {
        decimals = decimals_;
        latestAnswer = initialAnswer;
        latestTimestamp = block.timestamp;
        latestRound = 1;
    }

    function setAnswer(int256 newAnswer) external {
        latestAnswer = newAnswer;
        latestTimestamp = block.timestamp;
        latestRound++;
    }

    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        return (latestRound, latestAnswer, 0, latestTimestamp, latestRound);
    }
}
