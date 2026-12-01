
import multer from "multer";

export function errorHandler(error, _req, res, _next) {
  console.error(error);

  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "The uploaded file exceeds the permitted size."
        : error.code === "LIMIT_FILE_COUNT"
          ? "Too many files were uploaded."
          : "The uploaded file request is invalid.";

    return res.status(status).json({
      success: false,
      message
    });
  }

  if (error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid resource identifier."
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  if (error.code === "INVALID_FILE_CONTENT") {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  const status =
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status < 500
      ? error.status
      : 500;

  return res.status(status).json({
    success: false,
    message:
      status < 500
        ? error.message
        : "An unexpected server error occurred."
  });
}


// export function errorHandler(error, _req, res, _next) {
//   console.error(error);

//   if (error.name === "CastError") {
//     return res.status(400).json({ success: false, message: "Invalid resource identifier." });
//   }

//   if (error.name === "ValidationError") {
//     return res.status(400).json({ success: false, message: error.message });
//   }

//   res.status(error.status || 500).json({
//     success: false,
//     message: error.status && error.status < 500 ? error.message : "An unexpected server error occurred."
//   });
// }
