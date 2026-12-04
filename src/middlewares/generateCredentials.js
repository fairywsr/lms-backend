import crypto from "node:crypto";

export const generateCredentials = () => {
  const year = new Date().getFullYear();
  const randomDigits = crypto.randomInt(100000, 999999);
  const userId = `STD-${year}-${randomDigits}`;

  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$!";
  let password = "";
  for (let i = 0; i < 10; i += 1) {
    password += chars[crypto.randomInt(0, chars.length)];
  }

  return { userId, password };
};
