import { badRequest } from './errors.js';

/** Runs a zod schema against a payload and converts failures into a 400. */
export const parse = (schema, payload) => {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || '(root)',
      message: issue.message,
    }));
    throw badRequest('Validation failed', details);
  }
  return result.data;
};
