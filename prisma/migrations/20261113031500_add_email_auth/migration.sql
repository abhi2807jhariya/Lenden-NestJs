-- Support email-based authentication alongside mobile OTP.
ALTER TABLE "User" ALTER COLUMN "phoneNumber" DROP NOT NULL;

ALTER TABLE "User" ADD COLUMN "email" TEXT;

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
