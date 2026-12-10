import mongoose from "mongoose";
import Attendance from "./attendanceModel.js";
import AttendanceSession from "./attendanceSessionModel.js";
import CourseAssignment from "../courseAssignment/courseAssignmentModel.js";
import CourseEnrollment from "../courseEnrollment/courseEnrollmentModel.js";
import Student from "../student/studentModel.js";
import Teacher from "../teachers/teacherModule.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const VALID_ATTENDANCE_STATUSES = ["Present", "Absent", "Late", "Leave"];
const VALID_SESSION_STATUSES = ["Scheduled", "Completed", "Cancelled"];
const VALID_SESSION_TYPES = ["Lecture", "Lab", "Tutorial", "Seminar"];

// Consistent university-wide attendance policy (Leave excluded by default)
const EXCLUDE_LEAVE_FROM_TOTAL =
  process.env.EXCLUDE_LEAVE_FROM_ATTENDANCE !== "false";

const SESSION_POPULATE = [
  {
    path: "courseAssignment",
    select: "teacher course program semester academicYear section status",
    populate: [
      { path: "teacher", select: "teacherId name email designation status" },
      { path: "course", select: "courseName courseCode creditHours status" },
      { path: "program", select: "programName programCode degreeLevel" },
      { path: "semester", select: "semesterName semesterNumber status" },
    ],
  },
  { path: "teacher", select: "teacherId name email designation status" },
  { path: "createdBy", select: "userId email role" },
  { path: "cancelledBy", select: "userId email role" },
];

const ATTENDANCE_POPULATE = [
  {
    path: "student",
    select: "studentId department program currentSemester status user",
    populate: [{ path: "user", select: "userId email role" }],
  },
  {
    path: "session",
    select:
      "courseAssignment teacher sessionDate startTime endTime topic sessionType status",
    populate: [
      {
        path: "courseAssignment",
        select: "course program semester academicYear section status",
        populate: [
          { path: "course", select: "courseName courseCode creditHours" },
          { path: "semester", select: "semesterName semesterNumber" },
        ],
      },
      { path: "teacher", select: "teacherId name email" },
    ],
  },
  { path: "markedBy", select: "userId email role" },
];

// --- Helpers ---

const validateObjectId = (id, label) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ErrorHandler(`Invalid ${label} ID`, 400);
  }
};

const parseValidDate = (value, label = "sessionDate") => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) {
    throw new ErrorHandler(`Valid ${label} is required`, 400);
  }
  return date;
};

const isFutureDate = (dateValue) => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return true;
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  return date > endOfToday;
};

const isPrivilegedUser = (role) => role === "admin" || role === "faculty";

const getTeacherProfileForUser = async (userId) => {
  const teacher = await Teacher.findOne({ user: userId });
  if (!teacher) {
    throw new ErrorHandler("Teacher profile not found", 404);
  }
  if (teacher.status !== "Active") {
    throw new ErrorHandler("Teacher account is not active", 403);
  }
  return teacher;
};

const ensureTeacherAssignedToAssignment = async (req, assignment) => {
  if (isPrivilegedUser(req.user.role)) return null;
  if (req.user.role !== "teacher") {
    throw new ErrorHandler("You are not authorised to perform this action", 403);
  }
  const teacher = await getTeacherProfileForUser(req.user._id);
  if (String(assignment.teacher) !== String(teacher._id)) {
    throw new ErrorHandler(
      "You are not assigned to this course assignment",
      403,
    );
  }
  return teacher;
};

const buildDateRangeFilter = (fromDate, toDate) => {
  if (!fromDate && !toDate) return null;
  const range = {};
  if (fromDate) {
    range.$gte = parseValidDate(fromDate, "fromDate");
  }
  if (toDate) {
    const end = parseValidDate(toDate, "toDate");
    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return range;
};

/**
 * Calculate attendance statistics using the consistent formula:
 * Attendance Percentage = ((Present + Late) / Total Counted Classes) * 100
 */
const calculateAttendanceSummary = (records) => {
  let present = 0;
  let absent = 0;
  let late = 0;
  let leave = 0;

  for (const record of records) {
    if (record.status === "Present") present += 1;
    else if (record.status === "Absent") absent += 1;
    else if (record.status === "Late") late += 1;
    else if (record.status === "Leave") leave += 1;
  }

  const totalCountedClasses = EXCLUDE_LEAVE_FROM_TOTAL
    ? present + absent + late
    : present + absent + late + leave;

  const attendancePercentage =
    totalCountedClasses > 0
      ? Number((((present + late) / totalCountedClasses) * 100).toFixed(2))
      : 0;

  return {
    totalRecords: records.length,
    totalCountedClasses,
    present,
    absent,
    late,
    leave,
    attendedClasses: present + late,
    attendancePercentage,
    leavePolicy: EXCLUDE_LEAVE_FROM_TOTAL
      ? "Leave excluded from total counted classes"
      : "Leave included in total counted classes",
  };
};

const validateSessionAndAssignmentForMarking = async (req, sessionId) => {
  validateObjectId(sessionId, "session");

  // 1. Attendance Session must exist and must not be cancelled
  const session = await AttendanceSession.findById(sessionId);
  if (!session) {
    throw new ErrorHandler("Attendance session not found", 404);
  }
  if (session.status === "Cancelled") {
    throw new ErrorHandler(
      "Cannot mark or modify attendance for a cancelled session",
      400,
    );
  }

  // 8. Attendance must not be marked for a future date or invalid session
  if (isFutureDate(session.sessionDate)) {
    throw new ErrorHandler(
      "Attendance cannot be marked for a future date",
      400,
    );
  }

  // 10. Completed session modifications only allowed for authorized users (admin/faculty)
  if (session.status === "Completed" && !isPrivilegedUser(req.user.role)) {
    throw new ErrorHandler(
      "Session is already completed; only admin or faculty can modify attendance",
      403,
    );
  }

  // 2. Course Assignment must exist and have Active status
  const assignment = await CourseAssignment.findById(session.courseAssignment);
  if (!assignment) {
    throw new ErrorHandler("Course assignment not found", 404);
  }
  if (assignment.status !== "Active") {
    throw new ErrorHandler("Course assignment is not active", 400);
  }

  // 3. Teacher marking attendance must be assigned to the Course Assignment
  await ensureTeacherAssignedToAssignment(req, assignment);

  return { session, assignment };
};

// ==========================================
// A. Attendance Session APIs
// ==========================================

export const createAttendanceSession = AsyncHandler(async (req, res, next) => {
  const {
    courseAssignment,
    sessionDate,
    startTime,
    endTime,
    topic,
    sessionType,
    remarks,
  } = req.body || {};

  if (!courseAssignment || !sessionDate) {
    return next(
      new ErrorHandler("courseAssignment and sessionDate are required", 400),
    );
  }

  validateObjectId(courseAssignment, "courseAssignment");
  const parsedDate = parseValidDate(sessionDate, "sessionDate");

  if (sessionType && !VALID_SESSION_TYPES.includes(sessionType)) {
    return next(
      new ErrorHandler(
        `Invalid sessionType. Allowed values: ${VALID_SESSION_TYPES.join(", ")}`,
        400,
      ),
    );
  }

  const assignment = await CourseAssignment.findById(courseAssignment);
  if (!assignment) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }
  if (assignment.status !== "Active") {
    return next(new ErrorHandler("Course assignment is not active", 400));
  }

  await ensureTeacherAssignedToAssignment(req, assignment);

  const session = await AttendanceSession.create({
    courseAssignment: assignment._id,
    teacher: assignment.teacher,
    sessionDate: parsedDate,
    startTime,
    endTime,
    topic,
    sessionType: sessionType || "Lecture",
    remarks,
    createdBy: req.user._id,
  });

  const populatedSession = await AttendanceSession.findById(
    session._id,
  ).populate(SESSION_POPULATE);

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { session: populatedSession },
        "Attendance session created successfully",
      ),
    );
});

export const getAllAttendanceSessions = AsyncHandler(async (req, res, next) => {
  const { courseAssignment, status, teacher, fromDate, toDate } = req.query;
  const filter = {};

  if (courseAssignment) {
    validateObjectId(courseAssignment, "courseAssignment");
    filter.courseAssignment = courseAssignment;
  }

  if (status) {
    if (!VALID_SESSION_STATUSES.includes(status)) {
      return next(new ErrorHandler("Invalid session status filter", 400));
    }
    filter.status = status;
  }

  const dateRange = buildDateRangeFilter(fromDate, toDate);
  if (dateRange) {
    filter.sessionDate = dateRange;
  }

  if (req.user.role === "teacher") {
    const teacherProfile = await getTeacherProfileForUser(req.user._id);
    filter.teacher = teacherProfile._id;
  } else if (teacher) {
    validateObjectId(teacher, "teacher");
    filter.teacher = teacher;
  }

  const sessions = await AttendanceSession.find(filter)
    .populate(SESSION_POPULATE)
    .sort({ sessionDate: -1, createdAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { sessions },
        "Attendance sessions fetched successfully",
      ),
    );
});

export const getSingleAttendanceSession = AsyncHandler(
  async (req, res, next) => {
    const { id } = req.params;
    validateObjectId(id, "session");

    const session = await AttendanceSession.findById(id).populate(
      SESSION_POPULATE,
    );
    if (!session) {
      return next(new ErrorHandler("Attendance session not found", 404));
    }

    if (req.user.role === "teacher") {
      const teacherProfile = await getTeacherProfileForUser(req.user._id);
      if (
        String(session.teacher._id || session.teacher) !==
        String(teacherProfile._id)
      ) {
        return next(
          new ErrorHandler("You are not authorised to view this session", 403),
        );
      }
    }

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { session },
          "Attendance session fetched successfully",
        ),
      );
  },
);

export const getCourseAttendanceSessions = AsyncHandler(
  async (req, res, next) => {
    const { assignmentId } = req.params;
    const { status, fromDate, toDate } = req.query;

    validateObjectId(assignmentId, "courseAssignment");
    const assignment = await CourseAssignment.findById(assignmentId);
    if (!assignment) {
      return next(new ErrorHandler("Course assignment not found", 404));
    }

    if (req.user.role === "teacher") {
      await ensureTeacherAssignedToAssignment(req, assignment);
    } else if (req.user.role === "student") {
      const student = await Student.findOne({ user: req.user._id });
      if (!student) {
        return next(new ErrorHandler("Student profile not found", 404));
      }
      const enrolled = await CourseEnrollment.exists({
        student: student._id,
        courseAssignment: assignmentId,
        status: "Enrolled",
      });
      if (!enrolled) {
        return next(
          new ErrorHandler("You are not enrolled in this course", 403),
        );
      }
    }

    const filter = { courseAssignment: assignmentId };
    if (status) {
      if (!VALID_SESSION_STATUSES.includes(status)) {
        return next(new ErrorHandler("Invalid session status filter", 400));
      }
      filter.status = status;
    }

    const dateRange = buildDateRangeFilter(fromDate, toDate);
    if (dateRange) {
      filter.sessionDate = dateRange;
    }

    const sessions = await AttendanceSession.find(filter)
      .populate(SESSION_POPULATE)
      .sort({ sessionDate: -1, createdAt: -1 });

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { sessions },
          "Course attendance sessions fetched successfully",
        ),
      );
  },
);

export const updateAttendanceSession = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "session");

  const session = await AttendanceSession.findById(id);
  if (!session) {
    return next(new ErrorHandler("Attendance session not found", 404));
  }

  if (session.status === "Cancelled") {
    return next(
      new ErrorHandler("Cannot update a cancelled attendance session", 400),
    );
  }

  if (session.status === "Completed" && !isPrivilegedUser(req.user.role)) {
    return next(
      new ErrorHandler(
        "Completed session can only be modified by admin or faculty",
        403,
      ),
    );
  }

  const assignment = await CourseAssignment.findById(session.courseAssignment);
  if (!assignment) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }
  await ensureTeacherAssignedToAssignment(req, assignment);

  const { sessionDate, startTime, endTime, topic, sessionType, remarks, status } =
    req.body || {};

  if (sessionDate !== undefined) {
    session.sessionDate = parseValidDate(sessionDate, "sessionDate");
  }
  if (startTime !== undefined) session.startTime = startTime;
  if (endTime !== undefined) session.endTime = endTime;
  if (topic !== undefined) session.topic = topic;
  if (remarks !== undefined) session.remarks = remarks;

  if (sessionType !== undefined) {
    if (!VALID_SESSION_TYPES.includes(sessionType)) {
      return next(
        new ErrorHandler(
          `Invalid sessionType. Allowed values: ${VALID_SESSION_TYPES.join(", ")}`,
          400,
        ),
      );
    }
    session.sessionType = sessionType;
  }

  if (status !== undefined) {
    if (status === "Cancelled") {
      return next(
        new ErrorHandler("Use the cancel endpoint to cancel a session", 400),
      );
    }
    if (!["Scheduled", "Completed"].includes(status)) {
      return next(new ErrorHandler("Invalid session status", 400));
    }
    session.status = status;
  }

  await session.save();

  const updatedSession = await AttendanceSession.findById(session._id).populate(
    SESSION_POPULATE,
  );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { session: updatedSession },
        "Attendance session updated successfully",
      ),
    );
});

export const cancelAttendanceSession = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "session");

  const session = await AttendanceSession.findById(id);
  if (!session) {
    return next(new ErrorHandler("Attendance session not found", 404));
  }

  if (session.status === "Cancelled") {
    return next(
      new ErrorHandler("Attendance session is already cancelled", 400),
    );
  }

  if (session.status === "Completed" && !isPrivilegedUser(req.user.role)) {
    return next(
      new ErrorHandler(
        "Completed session can only be cancelled by admin or faculty",
        403,
      ),
    );
  }

  const assignment = await CourseAssignment.findById(session.courseAssignment);
  if (assignment) {
    await ensureTeacherAssignedToAssignment(req, assignment);
  } else if (!isPrivilegedUser(req.user.role)) {
    return next(new ErrorHandler("Course assignment not found", 404));
  }

  session.status = "Cancelled";
  session.cancelledBy = req.user._id;
  session.cancelledAt = new Date();
  session.cancellationReason = req.body?.cancellationReason || "";

  await session.save();

  const cancelledSession = await AttendanceSession.findById(
    session._id,
  ).populate(SESSION_POPULATE);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { session: cancelledSession },
        "Attendance session cancelled successfully",
      ),
    );
});

// ==========================================
// B. Attendance Record APIs
// ==========================================

export const markSessionAttendance = AsyncHandler(async (req, res, next) => {
  const { sessionId } = req.params;
  const { session, assignment } = await validateSessionAndAssignmentForMarking(
    req,
    sessionId,
  );

  // Support both { records: [...] } and single { student, status, remarks }
  let inputRecords = req.body?.records;
  if (!inputRecords && req.body?.student) {
    inputRecords = [
      {
        student: req.body.student,
        status: req.body.status,
        remarks: req.body.remarks,
      },
    ];
  }

  if (!Array.isArray(inputRecords) || inputRecords.length === 0) {
    return next(
      new ErrorHandler(
        "At least one attendance record (records array) is required",
        400,
      ),
    );
  }

  const seenStudentIds = new Set();
  const studentIds = [];

  for (const item of inputRecords) {
    if (!item?.student || !item?.status) {
      return next(
        new ErrorHandler("Each record must include student and status", 400),
      );
    }
    validateObjectId(item.student, "student");

    // 7. Allowed attendance status values
    if (!VALID_ATTENDANCE_STATUSES.includes(item.status)) {
      return next(
        new ErrorHandler(
          `Invalid attendance status '${item.status}'. Allowed values: ${VALID_ATTENDANCE_STATUSES.join(", ")}`,
          400,
        ),
      );
    }

    const idStr = String(item.student);
    if (seenStudentIds.has(idStr)) {
      return next(
        new ErrorHandler(
          `Duplicate attendance record for student ${idStr} in request`,
          400,
        ),
      );
    }
    seenStudentIds.add(idStr);
    studentIds.push(idStr);
  }

  // 4. Students must exist and have Active status
  const students = await Student.find({ _id: { $in: studentIds } }).select(
    "_id studentId status",
  );
  const studentMap = new Map(students.map((s) => [String(s._id), s]));

  for (const idStr of studentIds) {
    const student = studentMap.get(idStr);
    if (!student) {
      return next(new ErrorHandler(`Student ${idStr} not found`, 404));
    }
    if (student.status !== "Active") {
      return next(
        new ErrorHandler(
          `Student ${student.studentId} does not have an Active status`,
          400,
        ),
      );
    }
  }

  // 5. Students must be enrolled in the relevant Course Assignment
  const enrollments = await CourseEnrollment.find({
    courseAssignment: assignment._id,
    student: { $in: studentIds },
    status: "Enrolled",
  }).select("student");
  const enrolledSet = new Set(enrollments.map((e) => String(e.student)));

  for (const idStr of studentIds) {
    if (!enrolledSet.has(idStr)) {
      const student = studentMap.get(idStr);
      return next(
        new ErrorHandler(
          `Student ${student.studentId} is not enrolled in this course assignment`,
          400,
        ),
      );
    }
  }

  // 6. Student must not have duplicate attendance records for the same session
  const existingRecords = await Attendance.find({
    session: session._id,
    student: { $in: studentIds },
  }).select("student");

  if (existingRecords.length > 0) {
    const existingStudentId = String(existingRecords[0].student);
    const student = studentMap.get(existingStudentId);
    return next(
      new ErrorHandler(
        `Attendance already marked for student ${student?.studentId || existingStudentId} in this session`,
        400,
      ),
    );
  }

  const docs = inputRecords.map((item) => ({
    session: session._id,
    student: item.student,
    status: item.status,
    remarks: item.remarks?.trim() || undefined,
    markedBy: req.user._id,
  }));

  const created = await Attendance.insertMany(docs);

  if (req.body?.completeSession === true && session.status !== "Completed") {
    session.status = "Completed";
    await session.save();
  }

  const createdIds = created.map((r) => r._id);
  const populatedRecords = await Attendance.find({
    _id: { $in: createdIds },
  }).populate(ATTENDANCE_POPULATE);

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { records: populatedRecords, sessionStatus: session.status },
        "Attendance marked successfully",
      ),
    );
});

export const getSessionAttendance = AsyncHandler(async (req, res, next) => {
  const { sessionId } = req.params;
  validateObjectId(sessionId, "session");

  const session = await AttendanceSession.findById(sessionId).populate(
    SESSION_POPULATE,
  );
  if (!session) {
    return next(new ErrorHandler("Attendance session not found", 404));
  }

  if (req.user.role === "teacher") {
    const teacherProfile = await getTeacherProfileForUser(req.user._id);
    if (
      String(session.teacher._id || session.teacher) !==
      String(teacherProfile._id)
    ) {
      return next(
        new ErrorHandler(
          "You are not authorised to view attendance for this session",
          403,
        ),
      );
    }
  }

  const records = await Attendance.find({ session: sessionId })
    .populate(ATTENDANCE_POPULATE)
    .sort({ createdAt: 1 });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        session,
        records,
        summary: calculateAttendanceSummary(records),
      },
      "Session attendance fetched successfully",
    ),
  );
});

export const updateAttendanceRecord = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "attendance record");

  const record = await Attendance.findById(id);
  if (!record) {
    return next(new ErrorHandler("Attendance record not found", 404));
  }

  await validateSessionAndAssignmentForMarking(req, record.session);

  const { status, remarks } = req.body || {};
  if (status === undefined && remarks === undefined) {
    return next(new ErrorHandler("Provide status or remarks to update", 400));
  }

  if (status !== undefined) {
    if (!VALID_ATTENDANCE_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Invalid attendance status. Allowed values: ${VALID_ATTENDANCE_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    record.status = status;
  }

  if (remarks !== undefined) {
    record.remarks = remarks.trim();
  }

  record.markedBy = req.user._id;
  await record.save();

  const updatedRecord = await Attendance.findById(record._id).populate(
    ATTENDANCE_POPULATE,
  );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { record: updatedRecord },
        "Attendance record updated successfully",
      ),
    );
});

const fetchStudentAttendanceRecords = async ({
  studentId,
  courseAssignment,
  status,
  fromDate,
  toDate,
  teacherId = null,
}) => {
  const sessionFilter = {};
  if (courseAssignment) {
    validateObjectId(courseAssignment, "courseAssignment");
    sessionFilter.courseAssignment = courseAssignment;
  }
  if (teacherId) {
    sessionFilter.teacher = teacherId;
  }
  const dateRange = buildDateRangeFilter(fromDate, toDate);
  if (dateRange) {
    sessionFilter.sessionDate = dateRange;
  }

  const attendanceFilter = { student: studentId };
  if (status) {
    if (!VALID_ATTENDANCE_STATUSES.includes(status)) {
      throw new ErrorHandler("Invalid attendance status filter", 400);
    }
    attendanceFilter.status = status;
  }

  if (Object.keys(sessionFilter).length > 0) {
    const matchingSessions =
      await AttendanceSession.find(sessionFilter).select("_id");
    attendanceFilter.session = {
      $in: matchingSessions.map((s) => s._id),
    };
  }

  return Attendance.find(attendanceFilter)
    .populate(ATTENDANCE_POPULATE)
    .sort({ createdAt: -1 });
};

export const getMyAttendance = AsyncHandler(async (req, res, next) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    return next(new ErrorHandler("Student profile not found", 404));
  }

  const { courseAssignment, status, fromDate, toDate } = req.query;
  const records = await fetchStudentAttendanceRecords({
    studentId: student._id,
    courseAssignment,
    status,
    fromDate,
    toDate,
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        records,
        summary: calculateAttendanceSummary(records),
      },
      "My attendance fetched successfully",
    ),
  );
});

export const getStudentAttendance = AsyncHandler(async (req, res, next) => {
  const { studentId } = req.params;
  validateObjectId(studentId, "student");

  const student = await Student.findById(studentId);
  if (!student) {
    return next(new ErrorHandler("Student not found", 404));
  }

  if (
    req.user.role === "student" &&
    String(student.user) !== String(req.user._id)
  ) {
    return next(
      new ErrorHandler(
        "You are not authorised to view another student's attendance",
        403,
      ),
    );
  }

  let teacherId = null;
  if (req.user.role === "teacher") {
    const teacherProfile = await getTeacherProfileForUser(req.user._id);
    teacherId = teacherProfile._id;
  }

  const { courseAssignment, status, fromDate, toDate } = req.query;
  const records = await fetchStudentAttendanceRecords({
    studentId: student._id,
    courseAssignment,
    status,
    fromDate,
    toDate,
    teacherId,
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        records,
        summary: calculateAttendanceSummary(records),
      },
      "Student attendance fetched successfully",
    ),
  );
});

export const getCourseAttendanceRecords = AsyncHandler(
  async (req, res, next) => {
    const { assignmentId } = req.params;
    const { student, status, fromDate, toDate } = req.query;

    validateObjectId(assignmentId, "courseAssignment");
    const assignment = await CourseAssignment.findById(assignmentId);
    if (!assignment) {
      return next(new ErrorHandler("Course assignment not found", 404));
    }

    await ensureTeacherAssignedToAssignment(req, assignment);

    const sessionFilter = { courseAssignment: assignmentId };
    const dateRange = buildDateRangeFilter(fromDate, toDate);
    if (dateRange) {
      sessionFilter.sessionDate = dateRange;
    }

    const sessions = await AttendanceSession.find(sessionFilter).select("_id");
    const attendanceFilter = {
      session: { $in: sessions.map((s) => s._id) },
    };

    if (student) {
      validateObjectId(student, "student");
      attendanceFilter.student = student;
    }
    if (status) {
      if (!VALID_ATTENDANCE_STATUSES.includes(status)) {
        return next(new ErrorHandler("Invalid attendance status filter", 400));
      }
      attendanceFilter.status = status;
    }

    const records = await Attendance.find(attendanceFilter)
      .populate(ATTENDANCE_POPULATE)
      .sort({ createdAt: -1 });

    return res.status(200).json(
      new ApiResponse(
        200,
        { records },
        "Course attendance records fetched successfully",
      ),
    );
  },
);

export const getCourseAttendanceSummary = AsyncHandler(
  async (req, res, next) => {
    const { assignmentId } = req.params;
    validateObjectId(assignmentId, "courseAssignment");

    const assignment = await CourseAssignment.findById(assignmentId)
      .populate("course", "courseName courseCode creditHours")
      .populate("teacher", "teacherId name email")
      .populate("semester", "semesterName semesterNumber");

    if (!assignment) {
      return next(new ErrorHandler("Course assignment not found", 404));
    }

    await ensureTeacherAssignedToAssignment(req, assignment);

    const sessions = await AttendanceSession.find({
      courseAssignment: assignmentId,
      status: { $ne: "Cancelled" },
    }).select("_id");

    const sessionIds = sessions.map((s) => s._id);

    const [enrollments, records] = await Promise.all([
      CourseEnrollment.find({
        courseAssignment: assignmentId,
        status: "Enrolled",
      }).populate({
        path: "student",
        select: "studentId user status",
        populate: { path: "user", select: "userId email" },
      }),
      Attendance.find({ session: { $in: sessionIds } }).select(
        "student status",
      ),
    ]);

    const recordsByStudent = new Map();
    for (const record of records) {
      const key = String(record.student);
      if (!recordsByStudent.has(key)) {
        recordsByStudent.set(key, []);
      }
      recordsByStudent.get(key).push(record);
    }

    const studentSummaries = enrollments.map((enrollment) => {
      const studentObj = enrollment.student;
      const studentRecords = recordsByStudent.get(String(studentObj._id)) || [];
      return {
        student: studentObj,
        ...calculateAttendanceSummary(studentRecords),
      };
    });

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          courseAssignment: assignment,
          totalSessions: sessions.length,
          overallSummary: calculateAttendanceSummary(records),
          students: studentSummaries,
        },
        "Course attendance summary fetched successfully",
      ),
    );
  },
);

export const getStudentAttendanceSummary = AsyncHandler(
  async (req, res, next) => {
    const { studentId } = req.params;
    const { courseAssignment } = req.query;

    validateObjectId(studentId, "student");
    const student = await Student.findById(studentId).populate(
      "user",
      "userId email",
    );
    if (!student) {
      return next(new ErrorHandler("Student not found", 404));
    }

    if (
      req.user.role === "student" &&
      String(student.user._id || student.user) !== String(req.user._id)
    ) {
      return next(
        new ErrorHandler(
          "You are not authorised to view another student's attendance summary",
          403,
        ),
      );
    }

    let teacherId = null;
    if (req.user.role === "teacher") {
      const teacherProfile = await getTeacherProfileForUser(req.user._id);
      teacherId = teacherProfile._id;
    }

    const records = await fetchStudentAttendanceRecords({
      studentId: student._id,
      courseAssignment,
      teacherId,
    });

    const courseMap = new Map();
    for (const record of records) {
      const assignment = record.session?.courseAssignment;
      if (!assignment) continue;
      const key = String(assignment._id);
      if (!courseMap.has(key)) {
        courseMap.set(key, {
          courseAssignment: assignment,
          records: [],
        });
      }
      courseMap.get(key).records.push(record);
    }

    const courseBreakdown = Array.from(courseMap.values()).map((entry) => ({
      courseAssignment: entry.courseAssignment,
      ...calculateAttendanceSummary(entry.records),
    }));

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          student,
          overallSummary: calculateAttendanceSummary(records),
          courses: courseBreakdown,
        },
        "Student attendance summary fetched successfully",
      ),
    );
  },
);
