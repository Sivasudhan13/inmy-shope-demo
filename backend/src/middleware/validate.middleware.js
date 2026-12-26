import { ApiError } from '../utils/apiResponse.js';

export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.errors.map((err) => ({
      field: err.path.join('.'),
      message: err.message,
    }));
    return next(new ApiError(400, 'Validation failed', details));
  }
  req[source] = result.data;
  return next();
};
