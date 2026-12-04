-- CreateTable
CREATE TABLE `Report` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(32) NOT NULL,
    `reporterEmail` VARCHAR(255) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `listingTitle` VARCHAR(255) NULL,
    `listingUrl` VARCHAR(1024) NULL,
    `listingType` VARCHAR(32) NULL,
    `submissionId` VARCHAR(191) NULL,
    `reason` VARCHAR(255) NULL,
    `details` TEXT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Report_kind_status_idx`(`kind`, `status`),
    INDEX `Report_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
