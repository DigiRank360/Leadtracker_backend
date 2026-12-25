export function notFound(req, res) {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found.` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  console.error(error);
  const status = error.status || (error.name === 'ValidationError' ? 400 : error.name === 'CastError' ? 400 : 500);
  const response = { message: status === 500 ? 'Server error' : error.message };
  if (error.responseData) Object.assign(response, error.responseData);
  res.status(status).json(response);
}
