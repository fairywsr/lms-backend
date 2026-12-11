import mongoose from "mongoose";

const assignmentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Assignment title is required"],
      trim: true,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    instructions: {
      type: String,
      trim: true,
      default: "",
    },

    courseAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseAssignment",
      required: [true, "Course assignment is required"],
    },

    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: [true, "Teacher is required"],
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator user is required"],
    },

    dueDate: {
      type: Date,
      required: [true, "Due date is required"],
    },

    totalMarks: {
      type: Number,
      required: [true, "Total marks is required"],
      validate: {
        validator: (value) => typeof value === "number" && value > 0,
        message: "Total marks must be a positive number",
      },
    },

    attachments: [
      {
        public_id: { type: String, trim: true },
        url: { type: String, trim: true },
        fileName: { type: String, trim: true },
      },
    ],

    status: {
      type: String,
      enum: ["Draft", "Published", "Closed"],
      default: "Draft",
    },
  },
  { timestamps: true },
);

assignmentSchema.index({ courseAssignment: 1, status: 1 });
assignmentSchema.index({ teacher: 1, createdAt: -1 });

const Assignment = mongoose.model("Assignment", assignmentSchema);

export default Assignment;
