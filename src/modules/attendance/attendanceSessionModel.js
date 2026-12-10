import mongoose from "mongoose";

const attendanceSessionSchema = new mongoose.Schema(
  {
    courseAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseAssignment",
      required: true,
    },

    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Teacher",
      required: true,
    },

    sessionDate: {
      type: Date,
      required: true,
    },

    startTime: {
      type: String,
      trim: true,
    },

    endTime: {
      type: String,
      trim: true,
    },

    topic: {
      type: String,
      trim: true,
    },

    sessionType: {
      type: String,
      enum: ["Lecture", "Lab", "Tutorial", "Seminar"],
      default: "Lecture",
    },

    status: {
      type: String,
      enum: ["Scheduled", "Completed", "Cancelled"],
      default: "Scheduled",
    },

    remarks: {
      type: String,
      trim: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancellationReason: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

attendanceSessionSchema.index({ courseAssignment: 1, sessionDate: 1 });

const AttendanceSession = mongoose.model(
  "AttendanceSession",
  attendanceSessionSchema,
);

export default AttendanceSession;
