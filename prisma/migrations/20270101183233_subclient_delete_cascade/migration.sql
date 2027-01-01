-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SubClient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL,
    CONSTRAINT "SubClient_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SubClient" ("done", "email", "id", "name", "projectId") SELECT "done", "email", "id", "name", "projectId" FROM "SubClient";
DROP TABLE "SubClient";
ALTER TABLE "new_SubClient" RENAME TO "SubClient";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
