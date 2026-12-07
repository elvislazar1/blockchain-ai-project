// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @notice Records publication claims for the SHA-256 fingerprints of card files.
contract CardRegistry {
    struct Publication {
        address publisher;
        bool aiGenerated;
        uint256 registeredAt;
    }

    mapping(bytes32 digest => Publication[]) private publications;
    mapping(bytes32 digest => mapping(address publisher => bool)) private hasPublished;

    error AlreadyRegistered(bytes32 digest, address publisher);

    event CardRegistered(
        bytes32 indexed digest, address indexed publisher, bool aiGenerated, uint256 registeredAt
    );

    /// @param digest The SHA-256 fingerprint calculated from the original file bytes.
    /// @param aiGenerated The publishing account's declaration about the file.
    function register(bytes32 digest, bool aiGenerated) external {
        if (hasPublished[digest][msg.sender]) {
            revert AlreadyRegistered(digest, msg.sender);
        }

        hasPublished[digest][msg.sender] = true;
        publications[digest].push(Publication(msg.sender, aiGenerated, block.timestamp));

        emit CardRegistered(digest, msg.sender, aiGenerated, block.timestamp);
    }

    function getPublications(bytes32 digest) external view returns (Publication[] memory) {
        return publications[digest];
    }
}
