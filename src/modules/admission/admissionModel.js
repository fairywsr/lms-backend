import mongoose from "mongoose";

const admissionSchema = new mongoose.Schema(
  {
    applicantName: {
      type: String,
      required: [true, "Applicant name is required"],
      trim: true,
    },
    applicantEmail: {
      type: String,
      required: [true, "Applicant email is required"],
      trim: true,
      unique: true,
      lowercase: true,
    },
    applicantCnic: {
      type: String,
      required: [true, "CNIC is required"],
      trim: true,
      unique: true,
      match: [
        /^\d{13}$/,
        "Enter CNIC without - CNIC must be exactly 13 digits",
      ],
    },
    matricObtainedMarks: {
      type: Number,
      required: [true, "Matric obtained marks are required"],
      min: [0, "Matric obtained marks cannot be negative"],
      validate: {
        validator: function (value) {
          return (
            this.matricTotalMarks == null || value <= this.matricTotalMarks
          );
        },
        message: "Matric obtained marks cannot exceed matric total marks",
      },
    },
    matricTotalMarks: {
      type: Number,
      required: [true, "Matric total marks are required"],
      min: [1, "Matric total marks must be greater than 0"],
    },
    fscObtainedMarks: {
      type: Number,
      required: [true, "FSC obtained marks are required"],
      min: [0, "FSC obtained marks cannot be negative"],
      validate: {
        validator: function (value) {
          return this.fscTotalMarks == null || value <= this.fscTotalMarks;
        },
        message: "FSC obtained marks cannot exceed FSC total marks",
      },
    },
    fscTotalMarks: {
      type: Number,
      required: [true, "FSC total marks are required"],
      min: [1, "FSC total marks must be greater than 0"],
    },
    studyProgram: {
      type: String,
      required: [true, "Study program is required"],
      trim: true,
    },
    profilePicture: {
      public_id: String,
      url: String,
    },
    eligibilityStatus: {
      type: String,
      enum: ["pending", "approve", "reject", "eligible", "not_eligible"],
      default: "pending",
      lowercase: true,
      trim: true,
    },
  },
  { timestamps: true },
);

const Admission = mongoose.model("Admission", admissionSchema);

export default Admission;
