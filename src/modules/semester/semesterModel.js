import mongoose from "mongoose";

const semesterSchema = new mongoose.Schema(
  {
    program: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Program",
      required: true,
    },
    semesterNumber: {
      type: Number,
      required: true,
    },
    semesterName: {
      type: String,
      required: true,
    },
    startDate: Date,
    endDate: Date,
    status: {
      type: String,
      enum: ["Upcoming", "Active", "Completed", "Inactive"],
      default: "Upcoming",
    },
  },
  { timestamps: true },
);

const Semester = mongoose.model("Semester", semesterSchema);

export default Semester;
