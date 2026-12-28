-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "calendarUrl" TEXT;

-- CreateTable
CREATE TABLE "EventOverride" (
    "uid" TEXT NOT NULL,
    "show" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventOverride_pkey" PRIMARY KEY ("uid")
);
