-- CreateTable
CREATE TABLE "InstanceParameter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "InstanceParameter_id_key" ON "InstanceParameter"("id");
