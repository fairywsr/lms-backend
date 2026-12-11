import mongoose from "mongoose";

const classroomSchema = new mongoose.Schema(
  {
    roomNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    building: {
      type: String,
      required: true,
      trim: true,
    },

    floor: {
      type: Number,
      default: 0,
    },

    capacity: {
      type: Number,
      required: true,
      min: 1,
    },

    roomType: {
      type: String,
      enum: ["Classroom", "Lab", "Auditorium"],
      default: "Classroom",
    },

    status: {
      type: String,
      enum: ["Available", "Occupied", "Maintenance", "Inactive"],
      default: "Available",
    },
  },
  { timestamps: true },
);

const Classroom = mongoose.model("Classroom", classroomSchema);

export default Classroom;
