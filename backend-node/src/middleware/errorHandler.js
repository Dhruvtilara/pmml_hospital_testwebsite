export const errorHandler = (err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(422).json({
      success: false,
      error: 'File size must be 5 MB or less',
      message: 'File size must be 5 MB or less',
      code: 'VALIDATION_ERROR',
    });
  }

  if (err.code === 'INVALID_FILE_TYPE') {
    return res.status(422).json({
      success: false,
      error: err.message,
      message: err.message,
      code: 'VALIDATION_ERROR',
    });
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(422).json({
      success: false,
      error: details[0] || 'Validation failed',
      message: 'Validation failed',
      details,
      code: 'VALIDATION_ERROR',
    });
  }

  if (err.name === 'CastError') {
    return res.status(422).json({
      success: false,
      error: 'Invalid ID format',
      message: 'Invalid ID format',
      code: 'VALIDATION_ERROR',
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      error: 'Duplicate field value',
      message: 'Duplicate field value',
      code: 'CONFLICT',
    });
  }

  const status = err.status || 500;
  const message = status < 500 ? err.message : 'Internal server error';
  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(err);
  }

  res.status(status).json({
    success: false,
    error: message,
    message,
    code: status >= 500 ? 'SERVER_ERROR' : 'API_ERROR',
  });
};
