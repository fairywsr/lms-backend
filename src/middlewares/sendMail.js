import nodemailer from "nodemailer";

export const sendMail = async ({ to, email, subject, text, html }) => {
  const smtpService = process.env.SMTP_SERVICE;
  const smtpMail = process.env.SMTP_MAIL;
  const smtpPassword = process.env.SMTP_PASSWORD;

  if (!smtpMail || !smtpPassword) {
    throw new Error(
      "SMTP email credentials are missing in environment variables",
    );
  }

  const transporter = nodemailer.createTransport({
    service: smtpService || "gmail",
    auth: {
      user: smtpMail,
      pass: smtpPassword,
    },
  });

  const mailOptions = {
    from: `"LMS Admissions" <${smtpMail}>`,
    to: to || email,
    subject,
    text,
    html,
  };

  return transporter.sendMail(mailOptions);
};

export default sendMail;
