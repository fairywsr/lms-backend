import mongoose from "mongoose";
import Class from "./classModel.js";
import Classroom from "./classRoomModel.js";
import ClassEnrollment from "./classManagementModel.js";
import Program from "../program/programModel.js";
import Semester from "../semester/semesterModel.js";
import Student from "../student/studentModel.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/apiResponse.js";
import ErrorHandler from "../../utils/apiError.js";

const VALID_CLASS_STATUSES = ["Active", "Inactive", "Completed"];
const VALID_ROOM_TYPES = ["Classroom", "Lab", "Auditorium"];
const VALID_ROOM_STATUSES = ["Available", "Occupied", "Maintenance", "Inactive"];
const VALID_ENROLLMENT_STATUSES = ["Active", "Transferred", "Completed"];
const SECTION_REGEX = /^[A-Z]$/;

const CLASS_POPULATE = [
  {
    path: "program",
    select: "programName programCode degreeLevel totalSemesters status",
  },
  {
    path: "semester",
    select: "semesterName semesterNumber status",
  },
  {
    path: "room",
    select: "roomNumber building floor capacity roomType status",
  },
];

const CLASS_STUDENT_POPULATE = {
  path: "student",
  select: "studentId department program currentSemester status user",
  populate: [
    { path: "user", select: "userId email role" },
    { path: "department", select: "departmentName departmentCode" },
    { path: "program", select: "programName programCode degreeLevel" },
    { path: "currentSemester", select: "semesterName semesterNumber status" },
  ],
};

const validateObjectId = (id, label) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ErrorHandler(`Invalid ${label} ID`, 400);
  }
};

const validatePositiveNumber = (value, label) => {
  const parsed = Number(value);
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    !Number.isFinite(parsed) ||
    parsed <= 0
  ) {
    throw new ErrorHandler(`${label} must be greater than zero`, 400);
  }
  return parsed;
};

const normalizeAndValidateSection = (section) => {
  if (typeof section !== "string" || !section.trim()) {
    throw new ErrorHandler("Section is required", 400);
  }
  const normalized = section.trim().toUpperCase();
  if (!SECTION_REGEX.test(normalized)) {
    throw new ErrorHandler(
      "Invalid section name. Section must be a single letter (A, B, C, etc.)",
      400,
    );
  }
  return normalized;
};

const validateProgramAndSemester = async (programId, semesterId) => {
  validateObjectId(programId, "program");
  validateObjectId(semesterId, "semester");

  const [existingProgram, existingSemester] = await Promise.all([
    Program.findById(programId),
    Semester.findById(semesterId),
  ]);

  if (!existingProgram) {
    throw new ErrorHandler("Program not found", 404);
  }
  if (existingProgram.status !== "Active") {
    throw new ErrorHandler("Selected program is not Active", 400);
  }

  if (!existingSemester) {
    throw new ErrorHandler("Semester not found", 404);
  }
  if (String(existingSemester.program) !== String(existingProgram._id)) {
    throw new ErrorHandler(
      "Selected semester does not belong to the selected program",
      400,
    );
  }

  if (
    existingSemester.semesterNumber < 1 ||
    existingSemester.semesterNumber > existingProgram.totalSemesters
  ) {
    throw new ErrorHandler(
      `Semester number (${existingSemester.semesterNumber}) is outside the program's allowed semester range (1-${existingProgram.totalSemesters})`,
      400,
    );
  }

  return { existingProgram, existingSemester };
};

const validateClassroomForClass = async (
  roomId,
  classCapacity,
  currentRoomId = null,
) => {
  validateObjectId(roomId, "classroom");
  const classroom = await Classroom.findById(roomId);
  if (!classroom) {
    throw new ErrorHandler("Assigned classroom not found", 404);
  }

  const isSameRoom =
    currentRoomId && String(classroom._id) === String(currentRoomId);
  if (!isSameRoom && classroom.status !== "Available") {
    throw new ErrorHandler(
      `Assigned classroom is not available (current status: ${classroom.status})`,
      400,
    );
  }

  if (classroom.capacity < classCapacity) {
    throw new ErrorHandler(
      `Classroom capacity (${classroom.capacity}) cannot be less than class capacity (${classCapacity})`,
      400,
    );
  }

  return classroom;
};

const validateStudentsForClass = async (
  studentIds,
  programId,
  semesterId,
  classCapacity,
  existingClassId = null,
) => {
  if (!Array.isArray(studentIds)) {
    throw new ErrorHandler("students must be an array of student IDs", 400);
  }

  const uniqueStudentIds = [...new Set(studentIds.map((id) => String(id)))];
  for (const studentId of uniqueStudentIds) {
    validateObjectId(studentId, "student");
  }

  if (uniqueStudentIds.length === 0) {
    return [];
  }

  const students = await Student.find({ _id: { $in: uniqueStudentIds } });
  if (students.length !== uniqueStudentIds.length) {
    throw new ErrorHandler("One or more students were not found", 404);
  }

  for (const student of students) {
    if (student.status !== "Active") {
      throw new ErrorHandler(
        `Student ${student.studentId} is not Active and cannot be assigned`,
        400,
      );
    }
    if (String(student.program) !== String(programId)) {
      throw new ErrorHandler(
        `Student ${student.studentId} does not belong to the selected program`,
        400,
      );
    }
    if (
      !student.currentSemester ||
      String(student.currentSemester) !== String(semesterId)
    ) {
      throw new ErrorHandler(
        `Student ${student.studentId} does not belong to the selected semester`,
        400,
      );
    }
  }

  let currentActiveCount = 0;
  if (existingClassId) {
    const existingActiveEnrollments = await ClassEnrollment.find({
      class: existingClassId,
      status: "Active",
    }).select("student");

    const alreadyActiveSet = new Set(
      existingActiveEnrollments.map((entry) => String(entry.student)),
    );
    const duplicateStudents = uniqueStudentIds.filter((id) =>
      alreadyActiveSet.has(id),
    );
    if (duplicateStudents.length > 0) {
      throw new ErrorHandler(
        "One or more selected students are already actively assigned to this class",
        400,
      );
    }
    currentActiveCount = existingActiveEnrollments.length;
  }

  if (currentActiveCount + uniqueStudentIds.length > classCapacity) {
    throw new ErrorHandler(
      `Number of students (${currentActiveCount + uniqueStudentIds.length}) exceeds class capacity (${classCapacity})`,
      400,
    );
  }

  return uniqueStudentIds;
};

const releaseClassroomIfOccupied = async (roomId) => {
  if (!roomId) return;
  await Classroom.findOneAndUpdate(
    { _id: roomId, status: "Occupied" },
    { status: "Available" },
  );
};

// ==========================================
// CLASS MANAGEMENT CONTROLLERS
// ==========================================

export const createClass = AsyncHandler(async (req, res, next) => {
  const {
    className,
    program,
    semester,
    section,
    academicYear,
    capacity,
    room,
    students,
  } = req.body || {};

  if (
    !program ||
    !semester ||
    !section ||
    !academicYear ||
    capacity === undefined
  ) {
    return next(
      new ErrorHandler(
        "program, semester, section, academicYear, and capacity are required",
        400,
      ),
    );
  }

  if (typeof academicYear !== "string" || !academicYear.trim()) {
    return next(new ErrorHandler("academicYear must be a valid string", 400));
  }

  const normalizedYear = academicYear.trim();
  const normalizedSection = normalizeAndValidateSection(section);
  const numericCapacity = validatePositiveNumber(capacity, "Class capacity");

  const { existingProgram, existingSemester } =
    await validateProgramAndSemester(program, semester);

  const duplicateClass = await Class.findOne({
    program: existingProgram._id,
    semester: existingSemester._id,
    section: normalizedSection,
    academicYear: normalizedYear,
  });

  if (duplicateClass) {
    return next(
      new ErrorHandler(
        "A class with this section already exists for the selected program, semester, and academic year",
        400,
      ),
    );
  }

  let classroom = null;
  if (room) {
    classroom = await validateClassroomForClass(room, numericCapacity);
  }

  let validatedStudentIds = [];
  if (students !== undefined) {
    validatedStudentIds = await validateStudentsForClass(
      students,
      existingProgram._id,
      existingSemester._id,
      numericCapacity,
    );
  }

  const resolvedClassName =
    typeof className === "string" && className.trim()
      ? className.trim()
      : `${existingProgram.programCode}-Sem${existingSemester.semesterNumber}-${normalizedSection} (${normalizedYear})`;

  const createdClass = await Class.create({
    className: resolvedClassName,
    program: existingProgram._id,
    semester: existingSemester._id,
    section: normalizedSection,
    academicYear: normalizedYear,
    capacity: numericCapacity,
    room: classroom ? classroom._id : null,
  });

  if (classroom) {
    classroom.status = "Occupied";
    await classroom.save();
  }

  if (validatedStudentIds.length > 0) {
    await ClassEnrollment.insertMany(
      validatedStudentIds.map((studentId) => ({
        student: studentId,
        class: createdClass._id,
        status: "Active",
      })),
    );
  }

  const populatedClass = await Class.findById(createdClass._id).populate(
    CLASS_POPULATE,
  );

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        class: populatedClass,
        enrolledStudentsCount: validatedStudentIds.length,
      },
      "Class created successfully",
    ),
  );
});

export const getAllClasses = AsyncHandler(async (req, res, next) => {
  const { program, semester, academicYear, section, status, room } = req.query;
  const filter = {};

  if (program) {
    validateObjectId(program, "program");
    filter.program = program;
  }
  if (semester) {
    validateObjectId(semester, "semester");
    filter.semester = semester;
  }
  if (room) {
    validateObjectId(room, "classroom");
    filter.room = room;
  }
  if (academicYear) {
    filter.academicYear = String(academicYear).trim();
  }
  if (section) {
    filter.section = normalizeAndValidateSection(section);
  }
  if (status) {
    if (!VALID_CLASS_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Invalid status. Allowed values: ${VALID_CLASS_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  }

  const classes = await Class.find(filter)
    .populate(CLASS_POPULATE)
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(new ApiResponse(200, { classes }, "All classes fetched successfully"));
});

export const getSingleClass = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "class");

  const classDoc = await Class.findById(id).populate(CLASS_POPULATE);
  if (!classDoc) {
    return next(new ErrorHandler("Class not found", 404));
  }

  const enrolledStudentsCount = await ClassEnrollment.countDocuments({
    class: classDoc._id,
    status: "Active",
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      { class: classDoc, enrolledStudentsCount },
      "Class details fetched successfully",
    ),
  );
});

export const getClassesByProgram = AsyncHandler(async (req, res, next) => {
  const { programId } = req.params;
  const { status, academicYear, semester } = req.query;

  validateObjectId(programId, "program");
  const program = await Program.findById(programId);
  if (!program) {
    return next(new ErrorHandler("Program not found", 404));
  }

  const filter = { program: programId };
  if (status) {
    if (!VALID_CLASS_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Invalid status. Allowed values: ${VALID_CLASS_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  }
  if (academicYear) {
    filter.academicYear = String(academicYear).trim();
  }
  if (semester) {
    validateObjectId(semester, "semester");
    filter.semester = semester;
  }

  const classes = await Class.find(filter)
    .populate(CLASS_POPULATE)
    .sort({ academicYear: -1, section: 1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { classes },
        "Program classes fetched successfully",
      ),
    );
});

export const getClassesBySemester = AsyncHandler(async (req, res, next) => {
  const { semesterId } = req.params;
  const { status, academicYear } = req.query;

  validateObjectId(semesterId, "semester");
  const semester = await Semester.findById(semesterId);
  if (!semester) {
    return next(new ErrorHandler("Semester not found", 404));
  }

  const filter = { semester: semesterId };
  if (status) {
    if (!VALID_CLASS_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Invalid status. Allowed values: ${VALID_CLASS_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  }
  if (academicYear) {
    filter.academicYear = String(academicYear).trim();
  }

  const classes = await Class.find(filter)
    .populate(CLASS_POPULATE)
    .sort({ academicYear: -1, section: 1 });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { classes },
        "Semester classes fetched successfully",
      ),
    );
});

export const getClassStudents = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.query;

  validateObjectId(id, "class");
  const classDoc = await Class.findById(id).populate(CLASS_POPULATE);
  if (!classDoc) {
    return next(new ErrorHandler("Class not found", 404));
  }

  const filter = { class: id };
  if (status && status !== "all") {
    if (!VALID_ENROLLMENT_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Invalid enrollment status. Allowed values: ${VALID_ENROLLMENT_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  } else if (!status) {
    filter.status = "Active";
  }

  const enrollments = await ClassEnrollment.find(filter)
    .populate(CLASS_STUDENT_POPULATE)
    .sort({ assignedAt: 1 });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        class: classDoc,
        totalStudents: enrollments.length,
        students: enrollments,
      },
      "Class students fetched successfully",
    ),
  );
});

export const assignStudentsToClass = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { students } = req.body || {};

  validateObjectId(id, "class");
  if (!Array.isArray(students) || students.length === 0) {
    return next(
      new ErrorHandler(
        "students must be a non-empty array of student IDs",
        400,
      ),
    );
  }

  const classDoc = await Class.findById(id);
  if (!classDoc) {
    return next(new ErrorHandler("Class not found", 404));
  }
  if (classDoc.status !== "Active") {
    return next(
      new ErrorHandler("Students can only be assigned to an Active class", 400),
    );
  }

  const validatedStudentIds = await validateStudentsForClass(
    students,
    classDoc.program,
    classDoc.semester,
    classDoc.capacity,
    classDoc._id,
  );

  // Reactivate previously transferred/completed records if present, otherwise create new
  const existingInactive = await ClassEnrollment.find({
    class: classDoc._id,
    student: { $in: validatedStudentIds },
    status: { $ne: "Active" },
  });

  const inactiveMap = new Set(
    existingInactive.map((entry) => String(entry.student)),
  );

  if (existingInactive.length > 0) {
    await ClassEnrollment.updateMany(
      { _id: { $in: existingInactive.map((entry) => entry._id) } },
      { status: "Active", assignedAt: new Date() },
    );
  }

  const newStudentIds = validatedStudentIds.filter(
    (studentId) => !inactiveMap.has(studentId),
  );

  if (newStudentIds.length > 0) {
    await ClassEnrollment.insertMany(
      newStudentIds.map((studentId) => ({
        student: studentId,
        class: classDoc._id,
        status: "Active",
      })),
    );
  }

  const enrollments = await ClassEnrollment.find({
    class: classDoc._id,
    student: { $in: validatedStudentIds },
    status: "Active",
  }).populate(CLASS_STUDENT_POPULATE);

  const totalActiveStudents = await ClassEnrollment.countDocuments({
    class: classDoc._id,
    status: "Active",
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        assignedStudents: enrollments,
        totalStudents: totalActiveStudents,
      },
      "Students assigned to class successfully",
    ),
  );
});

export const updateClass = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "class");

  const classDoc = await Class.findById(id);
  if (!classDoc) {
    return next(new ErrorHandler("Class not found", 404));
  }

  const {
    className,
    program,
    semester,
    section,
    academicYear,
    capacity,
    room,
  } = req.body || {};

  const targetProgram = program ?? classDoc.program;
  const targetSemester = semester ?? classDoc.semester;
  const targetSection =
    section !== undefined
      ? normalizeAndValidateSection(section)
      : classDoc.section;
  const targetAcademicYear =
    academicYear !== undefined ? String(academicYear).trim() : classDoc.academicYear;

  if (!targetAcademicYear) {
    return next(new ErrorHandler("academicYear cannot be empty", 400));
  }

  const targetCapacity =
    capacity !== undefined
      ? validatePositiveNumber(capacity, "Class capacity")
      : classDoc.capacity;

  const programOrSemesterChanged =
    String(targetProgram) !== String(classDoc.program) ||
    String(targetSemester) !== String(classDoc.semester);

  if (programOrSemesterChanged) {
    const activeStudentsCount = await ClassEnrollment.countDocuments({
      class: classDoc._id,
      status: "Active",
    });
    if (activeStudentsCount > 0) {
      return next(
        new ErrorHandler(
          "Cannot change program or semester while active students are assigned to this class",
          400,
        ),
      );
    }
    await validateProgramAndSemester(targetProgram, targetSemester);
  }

  if (capacity !== undefined) {
    const activeStudentsCount = await ClassEnrollment.countDocuments({
      class: classDoc._id,
      status: "Active",
    });
    if (targetCapacity < activeStudentsCount) {
      return next(
        new ErrorHandler(
          `Class capacity (${targetCapacity}) cannot be less than currently enrolled students (${activeStudentsCount})`,
          400,
        ),
      );
    }
  }

  const duplicateClass = await Class.findOne({
    _id: { $ne: classDoc._id },
    program: targetProgram,
    semester: targetSemester,
    section: targetSection,
    academicYear: targetAcademicYear,
  });
  if (duplicateClass) {
    return next(
      new ErrorHandler(
        "Another class with this section already exists for the selected program, semester, and academic year",
        400,
      ),
    );
  }

  const previousRoomId = classDoc.room;
  let nextRoomId = previousRoomId;

  if (room !== undefined) {
    if (room === null || room === "") {
      nextRoomId = null;
    } else {
      const validatedRoom = await validateClassroomForClass(
        room,
        targetCapacity,
        previousRoomId,
      );
      nextRoomId = validatedRoom._id;
    }
  } else if (previousRoomId && capacity !== undefined) {
    await validateClassroomForClass(
      previousRoomId,
      targetCapacity,
      previousRoomId,
    );
  }

  if (className !== undefined) {
    if (typeof className !== "string" || !className.trim()) {
      return next(new ErrorHandler("className cannot be empty", 400));
    }
    classDoc.className = className.trim();
  }

  classDoc.program = targetProgram;
  classDoc.semester = targetSemester;
  classDoc.section = targetSection;
  classDoc.academicYear = targetAcademicYear;
  classDoc.capacity = targetCapacity;
  classDoc.room = nextRoomId;

  await classDoc.save();

  if (
    previousRoomId &&
    (!nextRoomId || String(previousRoomId) !== String(nextRoomId))
  ) {
    await releaseClassroomIfOccupied(previousRoomId);
  }

  if (
    nextRoomId &&
    classDoc.status === "Active" &&
    (!previousRoomId || String(previousRoomId) !== String(nextRoomId))
  ) {
    await Classroom.findByIdAndUpdate(nextRoomId, { status: "Occupied" });
  }

  const updatedClass = await Class.findById(classDoc._id).populate(
    CLASS_POPULATE,
  );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { class: updatedClass },
        "Class updated successfully",
      ),
    );
});

export const updateClassStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.body || {};

  validateObjectId(id, "class");
  const classDoc = await Class.findById(id);
  if (!classDoc) {
    return next(new ErrorHandler("Class not found", 404));
  }

  const nextStatus =
    status !== undefined
      ? status
      : classDoc.status === "Active"
        ? "Inactive"
        : "Active";

  if (!VALID_CLASS_STATUSES.includes(nextStatus)) {
    return next(
      new ErrorHandler(
        `Invalid status. Allowed values: ${VALID_CLASS_STATUSES.join(", ")}`,
        400,
      ),
    );
  }

  if (nextStatus === classDoc.status) {
    const populatedSame = await Class.findById(classDoc._id).populate(
      CLASS_POPULATE,
    );
    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { class: populatedSame },
          `Class is already ${nextStatus}`,
        ),
      );
  }

  if (nextStatus === "Active" && classDoc.room) {
    const roomDoc = await validateClassroomForClass(
      classDoc.room,
      classDoc.capacity,
    );
    roomDoc.status = "Occupied";
    await roomDoc.save();
  } else if (
    (nextStatus === "Inactive" || nextStatus === "Completed") &&
    classDoc.room
  ) {
    await releaseClassroomIfOccupied(classDoc.room);
  }

  classDoc.status = nextStatus;
  await classDoc.save();

  const updatedClass = await Class.findById(classDoc._id).populate(
    CLASS_POPULATE,
  );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { class: updatedClass },
        `Class status updated to ${nextStatus}`,
      ),
    );
});

export const assignRoomToClass = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { room } = req.body || {};

  validateObjectId(id, "class");
  if (!room) {
    return next(new ErrorHandler("room is required", 400));
  }

  const classDoc = await Class.findById(id);
  if (!classDoc) {
    return next(new ErrorHandler("Class not found", 404));
  }
  if (classDoc.status !== "Active") {
    return next(
      new ErrorHandler("Classroom can only be assigned to an Active class", 400),
    );
  }

  const classroom = await validateClassroomForClass(
    room,
    classDoc.capacity,
    classDoc.room,
  );

  const previousRoomId = classDoc.room;
  if (previousRoomId && String(previousRoomId) === String(classroom._id)) {
    const populatedSame = await Class.findById(classDoc._id).populate(
      CLASS_POPULATE,
    );
    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { class: populatedSame },
          "Classroom is already assigned to this class",
        ),
      );
  }

  classDoc.room = classroom._id;
  await classDoc.save();

  if (previousRoomId) {
    await releaseClassroomIfOccupied(previousRoomId);
  }

  classroom.status = "Occupied";
  await classroom.save();

  const updatedClass = await Class.findById(classDoc._id).populate(
    CLASS_POPULATE,
  );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { class: updatedClass },
        "Classroom assigned to class successfully",
      ),
    );
});

// ==========================================
// CLASSROOM CONTROLLERS
// ==========================================

export const createClassroom = AsyncHandler(async (req, res, next) => {
  const { roomNumber, building, floor, capacity, roomType, status } =
    req.body || {};

  if (!roomNumber || !building || capacity === undefined) {
    return next(
      new ErrorHandler("roomNumber, building, and capacity are required", 400),
    );
  }

  const normalizedRoomNumber = String(roomNumber).trim();
  const normalizedBuilding = String(building).trim();
  if (!normalizedRoomNumber || !normalizedBuilding) {
    return next(
      new ErrorHandler("roomNumber and building cannot be empty", 400),
    );
  }

  const numericCapacity = validatePositiveNumber(
    capacity,
    "Classroom capacity",
  );

  if (roomType !== undefined && !VALID_ROOM_TYPES.includes(roomType)) {
    return next(
      new ErrorHandler(
        `Invalid roomType. Allowed values: ${VALID_ROOM_TYPES.join(", ")}`,
        400,
      ),
    );
  }

  if (status !== undefined && !VALID_ROOM_STATUSES.includes(status)) {
    return next(
      new ErrorHandler(
        `Invalid status. Allowed values: ${VALID_ROOM_STATUSES.join(", ")}`,
        400,
      ),
    );
  }

  const existingRoom = await Classroom.findOne({
    roomNumber: normalizedRoomNumber,
  });
  if (existingRoom) {
    return next(
      new ErrorHandler("Classroom with this roomNumber already exists", 400),
    );
  }

  const classroom = await Classroom.create({
    roomNumber: normalizedRoomNumber,
    building: normalizedBuilding,
    floor: floor !== undefined ? Number(floor) : 0,
    capacity: numericCapacity,
    roomType: roomType || "Classroom",
    status: status || "Available",
  });

  return res
    .status(201)
    .json(
      new ApiResponse(201, { classroom }, "Classroom created successfully"),
    );
});

export const getAllClassrooms = AsyncHandler(async (req, res, next) => {
  const { status, roomType, building, minCapacity } = req.query;
  const filter = {};

  if (status) {
    if (!VALID_ROOM_STATUSES.includes(status)) {
      return next(
        new ErrorHandler(
          `Invalid status. Allowed values: ${VALID_ROOM_STATUSES.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  }

  if (roomType) {
    if (!VALID_ROOM_TYPES.includes(roomType)) {
      return next(
        new ErrorHandler(
          `Invalid roomType. Allowed values: ${VALID_ROOM_TYPES.join(", ")}`,
          400,
        ),
      );
    }
    filter.roomType = roomType;
  }

  if (building) {
    filter.building = String(building).trim();
  }

  if (minCapacity !== undefined && minCapacity !== "") {
    const parsedMin = validatePositiveNumber(minCapacity, "minCapacity");
    filter.capacity = { $gte: parsedMin };
  }

  const classrooms = await Classroom.find(filter).sort({
    building: 1,
    roomNumber: 1,
  });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { classrooms },
        "All classrooms fetched successfully",
      ),
    );
});

export const getSingleClassroom = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "classroom");

  const classroom = await Classroom.findById(id);
  if (!classroom) {
    return next(new ErrorHandler("Classroom not found", 404));
  }

  const assignedClass = await Class.findOne({
    room: classroom._id,
    status: "Active",
  }).populate([
    { path: "program", select: "programName programCode" },
    { path: "semester", select: "semesterName semesterNumber" },
  ]);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { classroom, assignedClass },
        "Classroom details fetched successfully",
      ),
    );
});

export const updateClassroom = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "classroom");

  const classroom = await Classroom.findById(id);
  if (!classroom) {
    return next(new ErrorHandler("Classroom not found", 404));
  }

  const { roomNumber, building, floor, capacity, roomType } = req.body || {};

  if (roomNumber !== undefined) {
    const normalizedRoomNumber = String(roomNumber).trim();
    if (!normalizedRoomNumber) {
      return next(new ErrorHandler("roomNumber cannot be empty", 400));
    }
    const duplicate = await Classroom.findOne({
      _id: { $ne: classroom._id },
      roomNumber: normalizedRoomNumber,
    });
    if (duplicate) {
      return next(
        new ErrorHandler("Classroom with this roomNumber already exists", 400),
      );
    }
    classroom.roomNumber = normalizedRoomNumber;
  }

  if (building !== undefined) {
    const normalizedBuilding = String(building).trim();
    if (!normalizedBuilding) {
      return next(new ErrorHandler("building cannot be empty", 400));
    }
    classroom.building = normalizedBuilding;
  }

  if (floor !== undefined) {
    const parsedFloor = Number(floor);
    if (!Number.isFinite(parsedFloor)) {
      return next(new ErrorHandler("floor must be a valid number", 400));
    }
    classroom.floor = parsedFloor;
  }

  if (capacity !== undefined) {
    const numericCapacity = validatePositiveNumber(
      capacity,
      "Classroom capacity",
    );
    const activeAssignedClass = await Class.findOne({
      room: classroom._id,
      status: "Active",
      capacity: { $gt: numericCapacity },
    });
    if (activeAssignedClass) {
      return next(
        new ErrorHandler(
          `Classroom capacity (${numericCapacity}) cannot be less than assigned class '${activeAssignedClass.className}' capacity (${activeAssignedClass.capacity})`,
          400,
        ),
      );
    }
    classroom.capacity = numericCapacity;
  }

  if (roomType !== undefined) {
    if (!VALID_ROOM_TYPES.includes(roomType)) {
      return next(
        new ErrorHandler(
          `Invalid roomType. Allowed values: ${VALID_ROOM_TYPES.join(", ")}`,
          400,
        ),
      );
    }
    classroom.roomType = roomType;
  }

  await classroom.save();

  return res
    .status(200)
    .json(
      new ApiResponse(200, { classroom }, "Classroom updated successfully"),
    );
});

export const updateClassroomStatus = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.body || {};

  validateObjectId(id, "classroom");
  const classroom = await Classroom.findById(id);
  if (!classroom) {
    return next(new ErrorHandler("Classroom not found", 404));
  }

  const nextStatus =
    status !== undefined
      ? status
      : classroom.status === "Available"
        ? "Inactive"
        : "Available";

  if (!VALID_ROOM_STATUSES.includes(nextStatus)) {
    return next(
      new ErrorHandler(
        `Invalid status. Allowed values: ${VALID_ROOM_STATUSES.join(", ")}`,
        400,
      ),
    );
  }

  if (nextStatus === "Maintenance" || nextStatus === "Inactive") {
    const activeClass = await Class.findOne({
      room: classroom._id,
      status: "Active",
    });
    if (activeClass) {
      return next(
        new ErrorHandler(
          `Cannot set classroom to ${nextStatus} while assigned to active class '${activeClass.className}'`,
          400,
        ),
      );
    }
  }

  classroom.status = nextStatus;
  await classroom.save();

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { classroom },
        `Classroom status updated to ${nextStatus}`,
      ),
    );
});

export const deleteClassroom = AsyncHandler(async (req, res, next) => {
  const { id } = req.params;
  validateObjectId(id, "classroom");

  const classroom = await Classroom.findById(id);
  if (!classroom) {
    return next(new ErrorHandler("Classroom not found", 404));
  }

  const activeClass = await Class.findOne({
    room: classroom._id,
    status: "Active",
  });
  if (activeClass) {
    return next(
      new ErrorHandler(
        `Cannot deactivate classroom while assigned to active class '${activeClass.className}'`,
        400,
      ),
    );
  }

  classroom.status = "Inactive";
  await classroom.save();

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { classroom },
        "Classroom deactivated successfully",
      ),
    );
});
