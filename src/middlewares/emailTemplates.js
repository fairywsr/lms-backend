export const approveAdmissionTemplate = (applicantName, studyProgram) => {
  return {
    subject: "Admission Application Approved",
    text: `Dear ${applicantName}, Congratulations! Your admission application for ${studyProgram} has been approved.`,
    html: `
      <h2>Admission Approved</h2>
      <p>Dear ${applicantName},</p>
      <p>Congratulations! Your admission application for <strong>${studyProgram}</strong> has been <strong>approved</strong>.</p>
      <p>Best regards,<br/>LMS Admissions Team</p>
    `,
  };
};

export const rejectAdmissionTemplate = (applicantName, studyProgram) => {
  return {
    subject: "Admission Application Rejected",
    text: `Dear ${applicantName}, Thank you for applying to ${studyProgram}. Unfortunately, your admission application has been rejected.`,
    html: `
      <h2>Admission Update</h2>
      <p>Dear ${applicantName},</p>
      <p>Thank you for applying to <strong>${studyProgram}</strong>. Unfortunately, your admission application has been <strong>rejected</strong>.</p>
      <p>Best regards,<br/>LMS Admissions Team</p>
    `,
  };
};
