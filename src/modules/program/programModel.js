import mongoose from "mongoose";

const programSchema = new mongoose.Schema(
  {
    programName: {
      type: String,
      required: [true, "Program name is required"],
      trim: true,
    },

    programCode: {
      type: String,
      required: [true, "Program code is required"],
      trim: true,
      uppercase: true,
      unique: true,
    },

    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: true,
    },

    degreeLevel: {
      type: String,
      enum: ["Associate", "Bachelor", "Master", "PhD"],
      required: true,
    },

    duration: {
      type: Number,
      required: true,
    },

    totalSemesters: {
      type: Number,
      required: true,
    },

    description: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  { timestamps: true },
);

const Program = mongoose.model("Program", programSchema);

export default Program;
