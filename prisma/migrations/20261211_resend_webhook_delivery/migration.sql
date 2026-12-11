-- CreateTable
CREATE TABLE "resend_webhook_delivery" (
    "event_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resend_webhook_delivery_pkey" PRIMARY KEY ("event_id")
);
