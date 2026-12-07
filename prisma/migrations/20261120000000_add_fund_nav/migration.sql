CREATE TABLE "FundNav" (
    "code" TEXT NOT NULL,
    "nav_date" DATE NOT NULL,
    "price" DECIMAL(18,4) NOT NULL CHECK ("price" > 0),
    PRIMARY KEY ("code", "nav_date")
);
