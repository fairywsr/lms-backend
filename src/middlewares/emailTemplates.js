export const welcomeAdmissionTemplate = (applicantName, studyProgram) => {
  return {
    subject: "Welcome! Admission Application Received",
    text: `Dear ${applicantName}, Welcome to LMS! Thank you for submitting your admission registration form for ${studyProgram}. Our admissions team will review your application shortly.`,
    html: `
      <h2>Welcome to LMS!</h2>
      <p>Dear ${applicantName},</p>
      <p>Thank you for submitting your admission registration form for <strong>${studyProgram}</strong>.</p>
      <p>We have received your application and our admissions team will review it shortly.</p>
      <p>Best regards,<br/>LMS Admissions Team</p>
    `,
  };
};

export const approveAdmissionTemplate = (
  applicantName,
  studyProgram,
  userId,
  password,
) => {
  return {
    subject: "Admission Application Approved - Student Login Credentials",
    text: `Dear ${applicantName}, Congratulations! Your admission application for ${studyProgram} has been approved.\n\nYour Student Portal Credentials:\nStudent ID: ${userId}\nPassword: ${password}\n\nPlease keep these credentials safe and change your password after logging in.`,
    html: `
      <h2>Admission Approved</h2>
      <p>Dear ${applicantName},</p>
      <p>Congratulations! Your admission application for <strong>${studyProgram}</strong> has been <strong>approved</strong>.</p>
      <p>Your student account has been created. Use the following credentials to log in:</p>
      <ul>
        <li><strong>Student ID:</strong> ${userId}</li>
        <li><strong>Password:</strong> ${password}</li>
      </ul>
      <p>Please keep these credentials safe and change your password after your first login.</p>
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

export const facultyWelcomeTemplate = (
  memberName,
  facultyName,
  userId,
  password,
) => {
  return {
    subject: "Welcome to LMS - Faculty Account Credentials",
    text: `Dear ${memberName}, Welcome to LMS! Your faculty account for ${facultyName} has been created.\n\nYour Faculty Portal Credentials:\nFaculty ID: ${userId}\nPassword: ${password}\n\nPlease keep these credentials safe and change your password after logging in.`,
    html: `
      <h2>Welcome to LMS!</h2>
      <p>Dear ${memberName},</p>
      <p>Your faculty account for <strong>${facultyName}</strong> has been created.</p>
      <p>Use the following credentials to log in:</p>
      <ul>
        <li><strong>Faculty ID:</strong> ${userId}</li>
        <li><strong>Password:</strong> ${password}</li>
      </ul>
      <p>Please keep these credentials safe and change your password after your first login.</p>
      <p>Best regards,<br/>LMS Admin Team</p>
    `,
  };
};

export const teacherWelcomeTemplate = (
  teacherName,
  departmentName,
  teacherId,
  password,
) => {
  return {
    subject: "Welcome to LMS - University Teacher Account Credentials",
    text: `Dear ${teacherName}, Welcome to LMS! Your teacher account for ${departmentName} has been created.\n\nYour University Teacher Portal Credentials:\nTeacher ID: ${teacherId}\nPassword: ${password}\n\nPlease keep these credentials safe and change your password after logging in.`,
    html: `
      <h2>Welcome to LMS!</h2>
      <p>Dear ${teacherName},</p>
      <p>Your university teacher account for <strong>${departmentName}</strong> has been created.</p>
      <p>Use the following credentials to log in:</p>
      <ul>
        <li><strong>Teacher ID:</strong> ${teacherId}</li>
        <li><strong>Password:</strong> ${password}</li>
      </ul>
      <p>Please keep these credentials safe and change your password after your first login.</p>
      <p>Best regards,<br/>LMS Admin Team</p>
    `,
  };
};
