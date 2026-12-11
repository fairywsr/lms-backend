import mongoose from "mongoose";

const classEnrollmentSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    class: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Class",
      required: true,
    },

    assignedAt: {
      type: Date,
      default: Date.now,
    },

    status: {
      type: String,
      enum: ["Active", "Transferred", "Completed"],
      default: "Active",
    },
  },
  { timestamps: true },
);

classEnrollmentSchema.index({ student: 1, class: 1 }, { unique: true });

const ClassEnrollment = mongoose.model(
  "ClassEnrollment",
  classEnrollmentSchema,
);

export default ClassEnrollment;
