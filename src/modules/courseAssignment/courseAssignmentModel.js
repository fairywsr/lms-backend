import mongoose from "mongoose";

const courseAssignmentSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: true,
    },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    program: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Program",
      required: true,
    },

    semester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Semester",
      required: true,
    },

    academicYear: {
      type: String,
      required: true,
      trim: true,
    },

    section: {
      type: String,
      trim: true,
      uppercase: true,
      default: "A",
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: ["Active", "Completed", "Cancelled"],
      default: "Active",
    },
  },
  { timestamps: true },
);

courseAssignmentSchema.index(
  {
    teacher: 1,
    course: 1,
    semester: 1,
    academicYear: 1,
    section: 1,
  },
  { unique: true },
);

const CourseAssignment = mongoose.model(
  "CourseAssignment",
  courseAssignmentSchema,
);

export default CourseAssignment;
