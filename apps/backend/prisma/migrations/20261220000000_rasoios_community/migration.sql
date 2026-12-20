-- Rasoi OS Community (owner only): choice, members, topics.
ALTER TABLE "restaurants" ADD COLUMN "communityMode" TEXT;

CREATE TABLE "community_members" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameHi" TEXT,
    "type" TEXT NOT NULL,
    "business" TEXT,
    "city" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "status" TEXT NOT NULL DEFAULT 'MEMBER',
    "notes" TEXT,
    "photoUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "community_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "community_topics" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleHi" TEXT,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "starterKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "community_topics_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "community_members_restaurantId_idx" ON "community_members"("restaurantId");
CREATE INDEX "community_topics_restaurantId_sortOrder_idx" ON "community_topics"("restaurantId", "sortOrder");

ALTER TABLE "community_members" ADD CONSTRAINT "community_members_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_topics" ADD CONSTRAINT "community_topics_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
