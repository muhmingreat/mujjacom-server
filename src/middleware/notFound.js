// export function notFound(req, res) {
//   res.status(404).json({
//     success: false,
//     message: `Route not found: ${req.method} ${req.originalUrl}`
//   });
// }
export function notFound(_req, res) {
  return res.status(404).json({
    success: false,
    message: "The requested resource was not found.",
  });
}