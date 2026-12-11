import mongoose from "mongoose";

const assignmentSolutionSchema = new mongoose.Schema(
  {
    assignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assignment",
      required: [true, "Assignment is required"],
    },

    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: [true, "Student is required"],
    },

    courseAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseAssignment",
      required: [true, "Course assignment is required"],
    },

    submissionText: {
      type: String,
      trim: true,
      default: "",
    },

    attachments: [
      {
        public_id: { type: String, trim: true },
        url: { type: String, trim: true },
        fileName: { type: String, trim: true },
      },
    ],

    submittedAt: {
      type: Date,
      default: Date.now,
    },

    status: {
      type: String,
      enum: ["Submitted", "Late", "Graded"],
      default: "Submitted",
    },

    marksObtained: {
      type: Number,
      min: [0, "Marks obtained must be greater than or equal to 0"],
      default: null,
    },

    feedback: {
      type: String,
      trim: true,
      default: "",
    },

    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    gradedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

assignmentSolutionSchema.index(
  { assignment: 1, student: 1 },
  { unique: true },
);
assignmentSolutionSchema.index({ student: 1, submittedAt: -1 });

const AssignmentSolution = mongoose.model(
  "AssignmentSolution",
  assignmentSolutionSchema,
);

export default AssignmentSolution;
