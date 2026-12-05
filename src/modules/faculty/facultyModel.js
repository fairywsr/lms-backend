import mongoose from "mongoose";

const facultySchema = new mongoose.Schema(
  {
    facultyName: {
      type: String,
      required: [true, "Faculty name is required"],
      trim: true,
      unique: true,
    },

    facultyCode: {
      type: String,
      required: [true, "Faculty code is required"],
      trim: true,
      uppercase: true,
      unique: true,
    },

    description: {
      type: String,
      trim: true,
    },

    dean: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

const Faculty = mongoose.model("Faculty", facultySchema);

export default Faculty;
