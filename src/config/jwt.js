exports.getJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured before authentication can be used.');
  }
  return process.env.JWT_SECRET;
};
