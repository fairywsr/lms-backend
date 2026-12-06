import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import ErrorHandler from "../utils/apiError.js";

const configureCloudinary = () => {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret =
    process.env.CLOUDINARY_API_SECRET || process.env.CLOUDINARY_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ErrorHandler(
      "Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_SECRET) are missing in environment variables",
      500,
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });

  return cloudinary;
};

const storage = multer.memoryStorage();

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const fileFilter = (req, file, cb) => {
  if (ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new ErrorHandler(
        "Only JPEG, PNG, and WEBP image files are allowed",
        400,
      ),
      false,
    );
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
});

export const uploadToCloudinary = (fileBuffer, folder = "lms") => {
  configureCloudinary();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          return reject(
            new ErrorHandler(
              error.message || "Failed to upload image to Cloudinary",
              500,
            ),
          );
        }
        resolve({
          public_id: result.public_id,
          url: result.secure_url,
        });
      },
    );

    stream.end(fileBuffer);
  });
};

export const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return null;
  configureCloudinary();
  return cloudinary.uploader.destroy(publicId);
};

export const uploadImage = (
  fieldName = "profilePicture",
  { folder = "lms", required = false } = {},
) => {
  const multerSingle = upload.single(fieldName);

  return (req, res, next) => {
    multerSingle(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          const message =
            err.code === "LIMIT_FILE_SIZE"
              ? "Image size must not exceed 5MB"
              : err.message;
          return next(new ErrorHandler(message, 400));
        }
        return next(err);
      }

      if (!req.file) {
        if (required) {
          return next(new ErrorHandler(`${fieldName} is required`, 400));
        }
        return next();
      }

      try {
        const uploaded = await uploadToCloudinary(req.file.buffer, folder);
        req.uploadedFile = uploaded;
        req.file.cloudinary = uploaded;
        return next();
      } catch (uploadError) {
        return next(uploadError);
      }
    });
  };
};

export default cloudinary;
