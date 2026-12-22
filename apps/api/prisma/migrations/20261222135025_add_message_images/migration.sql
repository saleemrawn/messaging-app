-- CreateTable
CREATE TABLE "message_images" (
    "id" SERIAL NOT NULL,
    "messageId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "message_images_key_key" ON "message_images"("key");

-- CreateIndex
CREATE UNIQUE INDEX "message_images_messageId_position_key" ON "message_images"("messageId", "position");

-- AddForeignKey
ALTER TABLE "message_images" ADD CONSTRAINT "message_images_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
