import crypto from "node:crypto";

const createPassword = () => {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$!";
  let password = "";
  for (let i = 0; i < 10; i += 1) {
    password += chars[crypto.randomInt(0, chars.length)];
  }
  return password;
};

export const generateCredentials = () => {
  const year = new Date().getFullYear();
  const randomDigits = crypto.randomInt(100000, 999999);
  const userId = `STD-${year}-${randomDigits}`;

  return { userId, password: createPassword() };
};

export const generateFacultyCredentials = () => {
  const year = new Date().getFullYear();
  const randomDigits = crypto.randomInt(100000, 999999);
  const userId = `FAC-${year}-${randomDigits}`;

  return { userId, password: createPassword() };
};

export const generateTeacherCredentials = () => {
  const year = new Date().getFullYear();
  const randomDigits = crypto.randomInt(100000, 999999);
  const userId = `TCH-${year}-${randomDigits}`;

  return { userId, teacherId: userId, password: createPassword() };
};
