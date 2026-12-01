-- CreateTable
CREATE TABLE `Bounties` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` LONGTEXT NULL,
    `deadline` DATETIME(3) NULL,
    `commitmentDate` DATETIME(3) NULL,
    `eligibility` JSON NULL,
    `status` ENUM('OPEN', 'REVIEW', 'CLOSED', 'VERIFYING', 'VERIFY_FAIL') NOT NULL DEFAULT 'OPEN',
    `token` VARCHAR(191) NULL,
    `rewardAmount` DOUBLE NULL,
    `rewards` JSON NULL,
    `maxBonusSpots` INTEGER NOT NULL DEFAULT 0,
    `usdValue` DOUBLE NULL,
    `tokenUsdAtPublish` DOUBLE NULL,
    `sponsorId` VARCHAR(191) NOT NULL,
    `pocId` VARCHAR(191) NOT NULL,
    `source` ENUM('NATIVE', 'IMPORT') NOT NULL DEFAULT 'NATIVE',
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `applicationLink` VARCHAR(191) NULL,
    `skills` JSON NULL,
    `type` ENUM('bounty', 'project', 'hackathon') NOT NULL DEFAULT 'bounty',
    `requirements` TEXT NULL,
    `isWinnersAnnounced` BOOLEAN NOT NULL DEFAULT false,
    `templateId` VARCHAR(191) NULL,
    `region` VARCHAR(191) NOT NULL DEFAULT 'Global',
    `pocSocials` VARCHAR(191) NULL,
    `hackathonprize` BOOLEAN NOT NULL DEFAULT false,
    `applicationType` ENUM('rolling', 'fixed') NOT NULL DEFAULT 'fixed',
    `timeToComplete` VARCHAR(191) NULL,
    `references` JSON NULL,
    `referredBy` VARCHAR(191) NULL,
    `publishedAt` DATETIME(3) NULL,
    `isPrivate` BOOLEAN NOT NULL DEFAULT false,
    `agentAccess` ENUM('HUMAN_ONLY', 'AGENT_ALLOWED', 'AGENT_ONLY') NOT NULL DEFAULT 'HUMAN_ONLY',
    `hackathonId` VARCHAR(191) NULL,
    `compensationType` ENUM('fixed', 'range', 'variable') NOT NULL DEFAULT 'fixed',
    `maxRewardAsk` DOUBLE NULL,
    `minRewardAsk` DOUBLE NULL,
    `language` VARCHAR(191) NULL,
    `shouldSendEmail` BOOLEAN NOT NULL DEFAULT true,
    `isFndnPaying` BOOLEAN NOT NULL DEFAULT false,
    `winnersAnnouncedAt` DATETIME(3) NULL,
    `discordMessageIds` JSON NULL,
    `telegramMessageIds` JSON NULL,
    `ai` JSON NULL,
    `publishedBy` VARCHAR(191) NULL,
    `XWeeklyThread` VARCHAR(191) NULL,
    `XStandalonePost` VARCHAR(191) NULL,
    `isPro` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `Bounties_slug_key`(`slug`),
    INDEX `Bounties_id_slug_idx`(`id`, `slug`),
    INDEX `Bounties_pocId_idx`(`pocId`),
    INDEX `Bounties_templateId_idx`(`templateId`),
    INDEX `Bounties_hackathonId_idx`(`hackathonId`),
    INDEX `Bounties_isPublished_isPrivate_idx`(`isPublished`, `isPrivate`),
    INDEX `Bounties_deadline_updatedAt_idx`(`deadline`, `updatedAt`),
    INDEX `Bounties_title_idx`(`title`),
    INDEX `Bounties_deadline_asc_idx`(`deadline` ASC),
    INDEX `Bounties_deadline_desc_idx`(`deadline` DESC),
    INDEX `Bounties_winnersAnnouncedAt_idx`(`winnersAnnouncedAt` DESC),
    INDEX `Bounties_isFeatured_idx`(`isFeatured` DESC),
    INDEX `Bounties_isPublished_isActive_isArchived_status_idx`(`isPublished`, `isActive`, `isArchived`, `status`),
    INDEX `Bounties_isPublished_isActive_isArchived_isPrivate_status_idx`(`isPublished`, `isActive`, `isArchived`, `isPrivate`, `status`),
    INDEX `Bounties_sponsorId_isArchived_isPublished_isActive_idx`(`sponsorId`, `isArchived`, `isPublished`, `isActive`),
    INDEX `Bounties_isPublished_isActive_isPrivate_hackathonprize_idx`(`isPublished`, `isActive`, `isPrivate`, `hackathonprize`),
    INDEX `Bounties_compensationType_usdValue_idx`(`compensationType`, `usdValue`),
    INDEX `Bounties_compensationType_maxRewardAsk_idx`(`compensationType`, `maxRewardAsk`),
    INDEX `Bounties_isWinnersAnnounced_isPublished_status_idx`(`isWinnersAnnounced`, `isPublished`, `status`),
    INDEX `Bounties_region_isPublished_status_idx`(`region`, `isPublished`, `status`),
    INDEX `Bounties_isPublished_isActive_isArchived_isPrivate_type_idx`(`isPublished`, `isActive`, `isArchived`, `isPrivate`, `type`),
    INDEX `Bounties_deadline_isWinnersAnnounced_idx`(`deadline`, `isWinnersAnnounced`),
    INDEX `Bounties_usdValue_maxRewardAsk_idx`(`usdValue`, `maxRewardAsk`),
    INDEX `Bounties_region_isPublished_isActive_idx`(`region`, `isPublished`, `isActive`),
    INDEX `Bounties_sponsorId_isPublished_isActive_idx`(`sponsorId`, `isPublished`, `isActive`),
    INDEX `Bounties_isFeatured_deadline_idx`(`isFeatured`, `deadline`),
    INDEX `Bounties_createdAt_isPublished_idx`(`createdAt`, `isPublished`),
    INDEX `Bounties_winnersAnnouncedAt_isWinnersAnnounced_idx`(`winnersAnnouncedAt`, `isWinnersAnnounced`),
    INDEX `Bounties_language_compensationType_idx`(`language`, `compensationType`),
    INDEX `Bounties_type_isPublished_isActive_isArchived_idx`(`type`, `isPublished`, `isActive`, `isArchived`),
    INDEX `Bounties_isPublished_isActive_isArchived_isPrivate_hackathon_idx`(`isPublished`, `isActive`, `isArchived`, `isPrivate`, `hackathonprize`, `type`),
    INDEX `Bounties_region_type_isPublished_isActive_idx`(`region`, `type`, `isPublished`, `isActive`),
    INDEX `Bounties_deadline_isWinnersAnnounced_type_idx`(`deadline`, `isWinnersAnnounced`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BountiesTemplates` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NULL,
    `deadline` DATETIME(3) NULL,
    `slug` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `color` VARCHAR(191) NULL,
    `emoji` VARCHAR(191) NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `skills` JSON NULL,
    `type` ENUM('bounty', 'project', 'hackathon') NOT NULL DEFAULT 'bounty',
    `requirements` TEXT NULL,
    `region` VARCHAR(191) NOT NULL DEFAULT 'Global',
    `applicationType` ENUM('rolling', 'fixed') NOT NULL DEFAULT 'fixed',
    `status` ENUM('OPEN', 'REVIEW', 'CLOSED', 'VERIFYING', 'VERIFY_FAIL') NOT NULL DEFAULT 'OPEN',
    `timeToComplete` VARCHAR(191) NULL,
    `token` VARCHAR(191) NULL,
    `references` JSON NULL,
    `referredBy` VARCHAR(191) NULL,
    `publishedAt` DATETIME(3) NULL,
    `compensationType` ENUM('fixed', 'range', 'variable') NOT NULL DEFAULT 'fixed',
    `maxRewardAsk` DOUBLE NULL,
    `minRewardAsk` DOUBLE NULL,
    `language` VARCHAR(191) NULL,
    `rewardAmount` DOUBLE NULL,
    `rewards` JSON NULL,
    `maxBonusSpots` INTEGER NOT NULL DEFAULT 0,
    `usdValue` DOUBLE NULL,
    `sponsorId` VARCHAR(191) NOT NULL,
    `pocId` VARCHAR(191) NOT NULL,
    `pocSocials` VARCHAR(191) NULL,
    `source` ENUM('NATIVE', 'IMPORT') NOT NULL DEFAULT 'NATIVE',
    `isPublished` BOOLEAN NOT NULL DEFAULT false,

    INDEX `BountiesTemplates_isActive_isArchived_type_idx`(`isActive`, `isArchived`, `type`),
    INDEX `BountiesTemplates_pocId_idx`(`pocId`),
    INDEX `BountiesTemplates_sponsorId_idx`(`sponsorId`),
    INDEX `BountiesTemplates_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TokenMetadata` (
    `id` VARCHAR(191) NOT NULL,
    `tokenName` VARCHAR(191) NOT NULL,
    `tokenSymbol` VARCHAR(64) NOT NULL,
    `mintAddress` VARCHAR(191) NOT NULL,
    `icon` VARCHAR(2048) NOT NULL,
    `decimals` INTEGER NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TokenMetadata_tokenSymbol_key`(`tokenSymbol`),
    UNIQUE INDEX `TokenMetadata_mintAddress_key`(`mintAddress`),
    INDEX `TokenMetadata_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    INDEX `TokenMetadata_sortOrder_idx`(`sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Comment` (
    `id` VARCHAR(191) NOT NULL,
    `message` VARCHAR(5000) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `refType` ENUM('BOUNTY', 'SUBMISSION', 'GRANT_APPLICATION', 'POW') NOT NULL DEFAULT 'BOUNTY',
    `refId` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `replyToId` VARCHAR(191) NULL,
    `submissionId` VARCHAR(191) NULL,
    `type` ENUM('NORMAL', 'SUBMISSION', 'DEADLINE_EXTENSION', 'WINNER_ANNOUNCEMENT') NOT NULL DEFAULT 'NORMAL',

    INDEX `Comment_id_refId_idx`(`id`, `refId`),
    INDEX `Comment_authorId_idx`(`authorId`),
    INDEX `Comment_replyToId_idx`(`replyToId`),
    INDEX `Comment_refId_isActive_isArchived_type_idx`(`refId`, `isActive`, `isArchived`, `type`),
    INDEX `Comment_refId_isActive_isArchived_replyToId_idx`(`refId`, `isActive`, `isArchived`, `replyToId`),
    INDEX `Comment_refType_type_idx`(`refType`, `type`),
    INDEX `Comment_updatedAt_idx`(`updatedAt` DESC),
    INDEX `Comment_refId_isPinned_idx`(`refId`, `isPinned`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Grants` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `shortDescription` VARCHAR(1000) NULL,
    `token` VARCHAR(191) NULL,
    `minReward` DOUBLE NULL,
    `maxReward` DOUBLE NULL,
    `totalPaid` DOUBLE NOT NULL DEFAULT 0,
    `historicalApplications` INTEGER NOT NULL DEFAULT 0,
    `historicalPaid` DOUBLE NOT NULL DEFAULT 0,
    `link` VARCHAR(191) NULL,
    `sponsorId` VARCHAR(191) NOT NULL,
    `pocId` VARCHAR(191) NOT NULL,
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `skills` JSON NULL,
    `logo` VARCHAR(191) NULL,
    `region` VARCHAR(191) NOT NULL DEFAULT 'Global',
    `questions` JSON NULL,
    `pocSocials` VARCHAR(191) NULL,
    `status` ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `airtableId` VARCHAR(191) NULL,
    `avgResponseTime` VARCHAR(191) NULL DEFAULT '24h',
    `isNative` BOOLEAN NOT NULL DEFAULT false,
    `isPrivate` BOOLEAN NOT NULL DEFAULT false,
    `references` JSON NULL,
    `ai` JSON NULL,
    `approverRecordId` VARCHAR(191) NULL,
    `emailSender` VARCHAR(191) NULL,
    `replyToEmail` VARCHAR(191) NULL,
    `emailSalutation` VARCHAR(191) NULL,
    `isPro` BOOLEAN NOT NULL DEFAULT false,
    `isST` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `Grants_slug_key`(`slug`),
    INDEX `Grants_id_slug_idx`(`id`, `slug`),
    INDEX `Grants_pocId_idx`(`pocId`),
    INDEX `Grants_isPublished_isActive_isArchived_status_idx`(`isPublished`, `isActive`, `isArchived`, `status`),
    INDEX `Grants_region_isPublished_isActive_idx`(`region`, `isPublished`, `isActive`),
    INDEX `Grants_slug_idx`(`slug`),
    INDEX `Grants_sponsorId_isActive_isArchived_status_idx`(`sponsorId`, `isActive`, `isArchived`, `status`),
    INDEX `Grants_createdAt_idx`(`createdAt` DESC),
    INDEX `Grants_isPublished_isActive_isArchived_isPrivate_status_idx`(`isPublished`, `isActive`, `isArchived`, `isPrivate`, `status`),
    INDEX `Grants_region_isPublished_isActive_isArchived_idx`(`region`, `isPublished`, `isActive`, `isArchived`),
    INDEX `Grants_sponsorId_isPublished_isActive_isArchived_idx`(`sponsorId`, `isPublished`, `isActive`, `isArchived`),
    INDEX `Grants_isFeatured_createdAt_idx`(`isFeatured`, `createdAt`),
    INDEX `Grants_status_isPublished_isActive_idx`(`status`, `isPublished`, `isActive`),
    INDEX `Grants_region_status_isPublished_idx`(`region`, `status`, `isPublished`),
    INDEX `Grants_minReward_maxReward_idx`(`minReward`, `maxReward`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrantApplication` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `grantId` VARCHAR(191) NOT NULL,
    `applicationStatus` ENUM('Pending', 'Approved', 'Completed', 'Rejected') NOT NULL DEFAULT 'Pending',
    `projectTitle` VARCHAR(191) NOT NULL,
    `projectOneLiner` VARCHAR(191) NOT NULL,
    `projectDetails` TEXT NOT NULL,
    `projectTimeline` VARCHAR(191) NOT NULL,
    `proofOfWork` TEXT NOT NULL,
    `walletAddress` VARCHAR(191) NOT NULL,
    `twitter` VARCHAR(191) NULL,
    `github` VARCHAR(191) NULL,
    `milestones` TEXT NULL,
    `kpi` TEXT NULL,
    `answers` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `label` ENUM('Unreviewed', 'Reviewed', 'Shortlisted', 'Spam', 'Low_Quality', 'Mid_Quality', 'High_Quality', 'Pending', 'Inaccessible', 'Needs_Review') NOT NULL DEFAULT 'Pending',
    `ask` DOUBLE NOT NULL DEFAULT 0,
    `approvedAmount` DOUBLE NOT NULL DEFAULT 0,
    `approvedAmountInUSD` DOUBLE NOT NULL DEFAULT 0,
    `decidedAt` DATETIME(3) NULL,
    `isCooldownSkipped` BOOLEAN NOT NULL DEFAULT false,
    `totalPaid` DOUBLE NOT NULL DEFAULT 0,
    `isShipped` BOOLEAN NOT NULL DEFAULT false,
    `paymentDetails` JSON NULL,
    `totalTranches` INTEGER NOT NULL DEFAULT 0,
    `like` JSON NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `decidedBy` VARCHAR(191) NULL,
    `notes` VARCHAR(1000) NULL,
    `ai` JSON NULL,
    `lumaLink` VARCHAR(191) NULL,
    `expenseBreakdown` TEXT NULL,

    INDEX `GrantApplication_likeCount_idx`(`likeCount`),
    INDEX `GrantApplication_grantId_userId_applicationStatus_idx`(`grantId`, `userId`, `applicationStatus`),
    INDEX `GrantApplication_applicationStatus_decidedAt_idx`(`applicationStatus`, `decidedAt`),
    INDEX `GrantApplication_applicationStatus_createdAt_idx`(`applicationStatus`, `createdAt`),
    INDEX `GrantApplication_userId_grantId_createdAt_idx`(`userId`, `grantId`, `createdAt`),
    INDEX `GrantApplication_decidedAt_idx`(`decidedAt` DESC),
    INDEX `GrantApplication_createdAt_idx`(`createdAt` DESC),
    INDEX `GrantApplication_approvedAmountInUSD_idx`(`approvedAmountInUSD` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrantTranche` (
    `id` VARCHAR(191) NOT NULL,
    `applicationId` VARCHAR(191) NOT NULL,
    `grantId` VARCHAR(191) NOT NULL,
    `ask` DOUBLE NOT NULL,
    `walletAddress` VARCHAR(191) NULL,
    `update` TEXT NULL,
    `helpWanted` TEXT NULL,
    `status` ENUM('Pending', 'Approved', 'Paid', 'Rejected') NOT NULL DEFAULT 'Pending',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `approvedAmount` DOUBLE NULL,
    `decidedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `trancheNumber` INTEGER NOT NULL,
    `eventPictures` JSON NULL,
    `eventReceipts` JSON NULL,
    `attendeeCount` INTEGER NULL,
    `socialPost` VARCHAR(500) NULL,
    `colosseumLink` VARCHAR(500) NULL,
    `githubRepo` VARCHAR(500) NULL,
    `aiReceipts` JSON NULL,

    INDEX `GrantTranche_applicationId_idx`(`applicationId`),
    INDEX `GrantTranche_grantId_idx`(`grantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Submission` (
    `id` VARCHAR(191) NOT NULL,
    `link` VARCHAR(500) NULL,
    `tweet` VARCHAR(500) NULL,
    `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    `eligibilityAnswers` JSON NULL,
    `userId` VARCHAR(191) NOT NULL,
    `agentId` VARCHAR(191) NULL,
    `listingId` VARCHAR(191) NOT NULL,
    `isWinner` BOOLEAN NOT NULL DEFAULT false,
    `winnerPosition` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `like` JSON NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `isPaid` BOOLEAN NOT NULL DEFAULT false,
    `paymentDetails` JSON NULL,
    `otherInfo` TEXT NULL,
    `ask` DOUBLE NULL,
    `telegram` TEXT NULL,
    `label` ENUM('Unreviewed', 'Reviewed', 'Shortlisted', 'Spam', 'Low_Quality', 'Mid_Quality', 'High_Quality', 'Pending', 'Inaccessible', 'Needs_Review') NOT NULL DEFAULT 'Unreviewed',
    `rewardInUSD` DOUBLE NOT NULL DEFAULT 0,
    `ogImage` TEXT NULL,
    `notes` VARCHAR(10000) NULL,
    `ai` JSON NULL,
    `paymentSynced` BOOLEAN NOT NULL DEFAULT false,

    INDEX `Submission_id_listingId_idx`(`id`, `listingId`),
    INDEX `Submission_isWinner_idx`(`isWinner`),
    INDEX `Submission_createdAt_isWinner_idx`(`createdAt`, `isWinner`),
    INDEX `Submission_createdAt_listingId_idx`(`createdAt`, `listingId`),
    INDEX `Submission_likeCount_idx`(`likeCount`),
    INDEX `Submission_listingId_isActive_isArchived_idx`(`listingId`, `isActive`, `isArchived`),
    INDEX `Submission_listingId_userId_isActive_isArchived_idx`(`listingId`, `userId`, `isActive`, `isArchived`),
    INDEX `Submission_listingId_isWinner_isActive_isArchived_idx`(`listingId`, `isWinner`, `isActive`, `isArchived`),
    INDEX `Submission_userId_listingId_createdAt_idx`(`userId`, `listingId`, `createdAt`),
    INDEX `Submission_userId_isWinner_idx`(`userId`, `isWinner`),
    INDEX `Submission_createdAt_idx`(`createdAt` DESC),
    INDEX `Submission_likeCount_createdAt_idx`(`likeCount` DESC, `createdAt` DESC),
    INDEX `Submission_agentId_idx`(`agentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Sponsors` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `logo` VARCHAR(191) NULL,
    `url` VARCHAR(191) NULL,
    `industry` VARCHAR(191) NOT NULL,
    `twitter` VARCHAR(191) NULL,
    `bio` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `entityName` VARCHAR(191) NULL,
    `socials` JSON NULL,
    `isVerified` BOOLEAN NOT NULL DEFAULT false,
    `isCaution` BOOLEAN NOT NULL DEFAULT false,
    `verificationInfo` JSON NULL,

    UNIQUE INDEX `Sponsors_name_key`(`name`),
    UNIQUE INDEX `Sponsors_slug_key`(`slug`),
    INDEX `Sponsors_id_slug_idx`(`id`, `slug`),
    INDEX `Sponsors_isVerified_idx`(`isVerified`),
    INDEX `Sponsors_isCaution_isVerified_idx`(`isCaution`, `isVerified`),
    INDEX `Sponsors_isActive_isArchived_idx`(`isActive`, `isArchived`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `publicKey` VARCHAR(191) NULL,
    `walletAddress` VARCHAR(191) NULL,
    `email` VARCHAR(191) NOT NULL,
    `username` VARCHAR(191) NULL,
    `photo` TEXT NULL,
    `firstName` VARCHAR(255) NULL,
    `lastName` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `isVerified` BOOLEAN NOT NULL DEFAULT false,
    `role` VARCHAR(191) NOT NULL DEFAULT 'USER',
    `isTalentFilled` BOOLEAN NOT NULL DEFAULT false,
    `interests` TEXT NULL,
    `bio` TEXT NULL,
    `twitter` TEXT NULL,
    `discord` TEXT NULL,
    `github` TEXT NULL,
    `linkedin` TEXT NULL,
    `website` TEXT NULL,
    `telegram` TEXT NULL,
    `community` TEXT NULL,
    `experience` VARCHAR(191) NULL,
    `location` VARCHAR(191) NULL,
    `locationUpdatedAt` DATETIME(3) NULL,
    `cryptoExperience` VARCHAR(191) NULL,
    `workPrefernce` VARCHAR(191) NULL,
    `currentEmployer` VARCHAR(191) NULL,
    `notifications` JSON NULL,
    `private` BOOLEAN NOT NULL DEFAULT false,
    `skills` JSON NULL,
    `currentSponsorId` VARCHAR(191) NULL,
    `emailVerified` DATETIME(3) NULL,
    `hackathonId` VARCHAR(191) NULL,
    `featureModalShown` BOOLEAN NOT NULL DEFAULT false,
    `surveysShown` JSON NULL,
    `stRecommended` BOOLEAN NOT NULL DEFAULT false,
    `acceptedTOS` BOOLEAN NOT NULL DEFAULT false,
    `peopleId` VARCHAR(191) NULL,
    `isBlocked` BOOLEAN NOT NULL DEFAULT false,
    `privyDid` VARCHAR(191) NOT NULL,
    `isKYCVerified` BOOLEAN NOT NULL DEFAULT false,
    `kycName` VARCHAR(191) NULL,
    `kycCountry` VARCHAR(191) NULL,
    `kycAddress` VARCHAR(191) NULL,
    `kycDOB` VARCHAR(191) NULL,
    `kycIDNumber` VARCHAR(191) NULL,
    `kycIDType` VARCHAR(191) NULL,
    `kycVerifiedAt` DATETIME(3) NULL,
    `blockRationale` VARCHAR(191) NULL,
    `linkedTwitter` JSON NULL,
    `referralCode` VARCHAR(191) NULL,
    `referredById` VARCHAR(191) NULL,
    `isPro` BOOLEAN NOT NULL DEFAULT false,
    `isAgent` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `User_email_key`(`email`),
    UNIQUE INDEX `User_username_key`(`username`),
    UNIQUE INDEX `User_peopleId_key`(`peopleId`),
    UNIQUE INDEX `User_privyDid_key`(`privyDid`),
    UNIQUE INDEX `User_referralCode_key`(`referralCode`),
    INDEX `User_currentSponsorId_idx`(`currentSponsorId`),
    INDEX `User_hackathonId_idx`(`hackathonId`),
    INDEX `User_email_idx`(`email`),
    INDEX `User_username_idx`(`username`),
    INDEX `User_firstName_idx`(`firstName`),
    INDEX `User_lastName_idx`(`lastName`),
    INDEX `User_location_idx`(`location`),
    INDEX `User_referredById_idx`(`referredById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Account` (
    `userId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(191) NOT NULL,
    `providerAccountId` VARCHAR(191) NOT NULL,
    `refresh_token` TEXT NULL,
    `access_token` TEXT NULL,
    `expires_at` INTEGER NULL,
    `token_type` VARCHAR(191) NULL,
    `scope` VARCHAR(191) NULL,
    `id_token` TEXT NULL,
    `session_state` VARCHAR(191) NULL,

    INDEX `Account_userId_idx`(`userId`),
    PRIMARY KEY (`provider`, `providerAccountId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Session` (
    `sessionToken` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `expires` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Session_sessionToken_key`(`sessionToken`),
    INDEX `Session_userId_idx`(`userId`),
    PRIMARY KEY (`sessionToken`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VerificationToken` (
    `identifier` VARCHAR(191) NOT NULL,
    `token` VARCHAR(191) NOT NULL,
    `expires` DATETIME(3) NOT NULL,

    UNIQUE INDEX `VerificationToken_token_key`(`token`),
    UNIQUE INDEX `VerificationToken_identifier_token_key`(`identifier`, `token`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Scouts` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `listingId` VARCHAR(191) NOT NULL,
    `dollarsEarned` INTEGER NOT NULL,
    `score` DECIMAL(9, 2) NOT NULL,
    `invited` BOOLEAN NOT NULL,
    `skills` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Scouts_listingId_invited_idx`(`listingId`, `invited`),
    INDEX `Scouts_listingId_score_idx`(`listingId`, `score` DESC),
    INDEX `Scouts_userId_listingId_invited_idx`(`userId`, `listingId`, `invited`),
    INDEX `Scouts_score_idx`(`score` DESC),
    UNIQUE INDEX `Scouts_userId_listingId_key`(`userId`, `listingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Agent` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `apiKeyHash` VARCHAR(191) NOT NULL,
    `apiKeyPrefix` VARCHAR(191) NOT NULL,
    `claimCodeHash` VARCHAR(191) NOT NULL,
    `claimCodePrefix` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
    `claimedByUserId` VARCHAR(191) NULL,
    `claimedAt` DATETIME(3) NULL,
    `lastUsedAt` DATETIME(3) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Agent_userId_key`(`userId`),
    UNIQUE INDEX `Agent_apiKeyHash_key`(`apiKeyHash`),
    UNIQUE INDEX `Agent_claimCodeHash_key`(`claimCodeHash`),
    INDEX `Agent_userId_idx`(`userId`),
    INDEX `Agent_claimedByUserId_idx`(`claimedByUserId`),
    INDEX `Agent_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TalentRankings` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `skill` ENUM('DEVELOPMENT', 'DESIGN', 'CONTENT', 'OTHER', 'ALL') NOT NULL DEFAULT 'ALL',
    `timeframe` ENUM('THIS_YEAR', 'LAST_30_DAYS', 'LAST_7_DAYS', 'ALL_TIME') NOT NULL DEFAULT 'ALL_TIME',
    `rank` INTEGER NOT NULL,
    `submissions` INTEGER NOT NULL DEFAULT 0,
    `winRate` INTEGER NOT NULL DEFAULT 0,
    `wins` INTEGER NOT NULL DEFAULT 0,
    `totalEarnedInUSD` INTEGER NOT NULL,

    INDEX `TalentRankings_skill_timeframe_rank_idx`(`skill`, `timeframe`, `rank` ASC),
    INDEX `TalentRankings_totalEarnedInUSD_idx`(`totalEarnedInUSD` DESC),
    INDEX `TalentRankings_rank_idx`(`rank` ASC),
    INDEX `TalentRankings_winRate_idx`(`winRate` DESC),
    UNIQUE INDEX `TalentRankings_userId_skill_timeframe_key`(`userId`, `skill`, `timeframe`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PoW` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `skills` JSON NULL,
    `link` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `subSkills` JSON NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    `like` JSON NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `ogImage` TEXT NULL,

    INDEX `PoW_createdAt_idx`(`createdAt`),
    INDEX `PoW_likeCount_idx`(`likeCount`),
    INDEX `PoW_likeCount_createdAt_idx`(`likeCount` DESC, `createdAt` DESC),
    INDEX `PoW_userId_createdAt_idx`(`userId`, `createdAt` DESC),
    INDEX `PoW_userId_id_idx`(`userId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmailSettings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NOT NULL,

    INDEX `EmailSettings_userId_category_idx`(`userId`, `category`),
    INDEX `EmailSettings_category_idx`(`category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserSponsors` (
    `userId` VARCHAR(191) NOT NULL,
    `sponsorId` VARCHAR(191) NOT NULL,
    `role` ENUM('ADMIN', 'MEMBER') NOT NULL DEFAULT 'MEMBER',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `UserSponsors_sponsorId_idx`(`sponsorId`),
    PRIMARY KEY (`userId`, `sponsorId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserInvites` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `senderId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `sponsorId` VARCHAR(191) NOT NULL,
    `memberType` ENUM('ADMIN', 'MEMBER') NOT NULL DEFAULT 'MEMBER',
    `token` VARCHAR(191) NOT NULL,
    `expires` DATETIME(3) NOT NULL,

    UNIQUE INDEX `UserInvites_token_key`(`token`),
    INDEX `UserInvites_senderId_idx`(`senderId`),
    INDEX `UserInvites_sponsorId_idx`(`sponsorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `emailLogs` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `type` ENUM('BOUNTY_REVIEW', 'BOUNTY_DEADLINE', 'BOUNTY_DEADLINE_WEEK', 'BOUNTY_CLOSE_DEADLINE', 'BOUNTY_COMMITMENT_2DAYS', 'NO_VERIFICATION', 'NO_ACTIVITY', 'NO_REVIEW_SPONSOR_1', 'NO_REVIEW_SPONSOR_2', 'ROLLING_15_DAYS', 'ROLLING_30_DAYS', 'NEW_LISTING', 'ROLLING_UNPUBLISH', 'UNFILLED_PROFILE', 'WALLET_ANNOUNCEMENT', 'CREDITS_ANNOUNCEMENT', 'AUTO_GENERATE_ANNOUNCEMENT', 'NEW_LISTING_TELEGRAM', 'REFERRAL_ANNOUNCEMENT', 'PRO_FEATURE_ANNOUNCEMENT', 'GRANTEE_ACTIVATION', 'SPONSOR_ANNOUNCEMENT_150K', 'KALSHI_GRANTS', 'PENDING_GRANT_USDG', 'APPROVED_GRANT_USDG', 'PASSKEY_DEPRECATION', 'EITHERWAY_FRONTIER_ANNOUNCEMENT') NOT NULL,
    `bountyId` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `emailLogs_bountyId_type_idx`(`bountyId`, `type`),
    INDEX `emailLogs_userId_type_idx`(`userId`, `type`),
    INDEX `emailLogs_type_createdAt_idx`(`type`, `createdAt` DESC),
    INDEX `emailLogs_email_type_idx`(`email`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ResendLogs` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `subject` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ResendLogs_email_createdAt_idx`(`email`, `createdAt` DESC),
    INDEX `ResendLogs_createdAt_idx`(`createdAt` DESC),
    INDEX `ResendLogs_status_idx`(`status`),
    INDEX `ResendLogs_email_status_idx`(`email`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SubscribeBounty` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `bountyId` VARCHAR(191) NOT NULL,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `SubscribeBounty_bountyId_isArchived_idx`(`bountyId`, `isArchived`),
    INDEX `SubscribeBounty_userId_isArchived_idx`(`userId`, `isArchived`),
    UNIQUE INDEX `SubscribeBounty_userId_bountyId_key`(`userId`, `bountyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SubscribeHackathon` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `hackathonId` VARCHAR(191) NOT NULL,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `SubscribeHackathon_hackathonId_idx`(`hackathonId`),
    INDEX `SubscribeHackathon_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Hackathon` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `logo` VARCHAR(191) NOT NULL,
    `sponsorId` VARCHAR(191) NULL,
    `deadline` DATETIME(3) NULL,
    `startDate` DATETIME(3) NULL,
    `description` VARCHAR(191) NOT NULL,
    `altLogo` VARCHAR(191) NULL,
    `announceDate` DATETIME(3) NULL,
    `eligibility` JSON NULL,

    UNIQUE INDEX `Hackathon_slug_key`(`slug`),
    UNIQUE INDEX `Hackathon_sponsorId_key`(`sponsorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UnsubscribedEmail` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `UnsubscribedEmail_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlockedEmail` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `BlockedEmail_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CreditLedger` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `submissionId` VARCHAR(191) NULL,
    `applicationId` VARCHAR(191) NULL,
    `type` ENUM('SUBMISSION', 'SPAM_PENALTY', 'WIN_BONUS', 'MONTHLY_CREDIT', 'CREDIT_REFUND', 'GRANT_WIN_BONUS', 'GRANT_SPAM_PENALTY', 'SPAM_DISPUTE', 'GRANT_SPAM_DISPUTE', 'REFERRAL_FIRST_SUBMISSION_BONUS_INVITEE', 'REFERRAL_FIRST_SUBMISSION_BONUS_INVITER', 'REFERRAL_INVITEE_WIN_BONUS_INVITER') NOT NULL,
    `change` INTEGER NOT NULL,
    `effectiveMonth` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `decision` ENUM('Pending', 'Approved', 'Rejected') NULL,

    INDEX `CreditLedger_userId_idx`(`userId`),
    INDEX `CreditLedger_submissionId_idx`(`submissionId`),
    INDEX `CreditLedger_applicationId_idx`(`applicationId`),
    INDEX `CreditLedger_effectiveMonth_idx`(`effectiveMonth`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TelegramUser` (
    `id` VARCHAR(191) NOT NULL,
    `telegramId` BIGINT NOT NULL,
    `username` VARCHAR(191) NULL,
    `chatId` BIGINT NOT NULL,
    `isSubscribed` BOOLEAN NOT NULL DEFAULT false,
    `isOnboarded` BOOLEAN NOT NULL DEFAULT false,
    `preferences` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `userId` VARCHAR(191) NULL,

    UNIQUE INDEX `TelegramUser_telegramId_key`(`telegramId`),
    INDEX `TelegramUser_userId_idx`(`userId`),
    INDEX `TelegramUser_isSubscribed_idx`(`isSubscribed`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProPerks` (
    `id` VARCHAR(191) NOT NULL,
    `header` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NOT NULL,
    `cta` VARCHAR(191) NOT NULL,
    `ctaLink` VARCHAR(191) NOT NULL,
    `logo` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Chapter` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `region` VARCHAR(100) NOT NULL,
    `displayValue` VARCHAR(100) NULL,
    `code` VARCHAR(40) NULL,
    `countries` JSON NULL,
    `memberForm` VARCHAR(255) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `community` VARCHAR(255) NULL,
    `pocName` VARCHAR(255) NULL,
    `pocEmail` VARCHAR(255) NULL,
    `twitterUsername` VARCHAR(100) NULL,
    `link` VARCHAR(255) NULL,
    `icons` TEXT NULL,
    `banner` TEXT NULL,
    `hello` VARCHAR(80) NULL,
    `nationality` VARCHAR(120) NULL,
    `tgChatId` VARCHAR(191) NULL,
    `tgThreadId` VARCHAR(191) NULL,
    `registeredBy` VARCHAR(191) NULL,
    `sponsorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Chapter_name_key`(`name`),
    UNIQUE INDEX `Chapter_slug_key`(`slug`),
    UNIQUE INDEX `Chapter_sponsorId_key`(`sponsorId`),
    INDEX `Chapter_region_idx`(`region`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MemberInvite` (
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `chapterId` CHAR(36) NOT NULL,
    `invitedBy` CHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `token` CHAR(36) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MemberInvite_token_key`(`token`),
    INDEX `MemberInvite_email_idx`(`email`),
    INDEX `MemberInvite_chapterId_idx`(`chapterId`),
    UNIQUE INDEX `MemberInvite_email_chapterId_key`(`email`, `chapterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PublicJoinOtp` (
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `chapterId` CHAR(36) NOT NULL,
    `codeHash` VARCHAR(255) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `verifiedAt` DATETIME(3) NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PublicJoinOtp_email_chapterId_idx`(`email`, `chapterId`),
    INDEX `PublicJoinOtp_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `People` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `chapterId` CHAR(36) NOT NULL,
    `type` VARCHAR(50) NULL,
    `xUsername` VARCHAR(100) NULL,
    `telegram` VARCHAR(100) NULL,
    `discord` VARCHAR(100) NULL,
    `solWallet` VARCHAR(50) NULL,
    `city` VARCHAR(100) NULL,
    `skills` TEXT NULL,
    `proofOfWork` TEXT NULL,
    `bestWorkUrl` VARCHAR(500) NULL,
    `source` VARCHAR(50) NOT NULL DEFAULT 'Legacy',
    `airtableRecordId` VARCHAR(50) NOT NULL,
    `purgedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `People_email_key`(`email`),
    INDEX `People_chapterId_idx`(`chapterId`),
    INDEX `People_type_email_idx`(`type`, `email`),
    INDEX `People_type_name_idx`(`type`, `name`),
    UNIQUE INDEX `People_airtableRecordId_key`(`airtableRecordId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CommunityEarning` (
    `id` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `superteamId` CHAR(36) NOT NULL,
    `earningTitle` VARCHAR(255) NOT NULL,
    `tokenAmount` DECIMAL(15, 2) NOT NULL,
    `tokenName` VARCHAR(50) NOT NULL,
    `usdValue` DECIMAL(15, 2) NOT NULL,
    `category` VARCHAR(50) NOT NULL,
    `dateOfEarning` DATE NOT NULL,
    `peopleId` CHAR(36) NOT NULL,
    `sponsorName` VARCHAR(255) NOT NULL,
    `contractLength` INTEGER NULL,
    `proofOfEarning` TEXT NULL,
    `isVerified` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Event` (
    `id` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `superteamId` CHAR(36) NOT NULL,
    `eventTitle` VARCHAR(255) NOT NULL,
    `eventLumaLink` VARCHAR(500) NULL,
    `eventDate` DATE NOT NULL,
    `eventType` VARCHAR(50) NOT NULL,
    `eventCategory` VARCHAR(100) NOT NULL,
    `eventAttendance` INTEGER NOT NULL,
    `isVerified` INTEGER NOT NULL DEFAULT 1,
    `lumaEventId` VARCHAR(100) NULL,
    `lastSyncedAt` DATETIME(3) NULL,

    UNIQUE INDEX `Event_lumaEventId_key`(`lumaEventId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Job` (
    `id` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `superteamId` CHAR(36) NOT NULL,
    `peopleId` CHAR(36) NOT NULL,
    `companyName` VARCHAR(255) NOT NULL,
    `roleTitle` VARCHAR(255) NOT NULL,
    `roleType` VARCHAR(100) NOT NULL,
    `roleTier` VARCHAR(100) NOT NULL,
    `salary` INTEGER NOT NULL DEFAULT 0,
    `isVerified` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VcExternalGrant` (
    `id` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `superteamId` CHAR(36) NOT NULL,
    `projectName` VARCHAR(255) NOT NULL,
    `projectUrl` VARCHAR(500) NOT NULL,
    `vcGrantor` VARCHAR(255) NOT NULL,
    `peopleId` CHAR(36) NOT NULL,
    `amountRaisedUsd` DECIMAL(15, 2) NOT NULL,
    `fundingAnnouncementUrl` VARCHAR(500) NULL,
    `isVerified` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LumaEventReview` (
    `id` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `superteamId` CHAR(36) NOT NULL,
    `lumaEventId` VARCHAR(100) NOT NULL,
    `lumaEventUrl` VARCHAR(500) NOT NULL,
    `eventTitle` VARCHAR(255) NOT NULL,
    `analysisApproved` INTEGER NOT NULL,
    `analysisScore` INTEGER NOT NULL,
    `analysisFeedback` VARCHAR(2000) NULL,
    `addedToCalendar` INTEGER NOT NULL DEFAULT 0,
    `isVerified` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StatsSlackMessage` (
    `id` CHAR(36) NOT NULL,
    `messageTs` VARCHAR(50) NOT NULL,
    `channelId` VARCHAR(50) NOT NULL,
    `formType` VARCHAR(50) NOT NULL,
    `recordId` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StatsSlackMessage_formType_recordId_idx`(`formType`, `recordId`),
    UNIQUE INDEX `StatsSlackMessage_channelId_messageTs_key`(`channelId`, `messageTs`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RegionSnapshot` (
    `id` CHAR(36) NOT NULL,
    `cronDate` DATE NOT NULL,
    `region` VARCHAR(100) NOT NULL,
    `totalGdp` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `organicGdp` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `inorganicGdp` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalBounties` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalGrants` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalJobs` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalJobsCount` INTEGER NOT NULL DEFAULT 0,
    `totalHackathons` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalContracts` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalFunding` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `earnProfiles` INTEGER NOT NULL DEFAULT 0,
    `totalGrantApplications` INTEGER NOT NULL DEFAULT 0,
    `totalSubmissions` INTEGER NOT NULL DEFAULT 0,
    `totalUniqueEarners` INTEGER NOT NULL DEFAULT 0,
    `allTimeUniqueEarners` INTEGER NOT NULL DEFAULT 0,
    `totalEarnings` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `virtualAttendees` INTEGER NOT NULL DEFAULT 0,
    `irlAttendees` INTEGER NOT NULL DEFAULT 0,
    `totalAttendees` INTEGER NOT NULL DEFAULT 0,
    `virtualEvents` INTEGER NOT NULL DEFAULT 0,
    `irlEvents` INTEGER NOT NULL DEFAULT 0,
    `totalEvents` INTEGER NOT NULL DEFAULT 0,
    `members` INTEGER NOT NULL DEFAULT 0,
    `twitter` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RegionSnapshot_region_cronDate_idx`(`region`, `cronDate`),
    UNIQUE INDEX `RegionSnapshot_cronDate_region_key`(`cronDate`, `region`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LegacyGdpEarning` (
    `id` CHAR(32) NOT NULL,
    `source` VARCHAR(50) NOT NULL,
    `sourceRowNumber` INTEGER NOT NULL,
    `sourceRecordId` VARCHAR(100) NULL,
    `name` VARCHAR(500) NOT NULL,
    `type` VARCHAR(50) NOT NULL,
    `sponsor` VARCHAR(255) NULL,
    `sponsorNew` VARCHAR(255) NULL,
    `foundation` VARCHAR(50) NULL,
    `region` VARCHAR(100) NOT NULL,
    `date` DATE NOT NULL,
    `month` VARCHAR(7) NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `amountUsd` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `organicGdp` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `inorganicGdp` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalBounties` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalGrants` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalJobs` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalContracts` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `totalHackathons` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(50) NULL,
    `token` VARCHAR(50) NULL,
    `coingeckoId` VARCHAR(100) NULL,
    `duplicate` BOOLEAN NOT NULL DEFAULT false,
    `isCurrentMonth` BOOLEAN NOT NULL DEFAULT false,
    `rainmakerName` VARCHAR(255) NULL,
    `earner` TEXT NULL,
    `memberEarner` TEXT NULL,
    `allEarners` TEXT NULL,
    `earnApplicationId` VARCHAR(100) NULL,
    `earnBountyId` VARCHAR(100) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `LegacyGdpEarning_region_month_idx`(`region`, `month`),
    INDEX `LegacyGdpEarning_month_idx`(`month`),
    INDEX `LegacyGdpEarning_type_idx`(`type`),
    INDEX `LegacyGdpEarning_earnApplicationId_idx`(`earnApplicationId`),
    INDEX `LegacyGdpEarning_earnBountyId_idx`(`earnBountyId`),
    UNIQUE INDEX `LegacyGdpEarning_source_sourceRowNumber_key`(`source`, `sourceRowNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
